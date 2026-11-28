import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Tables } from "@/integrations/supabase/types";

type ReadingGoal = Tables<"reading_goals">;
export type ReadingGoalValues = Pick<
  ReadingGoal,
  "course_code" | "minutes_per_session" | "sessions_per_week" | "preferred_days" | "preferred_time"
>;

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  goal: ReadingGoal | null;
  onSave: (values: ReadingGoalValues, goalId: string | null) => Promise<void>;
};

const WEEKDAYS = [
  { value: 1, label: "Mon" },
  { value: 2, label: "Tue" },
  { value: 3, label: "Wed" },
  { value: 4, label: "Thu" },
  { value: 5, label: "Fri" },
  { value: 6, label: "Sat" },
  { value: 0, label: "Sun" },
];

export function ReadingGoalDialog({ open, onOpenChange, goal, onSave }: Props) {
  const [courseCode, setCourseCode] = useState("");
  const [minutes, setMinutes] = useState("45");
  const [sessions, setSessions] = useState("3");
  const [days, setDays] = useState<number[]>([1, 3, 5]);
  const [time, setTime] = useState("17:00");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCourseCode(goal?.course_code ?? "");
    setMinutes(`${goal?.minutes_per_session ?? 45}`);
    setSessions(`${goal?.sessions_per_week ?? 3}`);
    setDays(goal?.preferred_days?.length ? goal.preferred_days : [1, 3, 5]);
    setTime(goal?.preferred_time?.slice(0, 5) ?? "17:00");
    setSaving(false);
  }, [goal, open]);

  function toggleDay(day: number) {
    setDays((current) =>
      current.includes(day) ? current.filter((value) => value !== day) : [...current, day],
    );
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const minutesValue = Number(minutes);
    const sessionsValue = Number(sessions);
    if (!courseCode.trim() || !Number.isInteger(minutesValue) || minutesValue < 1 ||
      !Number.isInteger(sessionsValue) || sessionsValue < 1 || sessionsValue > 14 || days.length === 0) {
      toast.error("Add a course, a session length, a weekly target and at least one study day.");
      return;
    }

    setSaving(true);
    try {
      await onSave(
        {
          course_code: courseCode.trim().toUpperCase(),
          minutes_per_session: minutesValue,
          sessions_per_week: sessionsValue,
          preferred_days: days,
          preferred_time: time || null,
        },
        goal?.id ?? null,
      );
      onOpenChange(false);
    } catch {
      toast.error("That reading goal didn't save — please try once more.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{goal ? "Edit reading goal" : "New reading goal"}</DialogTitle>
          <DialogDescription>Choose a steady rhythm that feels doable this week.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSave} className="grid gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="reading-course">Course code</Label>
            <Input
              id="reading-course"
              value={courseCode}
              onChange={(event) => setCourseCode(event.target.value)}
              placeholder="e.g. BIO 201"
              autoFocus
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="reading-minutes">Minutes per session</Label>
              <Input id="reading-minutes" type="number" min="1" value={minutes} onChange={(event) => setMinutes(event.target.value)} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="reading-count">Sessions each week</Label>
              <Input id="reading-count" type="number" min="1" max="14" value={sessions} onChange={(event) => setSessions(event.target.value)} />
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label>Preferred days</Label>
            <div className="grid grid-cols-7 gap-1.5">
              {WEEKDAYS.map((day) => (
                <Button
                  key={day.value}
                  type="button"
                  size="sm"
                  variant={days.includes(day.value) ? "default" : "outline"}
                  aria-pressed={days.includes(day.value)}
                  onClick={() => toggleDay(day.value)}
                  className="px-1"
                >
                  {day.label}
                </Button>
              ))}
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="reading-time">Preferred time</Label>
            <Input id="reading-time" type="time" value={time} onChange={(event) => setTime(event.target.value)} />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="size-4 animate-spin" />}
              {goal ? "Save changes" : "Create reading goal"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}