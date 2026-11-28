import { useEffect, useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DAY_NAMES,
  ENTRY_COLORS,
  KIND_LABELS,
  minutesToTime,
  timeToMinutes,
  type TimetableEntry,
} from "@/lib/timetable";
import type { Enums } from "@/integrations/supabase/types";
import { cn } from "@/lib/utils";

export type EntryFormValues = {
  courseCode: string;
  title: string;
  kind: Enums<"entry_kind">;
  venue: string;
  lecturer: string;
  repeat: Enums<"repeat_kind">;
  dayOfWeek: number;
  date: string;
  startTime: string;
  endTime: string;
  color: string;
};

export type EntryPrefill = {
  dayOfWeek?: number;
  date?: string;
  startHour?: number;
  startMinute?: number;
  endMinute?: number;
};

type CourseOption = { code: string; color: string };

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entry: TimetableEntry | null;
  prefill: EntryPrefill | null;
  courses: CourseOption[];
  onSave: (values: EntryFormValues, editingId: string | null) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
};

const KINDS: Enums<"entry_kind">[] = ["class", "lab", "tutorial", "study"];
const WEEKDAY_CHOICES = [1, 2, 3, 4, 5, 6, 0];

export function EntryDialog({ open, onOpenChange, entry, prefill, courses, onSave, onDelete }: Props) {
  const [courseCode, setCourseCode] = useState("");
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<Enums<"entry_kind">>("class");
  const [venue, setVenue] = useState("");
  const [lecturer, setLecturer] = useState("");
  const [repeat, setRepeat] = useState<Enums<"repeat_kind">>("weekly");
  const [dayOfWeek, setDayOfWeek] = useState(1);
  const [date, setDate] = useState("");
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("10:00");
  const [color, setColor] = useState<string>(ENTRY_COLORS[0]!);
  const [saving, setSaving] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setConfirmingDelete(false);
    setSaving(false);
    setDeleting(false);
    if (entry) {
      setCourseCode(entry.course_code);
      setTitle(entry.title ?? "");
      setKind(entry.kind);
      setVenue(entry.venue ?? "");
      setLecturer(entry.lecturer ?? "");
      setRepeat(entry.repeat);
      setDayOfWeek(entry.day_of_week);
      setDate(entry.one_off_date ?? "");
      setStartTime(entry.start_time.slice(0, 5));
      setEndTime(entry.end_time.slice(0, 5));
      setColor(entry.color);
    } else {
      const startMinute = prefill?.startMinute ?? (prefill?.startHour ?? 9) * 60;
      setCourseCode("");
      setTitle("");
      setKind("class");
      setVenue("");
      setLecturer("");
      setRepeat("weekly");
      setDayOfWeek(prefill?.dayOfWeek ?? 1);
      setDate(prefill?.date ?? "");
      setStartTime(minutesToTime(startMinute));
      setEndTime(minutesToTime(prefill?.endMinute ?? startMinute + 60));
      setColor(ENTRY_COLORS[0]!);
    }
  }, [open, entry, prefill]);

  function handleCourseCodeChange(value: string) {
    setCourseCode(value);
    const match = courses.find((c) => c.code.toLowerCase() === value.trim().toLowerCase());
    if (match) setColor(match.color);
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!courseCode.trim()) {
      toast.error("Give the class a course code — even a short nickname works.");
      return;
    }
    if (repeat === "once" && !date) {
      toast.error("Pick the date for this one-off session.");
      return;
    }
    if (timeToMinutes(endTime) <= timeToMinutes(startTime)) {
      toast.error("The finish time needs to be after the start time.");
      return;
    }
    setSaving(true);
    try {
      const saved = await onSave(
        {
          courseCode: courseCode.trim(),
          title: title.trim(),
          kind,
          venue: venue.trim(),
          lecturer: lecturer.trim(),
          repeat,
          dayOfWeek,
          date,
          startTime,
          endTime,
          color,
        },
        entry?.id ?? null,
      );
      if (saved) onOpenChange(false);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!entry) return;
    if (!confirmingDelete) {
      setConfirmingDelete(true);
      return;
    }
    setDeleting(true);
    try {
      const deleted = await onDelete(entry.id);
      if (deleted) onOpenChange(false);
    } finally {
      setDeleting(false);
      setConfirmingDelete(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">
            {entry ? "Tidy up this session" : "Add to your timetable"}
          </DialogTitle>
          <DialogDescription>
            {entry
              ? "Change the details, move it, or take it off the week."
              : "A class, lab, tutorial or a study block — whatever fills the hour."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="entry-code">Course code</Label>
              <Input
                id="entry-code"
                value={courseCode}
                onChange={(e) => handleCourseCodeChange(e.target.value)}
                placeholder="e.g. CSC 201"
                list="course-code-options"
                autoComplete="off"
              />
              <datalist id="course-code-options">
                {courses.map((c) => (
                  <option key={c.code} value={c.code} />
                ))}
              </datalist>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Type</Label>
              <Select value={kind} onValueChange={(v) => setKind(v as Enums<"entry_kind">)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {KINDS.map((k) => (
                    <SelectItem key={k} value={k}>
                      {KIND_LABELS[k]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="entry-title">Title (optional)</Label>
            <Input
              id="entry-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Data Structures"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="entry-venue">Venue (optional)</Label>
              <Input
                id="entry-venue"
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                placeholder="e.g. LT 2"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="entry-lecturer">Lecturer (optional)</Label>
              <Input
                id="entry-lecturer"
                value={lecturer}
                onChange={(e) => setLecturer(e.target.value)}
                placeholder="e.g. Dr. Ada"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label>Repeats</Label>
              <Select value={repeat} onValueChange={(v) => setRepeat(v as Enums<"repeat_kind">)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="weekly">Every week</SelectItem>
                  <SelectItem value="once">Just once</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {repeat === "weekly" ? (
              <div className="flex flex-col gap-1.5">
                <Label>Day</Label>
                <Select value={String(dayOfWeek)} onValueChange={(v) => setDayOfWeek(Number(v))}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {WEEKDAY_CHOICES.map((d) => (
                      <SelectItem key={d} value={String(d)}>
                        {DAY_NAMES[d]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="entry-date">Date</Label>
                <Input id="entry-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="entry-start">Starts</Label>
              <Input
                id="entry-start"
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="entry-end">Ends</Label>
              <Input
                id="entry-end"
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>Colour tag</Label>
            <div className="flex gap-2">
              {ENTRY_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Colour ${c}`}
                  onClick={() => setColor(c)}
                  className={cn(
                    "size-8 rounded-full border-2 transition-transform",
                    color === c ? "scale-110 border-foreground" : "border-transparent",
                  )}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          <DialogFooter className="mt-2 flex-col gap-2 sm:flex-row sm:justify-between">
            {entry ? (
              <Button
                type="button"
                variant="ghost"
                className="gap-2 text-destructive hover:text-destructive"
                disabled={deleting || saving}
                onClick={handleDelete}
              >
                {deleting ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
                {confirmingDelete ? "Tap again to remove" : "Remove"}
              </Button>
            ) : (
              <span />
            )}
            <Button type="submit" disabled={saving || deleting}>
              {saving && <Loader2 className="size-4 animate-spin" />}
              {saving ? "Saving…" : entry ? "Save changes" : "Add to timetable"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
