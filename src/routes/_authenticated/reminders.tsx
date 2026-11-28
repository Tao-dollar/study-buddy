import { useMemo, useState } from "react";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import {
  AlarmClockCheck,
  Bell,
  Check,
  ChevronDown,
  CircleAlert,
  EllipsisVertical,
  MoonStar,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { AppHeader } from "@/components/layout/app-header";
import {
  ReminderDialog,
  type ReminderFormValues,
} from "@/components/reminders/reminder-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  bucketFor,
  byCompletedDesc,
  byDueAsc,
  friendlyDue,
  friendlySnoozed,
  KIND_LABELS,
  nextOccurrence,
  PRIORITY_STYLES,
  SNOOZE_PRESETS,
  type Reminder,
  type ReminderBucket,
} from "@/lib/reminders";
import { cn } from "@/lib/utils";

const remindersQuery = (userId: string) =>
  queryOptions({
    queryKey: ["reminders", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("reminders")
        .select("*")
        .eq("user_id", userId);
      if (error) throw error;
      return data;
    },
  });

const coursesQuery = (userId: string) =>
  queryOptions({
    queryKey: ["courses", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("courses")
        .select("code")
        .eq("user_id", userId)
        .order("code");
      if (error) throw error;
      return data;
    },
  });

export const Route = createFileRoute("/_authenticated/reminders")({
  head: () => ({
    meta: [
      { title: "Reminders — Study Bud" },
      { name: "description", content: "Deadlines, tests and to-dos, gently kept in order." },
      { property: "og:title", content: "Reminders — Study Bud" },
      { property: "og:description", content: "Deadlines, tests and to-dos, gently kept in order." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  beforeLoad: async ({ context }) => {
    const { data: profile } = await supabase
      .from("profiles")
      .select("onboarded")
      .eq("id", context.user.id)
      .maybeSingle();
    if (profile && !profile.onboarded) {
      throw redirect({ to: "/onboarding" });
    }
  },
  loader: ({ context }) => {
    context.queryClient.ensureQueryData(remindersQuery(context.user.id));
    context.queryClient.ensureQueryData(coursesQuery(context.user.id));
  },
  component: RemindersPage,
  errorComponent: ({ error }) => (
    <div role="alert" className="flex min-h-screen items-center justify-center bg-background px-6 text-center">
      <p className="max-w-md text-muted-foreground">
        Your reminders had a little wobble — {error instanceof Error ? error.message : String(error)}.
        A refresh usually sorts it.
      </p>
    </div>
  ),
});

type Bucketed = Record<ReminderBucket, Reminder[]>;

function groupReminders(reminders: Reminder[]): Bucketed {
  const groups: Bucketed = { overdue: [], today: [], upcoming: [], snoozed: [], done: [] };
  const now = new Date();
  for (const reminder of reminders) {
    groups[bucketFor(reminder, now)].push(reminder);
  }
  groups.overdue.sort(byDueAsc);
  groups.today.sort(byDueAsc);
  groups.upcoming.sort(byDueAsc);
  groups.snoozed.sort(byDueAsc);
  groups.done.sort(byCompletedDesc);
  return groups;
}

function RemindersPage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const { data: reminders } = useSuspenseQuery(remindersQuery(user.id));
  const { data: courses } = useSuspenseQuery(coursesQuery(user.id));

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Reminder | null>(null);
  const [doneOpen, setDoneOpen] = useState(false);

  const groups = useMemo(() => groupReminders(reminders), [reminders]);
  const openCount = groups.overdue.length + groups.today.length + groups.upcoming.length;

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ["reminders", user.id] });
    await queryClient.invalidateQueries({ queryKey: ["dashboard", "deadlines", user.id] });
  }

  async function handleSave(values: ReminderFormValues, editingId: string | null) {
    const dueAt = new Date(`${values.dueDate}T${values.dueTime || "09:00"}`).toISOString();
    const row = {
      title: values.title,
      kind: values.kind,
      course_code: values.courseCode || null,
      due_at: dueAt,
      priority: values.priority,
      repeat: values.repeat,
      notes: values.notes || null,
    };
    if (editingId) {
      // Rescheduling an open reminder clears any snooze so it shows up on time.
      const { error } = await supabase
        .from("reminders")
        .update({ ...row, snoozed_until: null })
        .eq("id", editingId);
      if (error) throw error;
    } else {
      const { error } = await supabase.from("reminders").insert({ ...row, user_id: user.id });
      if (error) throw error;
    }
    await refresh();
    toast.success(editingId ? "Reminder updated." : "Reminder added — we'll keep it in sight.");
  }

  async function handleDelete(id: string) {
    const { error } = await supabase.from("reminders").delete().eq("id", id);
    if (error) throw error;
    await refresh();
    toast.success("Reminder removed.");
  }

  async function handleComplete(reminder: Reminder) {
    if (reminder.repeat !== "none") {
      // Repeating reminders roll forward instead of closing.
      const { error } = await supabase
        .from("reminders")
        .update({
          due_at: nextOccurrence(reminder.due_at, reminder.repeat, new Date()),
          snoozed_until: null,
        })
        .eq("id", reminder.id);
      if (error) {
        toast.error("Couldn't roll that forward — try once more.");
        return;
      }
      toast.success("Done — see you next time round.");
    } else {
      const { error } = await supabase
        .from("reminders")
        .update({ completed_at: new Date().toISOString(), snoozed_until: null })
        .eq("id", reminder.id);
      if (error) {
        toast.error("Couldn't tick that off — try once more.");
        return;
      }
      toast.success("Ticked off — nice one.");
    }
    await refresh();
  }

  async function handleReopen(reminder: Reminder) {
    const { error } = await supabase
      .from("reminders")
      .update({ completed_at: null })
      .eq("id", reminder.id);
    if (error) {
      toast.error("Couldn't reopen that — try once more.");
      return;
    }
    await refresh();
  }

  async function handleSnooze(reminder: Reminder, presetId: "hour" | "evening" | "tomorrow") {
    const preset = SNOOZE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const { error } = await supabase
      .from("reminders")
      .update({ snoozed_until: preset.until(new Date()).toISOString() })
      .eq("id", reminder.id);
    if (error) {
      toast.error("Couldn't snooze that — try once more.");
      return;
    }
    await refresh();
    toast.success(`Snoozed ${preset.label.toLowerCase()}.`);
  }

  function openNew() {
    setEditing(null);
    setDialogOpen(true);
  }

  function openEdit(reminder: Reminder) {
    setEditing(reminder);
    setDialogOpen(true);
  }

  function renderRow(reminder: Reminder, bucket: ReminderBucket) {
    const done = bucket === "done";
    return (
      <li
        key={reminder.id}
        className={cn(
          "flex items-center gap-3 rounded-2xl border bg-card p-4",
          bucket === "overdue" && "border-destructive/40",
        )}
      >
        <button
          type="button"
          onClick={() => (done ? handleReopen(reminder) : handleComplete(reminder))}
          aria-label={done ? `Reopen ${reminder.title}` : `Mark ${reminder.title} done`}
          className={cn(
            "flex size-6 shrink-0 items-center justify-center rounded-full border-2 transition-colors",
            done
              ? "border-primary bg-primary text-primary-foreground"
              : "border-muted-foreground/40 text-transparent hover:border-primary hover:text-primary/40",
          )}
        >
          <Check className="size-4" />
        </button>

        <div className="min-w-0 flex-1">
          <p
            className={cn(
              "font-medium text-foreground",
              done && "text-muted-foreground line-through",
            )}
          >
            {reminder.title}
            {reminder.course_code ? (
              <span className="ml-2 text-sm font-normal text-muted-foreground">
                {reminder.course_code}
              </span>
            ) : null}
          </p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-muted-foreground">
            {bucket === "snoozed" && reminder.snoozed_until ? (
              <span className="inline-flex items-center gap-1">
                <MoonStar className="size-3.5" />
                {friendlySnoozed(reminder.snoozed_until)}
              </span>
            ) : done ? (
              "Done — lovely work"
            ) : (
              <span
                className={cn(
                  "inline-flex items-center gap-1",
                  bucket === "overdue" && "font-medium text-destructive",
                )}
              >
                {bucket === "overdue" && <CircleAlert className="size-3.5" />}
                {friendlyDue(reminder.due_at)}
              </span>
            )}
            {reminder.repeat !== "none" && (
              <span className="inline-flex items-center gap-1">
                <RotateCcw className="size-3.5" />
                {reminder.repeat === "daily" ? "daily" : "weekly"}
              </span>
            )}
          </p>
        </div>

        <span className="hidden shrink-0 rounded-full bg-secondary/50 px-2.5 py-1 text-xs font-medium text-secondary-foreground sm:inline">
          {KIND_LABELS[reminder.kind]}
        </span>
        <span
          className={cn(
            "shrink-0 rounded-full px-2.5 py-1 text-xs font-medium capitalize",
            PRIORITY_STYLES[reminder.priority],
          )}
        >
          {reminder.priority}
        </span>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label={`Actions for ${reminder.title}`}>
              <EllipsisVertical className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => openEdit(reminder)}>
              <Pencil className="size-4" />
              Edit
            </DropdownMenuItem>
            {!done && (
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>
                  <MoonStar className="size-4" />
                  Snooze
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  {SNOOZE_PRESETS.map((preset) => (
                    <DropdownMenuItem key={preset.id} onClick={() => handleSnooze(reminder, preset.id)}>
                      {preset.label}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-destructive focus:text-destructive"
              onClick={() => handleDelete(reminder.id)}
            >
              <Trash2 className="size-4" />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </li>
    );
  }

  function renderSection(
    title: string,
    icon: React.ReactNode,
    bucket: ReminderBucket,
    items: Reminder[],
  ) {
    if (items.length === 0) return null;
    return (
      <section className="mt-8">
        <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-foreground">
          {icon}
          {title}
          <span className="rounded-full bg-secondary/60 px-2 py-0.5 text-xs font-medium text-secondary-foreground">
            {items.length}
          </span>
        </h2>
        <ul className="mt-3 space-y-2.5">{items.map((r) => renderRow(r, bucket))}</ul>
      </section>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <div className="mx-auto max-w-3xl px-6 py-10">
        <header className="flex items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-semibold text-foreground">Reminders</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {openCount === 0
                ? "Nothing needs your attention right now."
                : `${openCount} ${openCount === 1 ? "thing" : "things"} to keep on your radar.`}
            </p>
          </div>
          <Button onClick={openNew} className="gap-2">
            <Plus className="size-4" />
            New reminder
          </Button>
        </header>

        {reminders.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-dashed bg-card/60 p-10 text-center">
            <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-secondary/50 text-secondary-foreground">
              <Sparkles className="size-7" />
            </span>
            <p className="mt-4 font-display text-xl font-semibold text-foreground">
              A clean slate
            </p>
            <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
              Add your first deadline, test or to-do and Study Bud will keep it warm for you.
            </p>
            <Button onClick={openNew} className="mt-5 gap-2">
              <Plus className="size-4" />
              Add your first reminder
            </Button>
          </div>
        ) : (
          <>
            {renderSection(
              "Needs attention",
              <CircleAlert className="size-5 text-destructive" />,
              "overdue",
              groups.overdue,
            )}
            {renderSection(
              "Due today",
              <AlarmClockCheck className="size-5 text-primary" />,
              "today",
              groups.today,
            )}
            {renderSection(
              "Coming up",
              <Bell className="size-5 text-primary" />,
              "upcoming",
              groups.upcoming,
            )}
            {renderSection(
              "Snoozed",
              <MoonStar className="size-5 text-muted-foreground" />,
              "snoozed",
              groups.snoozed,
            )}

            {groups.done.length > 0 && (
              <section className="mt-10">
                <button
                  type="button"
                  onClick={() => setDoneOpen((v) => !v)}
                  aria-expanded={doneOpen}
                  className="flex items-center gap-2 font-display text-lg font-semibold text-muted-foreground transition-colors hover:text-foreground"
                >
                  <ChevronDown
                    className={cn("size-5 transition-transform", !doneOpen && "-rotate-90")}
                  />
                  Done
                  <span className="rounded-full bg-secondary/60 px-2 py-0.5 text-xs font-medium text-secondary-foreground">
                    {groups.done.length}
                  </span>
                </button>
                {doneOpen && (
                  <ul className="mt-3 space-y-2.5">
                    {groups.done.map((r) => renderRow(r, "done"))}
                  </ul>
                )}
              </section>
            )}
          </>
        )}
      </div>

      <ReminderDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        reminder={editing}
        courses={courses}
        onSave={handleSave}
        onDelete={handleDelete}
      />
    </div>
  );
}
