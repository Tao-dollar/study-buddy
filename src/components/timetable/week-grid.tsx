import { useState } from "react";
import { AlertTriangle, GripVertical } from "lucide-react";
import { toast } from "sonner";

import {
  DAY_NAMES_SHORT,
  WEEK_ORDER,
  entryLabel,
  findOverlapOn,
  minutesToTime,
  occurrencesOn,
  prettyTime,
  timeToMinutes,
  todayIso,
  type TimetableEntry,
} from "@/lib/timetable";
import { cn } from "@/lib/utils";

export const HOUR_HEIGHT = 56; // px per hour row

export type MovePatch = {
  day_of_week: number;
  one_off_date: string | null;
  start_time: string;
  end_time: string;
};

type Props = {
  entries: TimetableEntry[];
  dates: string[];
  dayStart: number;
  dayEnd: number;
  clashIds: Set<string>;
  onEdit: (entry: TimetableEntry) => void;
  onMove: (entry: TimetableEntry, patch: MovePatch) => Promise<void>;
  onAddAt: (dayOfWeek: number, hour: number, date: string) => void;
};

export function WeekGrid({ entries, dates, dayStart, dayEnd, clashIds, onEdit, onMove, onAddAt }: Props) {
  const [dropTarget, setDropTarget] = useState<{ date: string; hour: number } | null>(null);
  const [moving, setMoving] = useState(false);

  const startHour = Math.floor(dayStart / 60);
  const endHour = Math.ceil(dayEnd / 60);
  const hours = Array.from({ length: endHour - startHour }, (_, i) => startHour + i);
  const totalHeight = hours.length * HOUR_HEIGHT;
  const today = todayIso();

  async function handleDrop(date: string, hour: number, event: React.DragEvent) {
    event.preventDefault();
    setDropTarget(null);
    if (moving) return;
    const entryId = event.dataTransfer.getData("text/plain");
    const entry = entries.find((e) => e.id === entryId);
    if (!entry) return;

    const duration = timeToMinutes(entry.end_time) - timeToMinutes(entry.start_time);
    const newStart = hour * 60;
    const newEnd = newStart + duration;
    const weekday = new Date(`${date}T00:00:00`).getDay();

    if (
      (entry.repeat === "weekly" && entry.day_of_week === weekday && timeToMinutes(entry.start_time) === newStart) ||
      (entry.repeat === "once" && entry.one_off_date === date && timeToMinutes(entry.start_time) === newStart)
    ) {
      return; // dropped where it already sits
    }

    const others = entries.filter((e) => e.id !== entry.id);
    const clash = findOverlapOn(others, date, newStart, newEnd);

    setMoving(true);
    try {
      await onMove(entry, {
        day_of_week: weekday,
        one_off_date: entry.repeat === "once" ? date : null,
        start_time: minutesToTime(newStart),
        end_time: minutesToTime(newEnd),
      });
      if (clash) {
        toast.warning(`Moved, but it now overlaps ${entryLabel(clash)} — worth a second look.`);
      } else {
        toast.success("Moved — looking tidy.");
      }
    } catch {
      toast.error("That move didn't stick — try once more.");
    } finally {
      setMoving(false);
    }
  }

  return (
    <div className="overflow-x-auto rounded-2xl border bg-card">
      <div className="min-w-[760px]">
        {/* Day headers */}
        <div className="flex border-b">
          <div className="w-14 shrink-0" />
          {dates.map((date, i) => {
            const isToday = date === today;
            const dayNum = Number(date.slice(8, 10));
            return (
              <div key={date} className="flex-1 border-l px-2 py-2 text-center">
                <p className={cn("text-xs font-medium", isToday ? "text-primary" : "text-muted-foreground")}>
                  {DAY_NAMES_SHORT[WEEK_ORDER[i]!]}
                </p>
                <p
                  className={cn(
                    "mx-auto mt-0.5 flex size-7 items-center justify-center rounded-full text-sm",
                    isToday ? "bg-primary font-semibold text-primary-foreground" : "text-foreground",
                  )}
                >
                  {dayNum}
                </p>
              </div>
            );
          })}
        </div>

        {/* Grid body */}
        <div className="flex">
          {/* Time gutter */}
          <div className="w-14 shrink-0" style={{ height: totalHeight }}>
            {hours.map((hour) => (
              <div key={hour} className="relative" style={{ height: HOUR_HEIGHT }}>
                <span className="absolute -top-2 right-2 text-[11px] text-muted-foreground">
                  {minutesToTime(hour * 60)}
                </span>
              </div>
            ))}
          </div>

          {/* Day columns */}
          {dates.map((date, i) => {
            const dayOfWeek = WEEK_ORDER[i]!;
            const dayEntries = occurrencesOn(entries, date);
            return (
              <div key={date} className="relative flex-1 border-l" style={{ height: totalHeight }}>
                {/* Hour rows = drop zones + click-to-add */}
                {hours.map((hour) => {
                  const isTarget = dropTarget?.date === date && dropTarget.hour === hour;
                  return (
                    <div
                      key={hour}
                      role="button"
                      tabIndex={-1}
                      aria-label={`Add something on ${DAY_NAMES_SHORT[dayOfWeek]} at ${minutesToTime(hour * 60)}`}
                      onClick={() => onAddAt(dayOfWeek, hour, date)}
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = "move";
                        setDropTarget({ date, hour });
                      }}
                      onDragLeave={() => {
                        setDropTarget((current) =>
                          current?.date === date && current.hour === hour ? null : current,
                        );
                      }}
                      onDrop={(e) => void handleDrop(date, hour, e)}
                      className={cn(
                        "cursor-pointer border-b border-border/50 transition-colors",
                        isTarget ? "bg-secondary/40" : "hover:bg-secondary/20",
                      )}
                      style={{ height: HOUR_HEIGHT }}
                    />
                  );
                })}

                {/* Entries */}
                {dayEntries.map((entry) => {
                  const start = timeToMinutes(entry.start_time);
                  const end = timeToMinutes(entry.end_time);
                  const top = ((start - startHour * 60) / 60) * HOUR_HEIGHT;
                  const height = Math.max(((end - start) / 60) * HOUR_HEIGHT - 3, 22);
                  const clashing = clashIds.has(entry.id);
                  return (
                    <div
                      key={entry.id}
                      draggable={!moving}
                      onDragStart={(e) => {
                        e.dataTransfer.setData("text/plain", entry.id);
                        e.dataTransfer.effectAllowed = "move";
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        onEdit(entry);
                      }}
                      className={cn(
                        "group absolute right-1 left-1 z-10 cursor-grab overflow-hidden rounded-lg border-l-4 px-1.5 py-1 text-left shadow-sm transition-shadow hover:shadow-md active:cursor-grabbing",
                        clashing && "ring-2 ring-accent",
                      )}
                      style={{
                        top,
                        height,
                        backgroundColor: `${entry.color}22`,
                        borderLeftColor: entry.color,
                      }}
                    >
                      <div className="flex items-start justify-between gap-1">
                        <p className="truncate text-xs leading-tight font-semibold text-foreground">
                          {entry.course_code}
                        </p>
                        {clashing ? (
                          <AlertTriangle className="size-3.5 shrink-0 text-accent-foreground" aria-label="Clashes with another entry" />
                        ) : (
                          <GripVertical className="size-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-60" />
                        )}
                      </div>
                      {height > 40 && (
                        <p className="mt-0.5 truncate text-[11px] leading-tight text-muted-foreground">
                          {prettyTime(start)} – {prettyTime(end)}
                          {entry.venue ? ` · ${entry.venue}` : ""}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
