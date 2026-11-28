import { useMemo, useState } from "react";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { CalendarPlus, ChevronLeft, ChevronRight, Clock, MapPin, Sparkles } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { AppHeader } from "@/components/layout/app-header";
import { EntryDialog, type EntryFormValues, type EntryPrefill } from "@/components/timetable/entry-dialog";
import { WeekGrid, type MovePatch } from "@/components/timetable/week-grid";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DAY_NAMES,
  DAY_NAMES_SHORT,
  KIND_LABELS,
  WEEK_ORDER,
  entryLabel,
  findClashes,
  findOverlapOn,
  freeSlotsForDate,
  occurrencesOn,
  prettyTime,
  timeToMinutes,
  todayIso,
  weekDates,
  type TimetableEntry,
} from "@/lib/timetable";
import { cn } from "@/lib/utils";

const entriesQuery = (userId: string) =>
  queryOptions({
    queryKey: ["timetable", "entries", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("timetable_entries")
        .select("*")
        .eq("user_id", userId)
        .order("start_time");
      if (error) throw error;
      return data;
    },
  });

const coursesQuery = (userId: string) =>
  queryOptions({
    queryKey: ["timetable", "courses", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("courses")
        .select("code, color")
        .eq("user_id", userId)
        .order("code");
      if (error) throw error;
      return data;
    },
  });

