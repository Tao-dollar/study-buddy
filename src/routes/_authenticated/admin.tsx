import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Activity, Bell, BookOpen, Megaphone, Settings2, Shield, Users } from "lucide-react";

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
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  deleteAdminAnnouncement,
  deleteAdminUser,
  getAdminContent,
  getAdminOverview,
  getAdminReports,
  getAdminSettings,
  listAdminUsers,
  saveAdminAnnouncement,
  saveAdminSettings,
  saveAdminTip,
  setAdminUserSuspended,
  updateAdminReport,
  updateAdminUserProfile,
} from "@/lib/admin.functions";

const overviewQuery = queryOptions({
  queryKey: ["admin", "overview"],
  queryFn: () => getAdminOverview(),
});

const usersQuery = (page: number) =>
  queryOptions({
    queryKey: ["admin", "users", page],
    queryFn: () => listAdminUsers({ data: { page } }),
  });

const contentQuery = queryOptions({
  queryKey: ["admin", "content"],
  queryFn: () => getAdminContent(),
});

const reportsQuery = queryOptions({
  queryKey: ["admin", "reports"],
  queryFn: () => getAdminReports(),
});

const settingsQuery = queryOptions({
  queryKey: ["admin", "settings"],
  queryFn: () => getAdminSettings(),
});

type AdminUser = Awaited<ReturnType<typeof listAdminUsers>>["users"][number];
type AdminReport = Awaited<ReturnType<typeof getAdminReports>>[number];
type AdminAnnouncement = Awaited<ReturnType<typeof getAdminContent>>["announcements"][number];
type AdminAction = { kind: "suspend" | "delete"; user: AdminUser } | null;
type AnnouncementDraft = {
  id?: string;
  title: string;
  body: string;
  isActive: boolean;
  startsAt: string;
  endsAt: string;
};

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { title: "Admin board — Study Bud" },
      { name: "description", content: "Manage Study Bud users, reports and platform content." },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(overviewQuery),
  component: AdminPage,
  errorComponent: ({ error }) => (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="mx-auto max-w-3xl px-6 py-12">
        <Card>
          <CardHeader>
            <CardTitle>Admin access unavailable</CardTitle>
            <CardDescription role="alert">
              {error instanceof Error ? error.message : "Admin access is required."}
            </CardDescription>
          </CardHeader>
        </Card>
      </main>
    </div>
  ),
});

