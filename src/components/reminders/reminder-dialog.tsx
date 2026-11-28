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
import { Textarea } from "@/components/ui/textarea";
import {
  KIND_LABELS,
  PRIORITY_LABELS,
  type Priority,
  type Reminder,
  type ReminderKind,
  type ReminderRepeat,
} from "@/lib/reminders";

export type ReminderFormValues = {
  title: string;
  kind: ReminderKind;
  courseCode: string;
  dueDate: string;
  dueTime: string;
  priority: Priority;
  repeat: ReminderRepeat;
  notes: string;
};

type CourseOption = { code: string };

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reminder: Reminder | null;
  courses: CourseOption[];
  onSave: (values: ReminderFormValues, editingId: string | null) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
};

const KINDS: ReminderKind[] = ["assignment", "test", "exam", "deadline", "custom"];
const PRIORITIES: Priority[] = ["high", "medium", "low"];
const REPEATS: { value: ReminderRepeat; label: string }[] = [
  { value: "none", label: "Does not repeat" },
  { value: "daily", label: "Every day" },
  { value: "weekly", label: "Every week" },
];

function toDateInput(iso: string): string {
  const d = new Date(iso);
  const m = `${d.getMonth() + 1}`.padStart(2, "0");
  const day = `${d.getDate()}`.padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

function toTimeInput(iso: string): string {
  const d = new Date(iso);
  return `${`${d.getHours()}`.padStart(2, "0")}:${`${d.getMinutes()}`.padStart(2, "0")}`;
}

function defaultDueDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return toDateInput(d.toISOString());
}

export function ReminderDialog({ open, onOpenChange, reminder, courses, onSave, onDelete }: Props) {
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<ReminderKind>("assignment");
  const [courseCode, setCourseCode] = useState("");
  const [dueDate, setDueDate] = useState(defaultDueDate());
  const [dueTime, setDueTime] = useState("09:00");
  const [priority, setPriority] = useState<Priority>("medium");
  const [repeat, setRepeat] = useState<ReminderRepeat>("none");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle(reminder?.title ?? "");
    setKind(reminder?.kind ?? "assignment");
    setCourseCode(reminder?.course_code ?? "");
    setDueDate(reminder ? toDateInput(reminder.due_at) : defaultDueDate());
    setDueTime(reminder ? toTimeInput(reminder.due_at) : "09:00");
    setPriority(reminder?.priority ?? "medium");
    setRepeat(reminder?.repeat ?? "none");
    setNotes(reminder?.notes ?? "");
    setSaving(false);
    setDeleting(false);
  }, [open, reminder]);

  const canSave = title.trim().length > 0 && dueDate.length > 0 && !saving && !deleting;

  async function handleSave() {
    if (!canSave) return;
    setSaving(true);
    try {
      await onSave(
        { title: title.trim(), kind, courseCode, dueDate, dueTime, priority, repeat, notes: notes.trim() },
        reminder?.id ?? null,
      );
      onOpenChange(false);
    } catch {
      toast.error("That reminder didn't save — give it another go.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!reminder || deleting) return;
    setDeleting(true);
    try {
      await onDelete(reminder.id);
      onOpenChange(false);
    } catch {
      toast.error("Couldn't remove that one — try once more.");
      setDeleting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{reminder ? "Edit reminder" : "New reminder"}</DialogTitle>
          <DialogDescription>
            {reminder
              ? "Tweak the details and you're set."
              : "Give it a name and a date — Study Bud keeps an eye on the rest."}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="reminder-title">Title</Label>
            <Input
              id="reminder-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. CHM 201 problem set"
              autoFocus
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label>Kind</Label>
              <Select value={kind} onValueChange={(v) => setKind(v as ReminderKind)}>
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
            <div className="grid gap-1.5">
              <Label>Course</Label>
              <Select
                value={courseCode || "none"}
                onValueChange={(v) => setCourseCode(v === "none" ? "" : v)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No course</SelectItem>
                  {courses.map((c) => (
                    <SelectItem key={c.code} value={c.code}>
                      {c.code}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="reminder-date">Due date</Label>
              <Input
                id="reminder-date"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="reminder-time">Time</Label>
              <Input
                id="reminder-time"
                type="time"
                value={dueTime}
                onChange={(e) => setDueTime(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label>Priority</Label>
              <Select value={priority} onValueChange={(v) => setPriority(v as Priority)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PRIORITIES.map((p) => (
                    <SelectItem key={p} value={p}>
                      {PRIORITY_LABELS[p]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label>Repeats</Label>
              <Select value={repeat} onValueChange={(v) => setRepeat(v as ReminderRepeat)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {REPEATS.map((r) => (
                    <SelectItem key={r.value} value={r.value}>
                      {r.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="reminder-notes">Notes <span className="text-muted-foreground">(optional)</span></Label>
            <Textarea
              id="reminder-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Anything to remember — chapter, submission link, group members…"
              rows={2}
            />
          </div>
        </div>

        <DialogFooter className="gap-2 sm:justify-between">
          {reminder ? (
            <Button
              type="button"
              variant="ghost"
              className="gap-2 text-destructive hover:text-destructive"
              onClick={handleDelete}
              disabled={deleting || saving}
            >
              {deleting ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
              Delete
            </Button>
          ) : (
            <span />
          )}
          <Button type="button" onClick={handleSave} disabled={!canSave}>
            {saving && <Loader2 className="size-4 animate-spin" />}
            {reminder ? "Save changes" : "Add reminder"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