export const Route = createFileRoute("/_authenticated/timetable")({
  head: () => ({
    meta: [
      { title: "Timetable — Study Bud" },
      { name: "description", content: "Your week at a glance — classes, labs and study blocks." },
      { property: "og:title", content: "Timetable — Study Bud" },
      { property: "og:description", content: "Your week at a glance — classes, labs and study blocks." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  beforeLoad: async ({ context }) => {
    const { data: profile } = await supabase
      .from("profiles")
      .select("onboarded, timetable_start, timetable_end")
      .eq("id", context.user.id)
      .maybeSingle();
    if (profile && !profile.onboarded) {
      throw redirect({ to: "/onboarding" });
    }
    return { profile };
  },
  loader: ({ context }) => {
    context.queryClient.ensureQueryData(entriesQuery(context.user.id));
    context.queryClient.ensureQueryData(coursesQuery(context.user.id));
  },
  component: TimetablePage,
  errorComponent: ({ error }) => (
    <div role="alert" className="flex min-h-screen items-center justify-center bg-background px-6 text-center">
      <p className="max-w-md text-muted-foreground">
        The timetable had a little wobble — {error instanceof Error ? error.message : String(error)}.
        A refresh usually sorts it.
      </p>
    </div>
  ),
});

function friendlyWeekLabel(dates: string[]): string {
  const first = new Date(`${dates[0]}T00:00:00`);
  const last = new Date(`${dates[6]}T00:00:00`);
  const sameMonth = first.getMonth() === last.getMonth();
  const opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" };
  return sameMonth
    ? `${first.getDate()} – ${last.toLocaleDateString(undefined, opts)}`
    : `${first.toLocaleDateString(undefined, opts)} – ${last.toLocaleDateString(undefined, opts)}`;
}

function TimetablePage() {
  const queryClient = useQueryClient();
  const { profile, user } = Route.useRouteContext();

  const { data: entries } = useSuspenseQuery(entriesQuery(user.id));
  const { data: courses } = useSuspenseQuery(coursesQuery(user.id));

  const [weekOffset, setWeekOffset] = useState(0);
  const [selectedWeekday, setSelectedWeekday] = useState(() => new Date().getDay());
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<TimetableEntry | null>(null);
  const [prefill, setPrefill] = useState<EntryPrefill | null>(null);

  const dates = useMemo(() => weekDates(weekOffset), [weekOffset]);
  const selectedDate =
    dates.find((date) => new Date(`${date}T00:00:00`).getDay() === selectedWeekday) ?? dates[0]!;
  const dayStart = timeToMinutes(profile?.timetable_start ?? "08:00");
  const dayEnd = timeToMinutes(profile?.timetable_end ?? "20:00");
  const clashIds = useMemo(() => findClashes(entries, dates), [entries, dates]);

  function invalidate() {
    return queryClient.invalidateQueries({ queryKey: ["timetable"] });
  }

  function openAdd(prefillValue: EntryPrefill | null = null) {
    setEditing(null);
    setPrefill(prefillValue);
    setDialogOpen(true);
  }

  function openEdit(entry: TimetableEntry) {
    setEditing(entry);
    setPrefill(null);
    setDialogOpen(true);
  }

  async function handleMove(entry: TimetableEntry, patch: MovePatch) {
    const { error } = await supabase
      .from("timetable_entries")
      .update({
        day_of_week: patch.day_of_week,
        one_off_date: entry.repeat === "once" ? patch.one_off_date : null,
        start_time: patch.start_time,
        end_time: patch.end_time,
        updated_at: new Date().toISOString(),
      })
      .eq("id", entry.id)
      .eq("user_id", user.id);
    if (error) throw error;
    await invalidate();
  }

  async function handleSave(values: EntryFormValues, editingId: string | null): Promise<boolean> {
    const row = {
      course_code: values.courseCode,
      title: values.title || null,
      kind: values.kind,
      venue: values.venue || null,
      lecturer: values.lecturer || null,
      repeat: values.repeat,
      day_of_week:
        values.repeat === "weekly"
          ? values.dayOfWeek
          : new Date(`${values.date}T00:00:00`).getDay(),
      one_off_date: values.repeat === "once" ? values.date : null,
      start_time: values.startTime,
      end_time: values.endTime,
      color: values.color,
      updated_at: new Date().toISOString(),
    };

    // Friendly heads-up if this lands on top of something else this week.
    const checkDate =
      values.repeat === "once"
        ? values.date
        : dates[WEEK_ORDER.indexOf(row.day_of_week as (typeof WEEK_ORDER)[number])];
    const others = entries.filter((e) => e.id !== editingId);
    const clash = checkDate
      ? findOverlapOn(others, checkDate, timeToMinutes(values.startTime), timeToMinutes(values.endTime))
      : null;

    const { error } = editingId
      ? await supabase.from("timetable_entries").update(row).eq("id", editingId).eq("user_id", user.id)
      : await supabase.from("timetable_entries").insert({ ...row, user_id: user.id });
    if (error) {
      toast.error("That didn't save — give it one more try.");
      return false;
    }

    // Remember the course code + colour for next time.
    if (!courses.some((c) => c.code.toLowerCase() === values.courseCode.toLowerCase())) {
      await supabase
        .from("courses")
        .insert({ user_id: user.id, code: values.courseCode, color: values.color })
        .then(() => undefined, () => undefined);
    }

    await invalidate();
    toast.success(editingId ? "Saved — all tidy." : "Added to your week.");
    if (clash) {
      toast.warning(`Heads up — it overlaps ${entryLabel(clash)}. The little triangle marks the spot.`);
    }
    return true;
  }

  async function handleDelete(id: string): Promise<boolean> {
    const { error } = await supabase
      .from("timetable_entries")
      .delete()
      .eq("id", id)
      .eq("user_id", user.id);
    if (error) {
      toast.error("That wouldn't budge — try once more.");
      return false;
    }
    await invalidate();
    toast.success("Off the timetable — a little more breathing room.");
    return true;
  }

  const dayEntries = occurrencesOn(entries, selectedDate).sort(
    (a, b) => timeToMinutes(a.start_time) - timeToMinutes(b.start_time),
  );
  const freeSlots = freeSlotsForDate(entries, selectedDate, dayStart, dayEnd);

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-semibold text-foreground">Your timetable</h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Drag a block to move it, tap a gap to fill it.
            </p>
          </div>
          <Button className="gap-2" onClick={() => openAdd()}>
            <CalendarPlus className="size-4" />
            Add a class
          </Button>
        </div>

        {/* Week navigation */}
        <div className="mt-6 flex items-center justify-between gap-2">
          <Button variant="outline" size="icon" aria-label="Previous week" onClick={() => setWeekOffset((o) => o - 1)}>
            <ChevronLeft className="size-4" />
          </Button>
          <div className="text-center">
            <p className="text-sm font-medium text-foreground">{friendlyWeekLabel(dates)}</p>
            {weekOffset !== 0 && (
              <button
                className="text-xs text-primary underline-offset-2 hover:underline"
                onClick={() => {
                  setWeekOffset(0);
                  setSelectedWeekday(new Date().getDay());
                }}
              >
                Back to this week
              </button>
            )}
          </div>
          <Button variant="outline" size="icon" aria-label="Next week" onClick={() => setWeekOffset((o) => o + 1)}>
            <ChevronRight className="size-4" />
          </Button>
        </div>

        {clashIds.size > 0 && (
          <p className="mt-4 rounded-xl bg-accent/30 px-4 py-2.5 text-sm text-accent-foreground">
            Two of your sessions overlap this week — they're marked with a little triangle. Tap one to nudge it.
          </p>
        )}

        <Tabs defaultValue="week" className="mt-4">
          <TabsList>
            <TabsTrigger value="week">Week</TabsTrigger>
            <TabsTrigger value="day">Day</TabsTrigger>
          </TabsList>

          <TabsContent value="week" className="mt-4">
            {entries.length === 0 ? (
              <div className="rounded-2xl border border-dashed bg-card/60 p-10 text-center">
                <p className="font-display text-lg font-medium text-foreground">Your week is a blank page</p>
                <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
                  Add your first class and watch the week take shape — colour-coded, clash-checked and calm.
                </p>
                <Button className="mt-4 gap-2" onClick={() => openAdd()}>
                  <CalendarPlus className="size-4" />
                  Add your first class
                </Button>
              </div>
            ) : (
              <WeekGrid
                entries={entries}
                dates={dates}
                dayStart={dayStart}
                dayEnd={dayEnd}
                clashIds={clashIds}
                onEdit={openEdit}
                onMove={handleMove}
                onAddAt={(dayOfWeek, hour, date) => openAdd({ dayOfWeek, startHour: hour, date })}
              />
            )}
          </TabsContent>

          <TabsContent value="day" className="mt-4">
            {/* Day chips */}
            <div className="flex flex-wrap gap-1.5">
              {dates.map((date, i) => {
                const active = date === selectedDate;
                const isToday = date === todayIso();
                return (
                  <button
                    key={date}
                    onClick={() => setSelectedWeekday(WEEK_ORDER[i]!)}
                    className={cn(
                      "flex min-w-12 flex-col items-center rounded-xl border px-2.5 py-1.5 text-xs transition-colors",
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : "bg-card text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <span className="font-medium">{DAY_NAMES_SHORT[WEEK_ORDER[i]!]}</span>
                    <span className={cn("text-sm", active ? "font-semibold" : "", isToday && !active ? "text-primary" : "")}>
                      {Number(date.slice(8, 10))}
                    </span>
                  </button>
                );
              })}
            </div>

            <h2 className="mt-6 font-display text-lg font-semibold text-foreground">
              {DAY_NAMES[selectedWeekday]},{" "}
              {new Date(`${selectedDate}T00:00:00`).toLocaleDateString(undefined, {
                day: "numeric",
                month: "long",
              })}
            </h2>

            {dayEntries.length === 0 ? (
              <div className="mt-4 rounded-2xl border border-dashed bg-card/60 p-6 text-center">
                <p className="flex items-center justify-center gap-2 text-muted-foreground">
                  <Sparkles className="size-4 text-primary" />
                  Nothing scheduled — the whole day is yours.
                </p>
              </div>
            ) : (
              <ul className="mt-4 space-y-3">
                {dayEntries.map((entry) => (
                  <li key={entry.id}>
                    <button
                      onClick={() => openEdit(entry)}
                      className="flex w-full items-center gap-4 rounded-2xl border bg-card p-4 text-left transition-shadow hover:shadow-sm"
                    >
                      <span
                        className="h-12 w-1.5 shrink-0 rounded-full"
                        style={{ backgroundColor: entry.color }}
                        aria-hidden
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-foreground">{entryLabel(entry)}</p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-muted-foreground">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="size-3.5" />
                            {prettyTime(timeToMinutes(entry.start_time))} – {prettyTime(timeToMinutes(entry.end_time))}
                          </span>
                          {entry.venue && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="size-3.5" />
                              {entry.venue}
                            </span>
                          )}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-secondary/50 px-2.5 py-1 text-xs font-medium text-secondary-foreground">
                        {KIND_LABELS[entry.kind]}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {/* Free slots */}
            <h3 className="mt-8 text-sm font-medium text-foreground">Free time this day</h3>
            {freeSlots.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">
                A packed one — no gaps of 45 minutes or more. Be kind to future you.
              </p>
            ) : (
              <div className="mt-2 flex flex-wrap gap-2">
                {freeSlots.map((slot) => (
                  <button
                    key={slot.start}
                    onClick={() =>
                      openAdd({
                        dayOfWeek: selectedWeekday,
                        date: selectedDate,
                        startMinute: slot.start,
                        endMinute: Math.min(slot.start + 60, slot.end),
                      })
                    }
                    className="rounded-full border border-dashed border-primary/40 bg-secondary/30 px-3.5 py-1.5 text-sm text-secondary-foreground transition-colors hover:bg-secondary/60"
                    title="Tap to plan something here"
                  >
                    {prettyTime(slot.start)} – {prettyTime(slot.end)}
                  </button>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </main>

      <EntryDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        entry={editing}
        prefill={prefill}
        courses={courses}
        onSave={handleSave}
        onDelete={handleDelete}
      />
    </div>
  );
}
