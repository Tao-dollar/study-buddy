import { useEffect, useState } from "react";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Accessibility, Download, Loader2, Palette, UserRound } from "lucide-react";
import { toast } from "sonner";

import { AppHeader } from "@/components/layout/app-header";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { deleteMyAccount } from "@/lib/account.functions";
import {
  applyAppearance,
  applyTheme,
  isAppTheme,
  isTextSize,
  type AppTheme,
  type TextSize,
} from "@/lib/theme";

const profileQuery = (userId: string) => ({
  queryKey: ["settings", "profile", userId],
  queryFn: async () => {
    const { data, error } = await supabase.from("profiles").select("*").eq("id", userId).single();
    if (error) throw error;
    return data;
  },
});

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({
    meta: [
      { title: "Settings — Study Bud" },
      { name: "description", content: "Update your Study Bud profile, reminders and appearance." },
      { property: "og:title", content: "Settings — Study Bud" },
      {
        property: "og:description",
        content: "Update your Study Bud profile, reminders and appearance.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  beforeLoad: async ({ context }) => {
    const { data } = await supabase
      .from("profiles")
      .select("onboarded")
      .eq("id", context.user.id)
      .maybeSingle();
    if (data && !data.onboarded) throw redirect({ to: "/onboarding" });
  },
  loader: ({ context }) => {
    context.queryClient.ensureQueryData(profileQuery(context.user.id));
  },
  component: SettingsPage,
});

function SettingsPage() {
  const { user } = Route.useRouteContext();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: profile } = useSuspenseQuery(profileQuery(user.id));
  const [name, setName] = useState(profile.name ?? "");
  const [university, setUniversity] = useState(profile.university ?? "");
  const [course, setCourse] = useState(profile.course_of_study ?? "");
  const [level, setLevel] = useState(profile.level ?? "");
  const [churchUnit, setChurchUnit] = useState(profile.church_unit ?? "");
  const [shareStreaks, setShareStreaks] = useState(profile.share_streaks);
  const [theme, setTheme] = useState<AppTheme>(isAppTheme(profile.theme) ? profile.theme : "light");
  const [textSize, setTextSize] = useState<TextSize>(
    isTextSize(profile.text_size) ? profile.text_size : "medium",
  );
  const [reduceMotion, setReduceMotion] = useState(profile.reduce_motion);
  const [savingTheme, setSavingTheme] = useState(false);
  const [preferences, setPreferences] = useState({
    classMinutes: profile.notify_class_minutes,
    deadlineDay: profile.notify_deadline_day,
    deadlineHour: profile.notify_deadline_hour,
    reading: profile.notify_reading,
  });
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const browserPermission =
    typeof window !== "undefined" && "Notification" in window
      ? window.Notification.permission
      : "unsupported";

  useEffect(() => {
    applyAppearance({ theme, textSize, reduceMotion });
  }, [theme, textSize, reduceMotion]);

  const setPreference = (key: keyof typeof preferences, value: boolean | number) => {
    setPreferences((current) => ({ ...current, [key]: value }));
  };

  async function updateTheme(nextTheme: AppTheme) {
    const previousTheme = theme;
    setTheme(nextTheme);
    setSavingTheme(true);
    try {
      const { error } = await supabase
        .from("profiles")
        .update({ theme: nextTheme })
        .eq("id", user.id);
      if (error) throw error;

      queryClient.setQueryData(profileQuery(user.id).queryKey, { ...profile, theme: nextTheme });
      toast.success(`${themeLabel(nextTheme)} theme enabled.`);
    } catch (error) {
      console.error("Study Bud couldn't save the selected theme.", error);
      setTheme(previousTheme);
      toast.error("That theme couldn't be saved. Please try again.");
    } finally {
      setSavingTheme(false);
    }
  }

  async function saveSettings() {
    setSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({
        name: name.trim(),
        university: university.trim(),
        course_of_study: course.trim(),
        level: level.trim(),
        church_unit: churchUnit.trim() || null,
        share_streaks: shareStreaks,
        theme,
        text_size: textSize,
        reduce_motion: reduceMotion,
        notify_class_minutes: preferences.classMinutes,
        notify_deadline_day: preferences.deadlineDay,
        notify_deadline_hour: preferences.deadlineHour,
        notify_reading: preferences.reading,
      })
      .eq("id", user.id);
    setSaving(false);
    if (error) {
      toast.error("Those settings didn't save — please try again.");
      return;
    }
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["settings", "profile", user.id] }),
      queryClient.invalidateQueries({ queryKey: ["leaderboard", "streaks"] }),
    ]);
    toast.success("Settings saved.");
  }

  async function downloadMyData() {
    setExporting(true);
    try {
      const [
        profileResult,
        coursesResult,
        timetableResult,
        remindersResult,
        goalsResult,
        sessionsResult,
        notificationsResult,
      ] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", user.id).single(),
        supabase.from("courses").select("*").eq("user_id", user.id).order("created_at"),
        supabase.from("timetable_entries").select("*").eq("user_id", user.id).order("day_of_week"),
        supabase.from("reminders").select("*").eq("user_id", user.id).order("due_at"),
        supabase.from("reading_goals").select("*").eq("user_id", user.id).order("created_at"),
        supabase.from("reading_sessions").select("*").eq("user_id", user.id).order("scheduled_at"),
        supabase.from("notifications").select("*").eq("user_id", user.id).order("created_at"),
      ]);
      const error = [
        profileResult.error,
        coursesResult.error,
        timetableResult.error,
        remindersResult.error,
        goalsResult.error,
        sessionsResult.error,
        notificationsResult.error,
      ].find(Boolean);
      if (error) throw error;

      const exportData = {
        exportedAt: new Date().toISOString(),
        profile: profileResult.data,
        courses: coursesResult.data ?? [],
        timetable: timetableResult.data ?? [],
        reminders: remindersResult.data ?? [],
        readingGoals: goalsResult.data ?? [],
        readingSessions: sessionsResult.data ?? [],
        notifications: notificationsResult.data ?? [],
      };
      const blob = new Blob([JSON.stringify(exportData, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `study-bud-data-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success("Your Study Bud data is downloading.");
    } catch (error) {
      console.error("Study Bud data export failed.", error);
      toast.error("Your data couldn't be downloaded. Please try again.");
    } finally {
      setExporting(false);
    }
  }

  async function handleDeleteAccount() {
    setDeleting(true);
    try {
      await deleteMyAccount();
      await supabase.auth.signOut();
      applyTheme("light");
      queryClient.clear();
      await navigate({ to: "/" });
      toast.success("Your Study Bud account has been deleted.");
    } catch {
      toast.error("Your account wasn't deleted. Please try again.");
      setDeleting(false);
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="mx-auto max-w-2xl px-6 py-10">
        <p className="text-sm text-muted-foreground">Make Study Bud feel like yours</p>
        <h1 className="mt-1 font-display text-3xl font-semibold text-foreground">Settings</h1>

        <section className="mt-8 border-y py-6">
          <h2 className="flex items-center gap-2 font-display text-xl font-semibold">
            <UserRound className="size-5 text-primary" /> Your profile
          </h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="settings-name">Name</Label>
              <Input
                id="settings-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                autoComplete="name"
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="settings-university">University</Label>
              <Input
                id="settings-university"
                value={university}
                onChange={(event) => setUniversity(event.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="settings-course">Course of study</Label>
              <Input
                id="settings-course"
                value={course}
                onChange={(event) => setCourse(event.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="settings-level">Level</Label>
              <Input
                id="settings-level"
                value={level}
                onChange={(event) => setLevel(event.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="settings-church-unit">Church unit (optional)</Label>
              <Input
                id="settings-church-unit"
                value={churchUnit}
                onChange={(event) => setChurchUnit(event.target.value)}
                placeholder="e.g. Choir, Media, or Ushering"
              />
              <p className="text-xs text-muted-foreground">
                This profile detail is private to your account.
              </p>
            </div>
          </div>
        </section>

        <section className="mt-7 border-b pb-6">
          <h2 className="font-display text-xl font-semibold">Reminders</h2>
          <div className="mt-4 divide-y">
            <SettingToggle
              title="Class reminders"
              description={`${preferences.classMinutes} minutes before class`}
              checked={preferences.classMinutes > 0}
              onCheckedChange={(checked) => setPreference("classMinutes", checked ? 30 : 0)}
            />
            <SettingToggle
              title="Deadline coming up"
              description="The day before a deadline"
              checked={preferences.deadlineDay}
              onCheckedChange={(checked) => setPreference("deadlineDay", checked)}
            />
            <SettingToggle
              title="Deadline is close"
              description="An hour before a deadline"
              checked={preferences.deadlineHour}
              onCheckedChange={(checked) => setPreference("deadlineHour", checked)}
            />
            <SettingToggle
              title="Reading sessions"
              description="A gentle nudge before planned reading"
              checked={preferences.reading}
              onCheckedChange={(checked) => setPreference("reading", checked)}
            />
          </div>
          {browserPermission === "denied" && (
            <p className="mt-3 text-sm text-muted-foreground">
              Your browser has blocked alerts. You can change that in the browser's site settings.
            </p>
          )}
        </section>

        <section className="mt-7 border-b pb-6">
          <h2 className="font-display text-xl font-semibold">Study community</h2>
          <SettingToggle
            title="Share my name and streaks on the leaderboard"
            description="When enabled, your profile name and current and best reading streaks are visible to signed-in Study Bud users. This is off until you opt in."
            checked={shareStreaks}
            onCheckedChange={setShareStreaks}
          />
        </section>

        <section className="mt-7 border-b pb-6">
          <h2 className="flex items-center gap-2 font-display text-xl font-semibold">
            <Palette className="size-5 text-primary" /> Appearance
          </h2>
          <div className="mt-4 grid gap-5 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="settings-theme">Color theme</Label>
              <Select
                value={theme}
                onValueChange={(value) => {
                  if (isAppTheme(value)) void updateTheme(value);
                }}
                disabled={savingTheme}
              >
                <SelectTrigger id="settings-theme" aria-label="Color theme">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="system">Use device setting</SelectItem>
                  <SelectItem value="light">Light</SelectItem>
                  <SelectItem value="dark">Dark</SelectItem>
                  <SelectItem value="sepia">Sepia</SelectItem>
                  <SelectItem value="high-contrast">High contrast</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Theme changes apply and save immediately.
              </p>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="settings-text-size">Text size</Label>
              <Select
                value={textSize}
                onValueChange={(value) => {
                  if (isTextSize(value)) setTextSize(value);
                }}
              >
                <SelectTrigger id="settings-text-size" aria-label="Text size">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="small">Small</SelectItem>
                  <SelectItem value="medium">Default</SelectItem>
                  <SelectItem value="large">Large</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="mt-4">
            <h3 className="flex items-center gap-2 font-medium">
              <Accessibility className="size-4 text-primary" /> Accessibility
            </h3>
            <SettingToggle
              title="Reduce motion"
              description="Limit animations and scrolling effects."
              checked={reduceMotion}
              onCheckedChange={setReduceMotion}
            />
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Text size and motion changes preview immediately. Select Save settings to keep them.
          </p>
        </section>

        <Button className="mt-6" disabled={saving} onClick={() => void saveSettings()}>
          {saving && <Loader2 className="size-4 animate-spin" />}Save settings
        </Button>

        <section className="mt-12 border-t pt-6">
          <h2 className="font-display text-lg font-semibold">Your data</h2>
          <p className="mt-1 max-w-lg text-sm text-muted-foreground">
            Download a copy of your profile, timetable, reminders and reading history as a JSON
            file.
          </p>
          <Button
            variant="outline"
            className="mt-4 gap-2"
            disabled={exporting}
            onClick={() => void downloadMyData()}
          >
            {exporting ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Download className="size-4" />
            )}
            Download my data
          </Button>
        </section>

        <section className="mt-12 border-t border-destructive/30 pt-6">
          <h2 className="font-display text-lg font-semibold text-destructive">Delete account</h2>
          <p className="mt-1 max-w-lg text-sm text-muted-foreground">
            This permanently removes your profile, timetable, reminders and reading history.
          </p>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                variant="outline"
                className="mt-4 border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
              >
                Delete my account
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete your account for good?</AlertDialogTitle>
                <AlertDialogDescription>
                  This permanently erases your profile, classes, deadlines and reading records. This
                  can't be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={deleting}>Keep my account</AlertDialogCancel>
                <AlertDialogAction
                  disabled={deleting}
                  onClick={(event) => {
                    event.preventDefault();
                    void handleDeleteAccount();
                  }}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  {deleting && <Loader2 className="size-4 animate-spin" />}Delete everything
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </section>
      </main>
    </div>
  );
}

function themeLabel(theme: AppTheme): string {
  switch (theme) {
    case "system":
      return "System";
    case "light":
      return "Light";
    case "dark":
      return "Dark";
    case "sepia":
      return "Sepia";
    case "high-contrast":
      return "High contrast";
  }
}

function SettingToggle({
  title,
  description,
  checked,
  onCheckedChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  onCheckedChange: (value: boolean) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="font-medium text-foreground">{title}</p>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      <Switch checked={checked} aria-label={title} onCheckedChange={onCheckedChange} />
    </div>
  );
}