function AdminPage() {
  const { data: overview } = useSuspenseQuery(overviewQuery);
  const [page, setPage] = useState(1);
  const users = useQuery(usersQuery(page));
  const content = useQuery(contentQuery);
  const reports = useQuery(reportsQuery);
  const settings = useQuery(settingsQuery);
  const [action, setAction] = useState<AdminAction>(null);
  const [busy, setBusy] = useState(false);
  const queryClient = useQueryClient();

  async function refreshAdminData() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["admin"] }),
      queryClient.invalidateQueries({ queryKey: ["public", "daily-tip"] }),
      queryClient.invalidateQueries({ queryKey: ["public", "announcements"] }),
      queryClient.invalidateQueries({ queryKey: ["public", "app-settings"] }),
    ]);
  }

  async function saveUserProfile(user: AdminUser, form: FormData) {
    setBusy(true);
    try {
      await updateAdminUserProfile({
        data: {
          userId: user.id,
          name: String(form.get("name") ?? ""),
          university: String(form.get("university") ?? ""),
          courseOfStudy: String(form.get("courseOfStudy") ?? ""),
          level: String(form.get("level") ?? ""),
        },
      });
      await refreshAdminData();
      toast.success("User profile updated.");
    } catch (error) {
      console.error("Study Bud couldn't update the user profile.", error);
      toast.error("The profile couldn't be updated. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmUserAction() {
    if (!action) return;
    setBusy(true);
    try {
      if (action.kind === "delete") {
        await deleteAdminUser({ data: { userId: action.user.id } });
        toast.success("User account and associated data deleted.");
      } else {
        await setAdminUserSuspended({
          data: { userId: action.user.id, suspended: !action.user.isSuspended },
        });
        toast.success(
          action.user.isSuspended ? "User account restored." : "User account suspended.",
        );
      }
      setAction(null);
      await refreshAdminData();
    } catch (error) {
      console.error("Study Bud couldn't complete the account action.", error);
      toast.error("That account action couldn't be completed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <header className="mb-8">
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Shield className="size-4 text-primary" />
            Designated administrators only
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold">Admin board</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Review platform activity and manage users, reports, announcements, and app defaults.
          </p>
        </header>

        <Tabs defaultValue="overview">
          <TabsList className="mb-6 h-auto w-full justify-start gap-1 overflow-x-auto">
            <TabsTrigger value="overview" className="gap-2">
              <Activity className="size-4" />
              Overview
            </TabsTrigger>
            <TabsTrigger value="users" className="gap-2">
              <Users className="size-4" />
              Users
            </TabsTrigger>
            <TabsTrigger value="content" className="gap-2">
              <Megaphone className="size-4" />
              Content
            </TabsTrigger>
            <TabsTrigger value="reports" className="gap-2">
              <Bell className="size-4" />
              Reports
            </TabsTrigger>
            <TabsTrigger value="settings" className="gap-2">
              <Settings2 className="size-4" />
              Settings
            </TabsTrigger>
          </TabsList>

          <TabsContent value="overview">
            <OverviewPanel overview={overview} />
          </TabsContent>
          <TabsContent value="users">
            <UsersPanel
              data={users.data}
              error={users.error}
              loading={users.isPending}
              page={page}
              onPageChange={setPage}
              onEdit={saveUserProfile}
              onAction={setAction}
              busy={busy}
            />
          </TabsContent>
          <TabsContent value="content">
            <ContentPanel data={content.data} error={content.error} loading={content.isPending} />
          </TabsContent>
          <TabsContent value="reports">
            <ReportsPanel data={reports.data} error={reports.error} loading={reports.isPending} />
          </TabsContent>
          <TabsContent value="settings">
            <SettingsPanel
              data={settings.data}
              error={settings.error}
              loading={settings.isPending}
              onSaved={refreshAdminData}
            />
          </TabsContent>
        </Tabs>
      </main>

      <AlertDialog open={Boolean(action)} onOpenChange={(open) => !open && setAction(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {action?.kind === "delete"
                ? "Delete this account permanently?"
                : action?.user.isSuspended
                  ? "Restore this account?"
                  : "Suspend this account?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {action?.kind === "delete"
                ? `This permanently deletes ${action.user.email} and their Study Bud data. This can't be undone.`
                : `${action?.user.email} will ${action?.user.isSuspended ? "be able to sign in again" : "no longer be able to sign in"}.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={(event) => {
                event.preventDefault();
                void confirmUserAction();
              }}
            >
              {busy ? "Working…" : action?.kind === "delete" ? "Delete account" : "Confirm"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function OverviewPanel({ overview }: { overview: Awaited<ReturnType<typeof getAdminOverview>> }) {
  const metrics = [
    { label: "Registered users", value: overview.metrics.users, icon: Users },
    {
      label: "Reading sessions active",
      value: overview.metrics.activeReadingSessions,
      icon: BookOpen,
    },
    {
      label: "Clock-ins this week",
      value: overview.metrics.readingSessionsLastSevenDays,
      icon: Activity,
    },
    { label: "New reports", value: overview.metrics.newReports, icon: Bell },
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map((metric) => (
          <Card key={metric.label}>
            <CardContent className="flex items-center gap-4 p-5">
              <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <metric.icon className="size-5" />
              </span>
              <div>
                <p className="text-2xl font-semibold">{metric.value}</p>
                <p className="text-sm text-muted-foreground">{metric.label}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Reading clock-ins</CardTitle>
          <CardDescription>
            These are Study Bud timer records, not proof that someone was continuously studying.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {overview.clockIns.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No reading timer sessions have been recorded yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="border-b text-muted-foreground">
                  <tr>
                    <th className="py-2 pr-4 font-medium">Student</th>
                    <th className="py-2 pr-4 font-medium">Reading goal</th>
                    <th className="py-2 pr-4 font-medium">Clocked in</th>
                    <th className="py-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.clockIns.map((session) => (
                    <tr key={session.id} className="border-b last:border-0">
                      <td className="py-3 pr-4">{session.userName}</td>
                      <td className="py-3 pr-4">{session.courseCode}</td>
                      <td className="py-3 pr-4">
                        {session.started_at ? new Date(session.started_at).toLocaleString() : "—"}
                      </td>
                      <td className="py-3">{session.completed_at ? "Clocked out" : "Active"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function UsersPanel({
  data,
  error,
  loading,
  page,
  onPageChange,
  onEdit,
  onAction,
  busy,
}: {
  data: Awaited<ReturnType<typeof listAdminUsers>> | undefined;
  error: Error | null;
  loading: boolean;
  page: number;
  onPageChange: (page: number) => void;
  onEdit: (user: AdminUser, form: FormData) => Promise<void>;
  onAction: (action: AdminAction) => void;
  busy: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>User management</CardTitle>
        <CardDescription>
          Edit profile details, suspend or restore access, or permanently delete a non-admin
          account.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {loading && <p className="text-sm text-muted-foreground">Loading users…</p>}
        {error && (
          <p className="text-sm text-destructive" role="alert">
            User list failed: {error.message}
          </p>
        )}
        {data?.users.length === 0 && (
          <p className="text-sm text-muted-foreground">No user accounts found.</p>
        )}
        <ul className="space-y-4">
          {data?.users.map((user) => (
            <li key={user.id} className="rounded-xl border p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="break-all font-medium">
                    {user.name || user.email || "Unnamed user"}
                  </p>
                  <p className="break-all text-sm text-muted-foreground">{user.email}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Joined {new Date(user.createdAt).toLocaleDateString()}
                    {user.isSuspended ? " · Suspended" : ""}
                    {user.isAdmin ? " · Admin account (protected)" : ""}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <details>
                    <summary className="cursor-pointer rounded-md border px-3 py-2 text-sm">
                      Edit profile
                    </summary>
                    <form
                      className="mt-3 grid w-full gap-3 rounded-lg border p-3 sm:grid-cols-2"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void onEdit(user, new FormData(event.currentTarget));
                      }}
                    >
                      <Label>
                        Name
                        <Input name="name" defaultValue={user.name ?? ""} maxLength={120} />
                      </Label>
                      <Label>
                        University
                        <Input
                          name="university"
                          defaultValue={user.university ?? ""}
                          maxLength={160}
                        />
                      </Label>
                      <Label>
                        Course of study
                        <Input
                          name="courseOfStudy"
                          defaultValue={user.courseOfStudy ?? ""}
                          maxLength={160}
                        />
                      </Label>
                      <Label>
                        Level
                        <Input name="level" defaultValue={user.level ?? ""} maxLength={80} />
                      </Label>
                      <Button type="submit" disabled={busy} className="sm:col-span-2">
                        Save profile
                      </Button>
                    </form>
                  </details>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy || user.isAdmin}
                    onClick={() => onAction({ kind: "suspend", user })}
                  >
                    {user.isSuspended ? "Restore" : "Suspend"}
                  </Button>
                  <Button
                    variant="destructive"
                    size="sm"
                    disabled={busy || user.isAdmin}
                    onClick={() => onAction({ kind: "delete", user })}
                  >
                    Delete
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
        {data && (
          <div className="mt-5 flex items-center justify-between">
            <Button
              variant="outline"
              disabled={page <= 1 || loading}
              onClick={() => onPageChange(page - 1)}
            >
              Previous
            </Button>
            <span className="text-sm text-muted-foreground">Page {page}</span>
            <Button
              variant="outline"
              disabled={!data.hasMore || loading}
              onClick={() => onPageChange(page + 1)}
            >
              Next
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function ContentPanel({
  data,
  error,
  loading,
}: {
  data: Awaited<ReturnType<typeof getAdminContent>> | undefined;
  error: Error | null;
  loading: boolean;
}) {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<AnnouncementDraft>({
    title: "",
    body: "",
    isActive: true,
    startsAt: "",
    endsAt: "",
  });
  const [editing, setEditing] = useState(false);

  async function saveTip(dayOfWeek: number, form: FormData) {
    setBusy(true);
    try {
      await saveAdminTip({
        data: {
          dayOfWeek,
          content: String(form.get("content") ?? ""),
          isActive: form.get("isActive") === "on",
        },
      });
      await queryClient.invalidateQueries({ queryKey: ["admin", "content"] });
      await queryClient.invalidateQueries({ queryKey: ["public", "daily-tip"] });
      toast.success("Daily tip saved.");
    } catch (saveError) {
      console.error("Study Bud couldn't save a daily tip.", saveError);
      toast.error("The daily tip couldn't be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function submitAnnouncement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      await saveAdminAnnouncement({
        data: {
          id: draft.id,
          title: draft.title,
          body: draft.body,
          isActive: draft.isActive,
          startsAt: draft.startsAt ? new Date(draft.startsAt).toISOString() : null,
          endsAt: draft.endsAt ? new Date(draft.endsAt).toISOString() : null,
        },
      });
      setDraft({ title: "", body: "", isActive: true, startsAt: "", endsAt: "" });
      setEditing(false);
      await queryClient.invalidateQueries({ queryKey: ["admin", "content"] });
      await queryClient.invalidateQueries({ queryKey: ["public", "announcements"] });
      toast.success("Announcement saved.");
    } catch (saveError) {
      console.error("Study Bud couldn't save an announcement.", saveError);
      toast.error(
        "The announcement couldn't be saved. Check that the end time follows the start time.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function removeAnnouncement(id: string) {
    if (!window.confirm("Delete this announcement permanently?")) return;
    setBusy(true);
    try {
      await deleteAdminAnnouncement({ data: { id } });
      await queryClient.invalidateQueries({ queryKey: ["admin", "content"] });
      await queryClient.invalidateQueries({ queryKey: ["public", "announcements"] });
      toast.success("Announcement deleted.");
    } catch (removeError) {
      console.error("Study Bud couldn't delete an announcement.", removeError);
      toast.error("The announcement couldn't be deleted.");
    } finally {
      setBusy(false);
    }
  }

  function editAnnouncement(announcement: AdminAnnouncement) {
    setDraft({
      id: announcement.id,
      title: announcement.title,
      body: announcement.body,
      isActive: announcement.is_active,
      startsAt: toLocalDateTime(announcement.starts_at),
      endsAt: toLocalDateTime(announcement.ends_at),
    });
    setEditing(true);
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Daily study tips</CardTitle>
          <CardDescription>
            Edit the tip displayed on each weekday of the Study Bud dashboard.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {loading && <p className="text-sm text-muted-foreground">Loading content…</p>}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              Content failed to load: {error.message}
            </p>
          )}
          {DAYS.map((day, dayOfWeek) => {
            const tip = data?.tips.find((item) => item.day_of_week === dayOfWeek);
            return (
              <form
                key={day}
                className="grid gap-3 rounded-lg border p-3 sm:grid-cols-[7rem_1fr_auto_auto]"
                onSubmit={(event) => {
                  event.preventDefault();
                  void saveTip(dayOfWeek, new FormData(event.currentTarget));
                }}
              >
                <Label className="self-center">{day}</Label>
                <Input name="content" defaultValue={tip?.content ?? ""} maxLength={500} required />
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="isActive" defaultChecked={tip?.is_active ?? true} />
                  Active
                </label>
                <Button type="submit" size="sm" disabled={busy}>
                  Save
                </Button>
              </form>
            );
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Announcements</CardTitle>
          <CardDescription>Publish a message that appears on student dashboards.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <form
            onSubmit={(event) => void submitAnnouncement(event)}
            className="grid gap-4 rounded-lg border p-4"
          >
            <div className="grid gap-1.5">
              <Label htmlFor="announcement-title">Title</Label>
              <Input
                id="announcement-title"
                value={draft.title}
                onChange={(event) => setDraft({ ...draft, title: event.target.value })}
                maxLength={120}
                required
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="announcement-body">Message</Label>
              <Textarea
                id="announcement-body"
                value={draft.body}
                onChange={(event) => setDraft({ ...draft, body: event.target.value })}
                maxLength={2000}
                required
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Label className="grid gap-1.5">
                Show from
                <Input
                  type="datetime-local"
                  value={draft.startsAt}
                  onChange={(event) => setDraft({ ...draft, startsAt: event.target.value })}
                />
              </Label>
              <Label className="grid gap-1.5">
                Hide after
                <Input
                  type="datetime-local"
                  value={draft.endsAt}
                  onChange={(event) => setDraft({ ...draft, endsAt: event.target.value })}
                />
              </Label>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={draft.isActive}
                onChange={(event) => setDraft({ ...draft, isActive: event.target.checked })}
              />
              Published
            </label>
            <div className="flex gap-2">
              <Button type="submit" disabled={busy}>
                {editing ? "Update announcement" : "Publish announcement"}
              </Button>
              {editing && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setEditing(false);
                    setDraft({ title: "", body: "", isActive: true, startsAt: "", endsAt: "" });
                  }}
                >
                  Cancel edit
                </Button>
              )}
            </div>
          </form>
          <ul className="space-y-3">
            {data?.announcements.map((announcement) => (
              <li
                key={announcement.id}
                className="flex flex-wrap items-start justify-between gap-3 rounded-lg border p-4"
              >
                <div className="min-w-0">
                  <p className="font-medium">{announcement.title}</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">
                    {announcement.body}
                  </p>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {announcement.is_active ? "Published" : "Draft"}
                    {announcement.ends_at
                      ? ` · Ends ${new Date(announcement.ends_at).toLocaleString()}`
                      : ""}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => editAnnouncement(announcement)}
                  >
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={busy}
                    onClick={() => void removeAnnouncement(announcement.id)}
                  >
                    Delete
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}

function ReportsPanel({
  data,
  error,
  loading,
}: {
  data: AdminReport[] | undefined;
  error: Error | null;
  loading: boolean;
}) {
  const queryClient = useQueryClient();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});

  async function saveReport(report: AdminReport, form: FormData) {
    const status = String(form.get("status"));
    if (status !== "new" && status !== "in_progress" && status !== "resolved") {
      toast.error("Choose a valid report status.");
      return;
    }
    setBusyId(report.id);
    try {
      await updateAdminReport({
        data: {
          id: report.id,
          status,
          adminNotes: notes[report.id] ?? report.admin_notes ?? "",
        },
      });
      await queryClient.invalidateQueries({ queryKey: ["admin", "reports"] });
      await queryClient.invalidateQueries({ queryKey: ["admin", "overview"] });
      toast.success("Report updated.");
    } catch (saveError) {
      console.error("Study Bud couldn't update a report.", saveError);
      toast.error("The report couldn't be updated.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Student reports</CardTitle>
        <CardDescription>Review bug reports and feedback submitted from Study Bud.</CardDescription>
      </CardHeader>
      <CardContent>
        {loading && <p className="text-sm text-muted-foreground">Loading reports…</p>}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            Reports failed to load: {error.message}
          </p>
        )}
        {data?.length === 0 && (
          <p className="text-sm text-muted-foreground">No reports have been submitted.</p>
        )}
        <ul className="space-y-4">
          {data?.map((report) => (
            <li key={report.id} className="rounded-xl border p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-medium">{report.title}</p>
                  <p className="text-sm text-muted-foreground">
                    {report.userName} · {report.category} ·{" "}
                    {new Date(report.created_at).toLocaleString()}
                  </p>
                </div>
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    void saveReport(report, new FormData(event.currentTarget));
                  }}
                  className="flex items-center gap-2"
                >
                  <select
                    name="status"
                    defaultValue={report.status}
                    className="h-9 rounded-md border bg-background px-2 text-sm"
                    aria-label={`Status for ${report.title}`}
                  >
                    <option value="new">New</option>
                    <option value="in_progress">In progress</option>
                    <option value="resolved">Resolved</option>
                  </select>
                  <Button size="sm" type="submit" disabled={busyId === report.id}>
                    Save
                  </Button>
                </form>
              </div>
              <p className="mt-3 whitespace-pre-wrap text-sm">{report.details}</p>
              <Label className="mt-4 grid gap-1.5 text-sm">
                Admin notes
                <Textarea
                  defaultValue={report.admin_notes ?? ""}
                  onChange={(event) => setNotes({ ...notes, [report.id]: event.target.value })}
                  maxLength={2000}
                />
              </Label>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function SettingsPanel({
  data,
  error,
  loading,
  onSaved,
}: {
  data: Awaited<ReturnType<typeof getAdminSettings>> | undefined;
  error: Error | null;
  loading: boolean;
  onSaved: () => Promise<void>;
}) {
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [maintenanceMessage, setMaintenanceMessage] = useState("");
  const [classMinutes, setClassMinutes] = useState(30);
  const [deadlineDay, setDeadlineDay] = useState(true);
  const [deadlineHour, setDeadlineHour] = useState(true);
  const [reading, setReading] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!data) return;
    setMaintenanceMode(data.maintenance_mode);
    setMaintenanceMessage(data.maintenance_message);
    setClassMinutes(data.default_notify_class_minutes);
    setDeadlineDay(data.default_notify_deadline_day);
    setDeadlineHour(data.default_notify_deadline_hour);
    setReading(data.default_notify_reading);
  }, [data]);

  async function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      await saveAdminSettings({
        data: {
          maintenanceMode,
          maintenanceMessage,
          defaultNotifyClassMinutes: classMinutes,
          defaultNotifyDeadlineDay: deadlineDay,
          defaultNotifyDeadlineHour: deadlineHour,
          defaultNotifyReading: reading,
        },
      });
      await onSaved();
      toast.success("Platform settings saved.");
    } catch (saveError) {
      console.error("Study Bud couldn't save platform settings.", saveError);
      toast.error("Platform settings couldn't be saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Platform settings</CardTitle>
        <CardDescription>
          Notification defaults apply to new accounts only; existing students keep their own
          preferences.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {loading && <p className="text-sm text-muted-foreground">Loading settings…</p>}
        {error && (
          <p role="alert" className="mb-4 text-sm text-destructive">
            Settings failed to load: {error.message}
          </p>
        )}
        {data && (
          <form onSubmit={(event) => void saveSettings(event)} className="space-y-6">
            <section className="space-y-3 rounded-lg border p-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <Label htmlFor="maintenance-mode">Maintenance mode</Label>
                  <p className="text-sm text-muted-foreground">
                    Signed-in users see the maintenance notice instead of the app.
                  </p>
                </div>
                <Switch
                  id="maintenance-mode"
                  checked={maintenanceMode}
                  onCheckedChange={setMaintenanceMode}
                />
              </div>
              <Label className="grid gap-1.5">
                Maintenance notice
                <Textarea
                  value={maintenanceMessage}
                  onChange={(event) => setMaintenanceMessage(event.target.value)}
                  maxLength={500}
                  required
                />
              </Label>
            </section>

            <section className="space-y-4 rounded-lg border p-4">
              <h3 className="font-medium">Default notifications for new accounts</h3>
              <Label className="grid max-w-xs gap-1.5">
                Class reminder lead time (minutes)
                <Input
                  type="number"
                  min={1}
                  max={120}
                  value={classMinutes}
                  onChange={(event) => setClassMinutes(Number(event.target.value))}
                  required
                />
              </Label>
              <PreferenceSwitch
                label="Deadline reminder the day before"
                checked={deadlineDay}
                onChange={setDeadlineDay}
              />
              <PreferenceSwitch
                label="Deadline reminder one hour before"
                checked={deadlineHour}
                onChange={setDeadlineHour}
              />
              <PreferenceSwitch
                label="Reading session reminders"
                checked={reading}
                onChange={setReading}
              />
            </section>
            <Button type="submit" disabled={busy || loading}>
              {busy ? "Saving…" : "Save settings"}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

function PreferenceSwitch({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-4 text-sm">
      {label}
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  );
}

function toLocalDateTime(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}
