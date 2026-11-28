import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { TimetableEntry } from "@/lib/timetable";

import { EntryDialog } from "./entry-dialog";

const entry: TimetableEntry = {
  id: "entry-1",
  user_id: "user-1",
  course_id: null,
  course_code: "CSC 201",
  title: null,
  kind: "class",
  venue: null,
  lecturer: null,
  day_of_week: 1,
  start_time: "09:00",
  end_time: "10:00",
  color: "#2f5d50",
  repeat: "weekly",
  one_off_date: null,
  created_at: "",
  updated_at: "",
};

describe("EntryDialog", () => {
  it("prefills the exact start and available end of a free-time suggestion", () => {
    render(
      <EntryDialog
        open
        onOpenChange={vi.fn()}
        entry={null}
        prefill={{
          dayOfWeek: 1,
          date: "2026-11-02",
          startMinute: 630,
          endMinute: 675,
        }}
        courses={[]}
        onSave={vi.fn().mockResolvedValue(true)}
        onDelete={vi.fn().mockResolvedValue(true)}
      />,
    );

    expect(screen.getByLabelText("Starts")).toHaveValue("10:30");
    expect(screen.getByLabelText("Ends")).toHaveValue("11:15");
  });

  it("stays open when saving fails", async () => {
    const onOpenChange = vi.fn();
    const onSave = vi.fn().mockResolvedValue(false);

    render(
      <EntryDialog
        open
        onOpenChange={onOpenChange}
        entry={null}
        prefill={null}
        courses={[]}
        onSave={onSave}
        onDelete={vi.fn().mockResolvedValue(true)}
      />,
    );

    fireEvent.change(screen.getByLabelText("Course code"), {
      target: { value: "CSC 201" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add to timetable" }));

    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("stays open when deleting fails", async () => {
    const onOpenChange = vi.fn();
    const onDelete = vi.fn().mockResolvedValue(false);

    render(
      <EntryDialog
        open
        onOpenChange={onOpenChange}
        entry={entry}
        prefill={null}
        courses={[]}
        onSave={vi.fn().mockResolvedValue(true)}
        onDelete={onDelete}
      />,
    );

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Tap again to remove" }));
      await Promise.resolve();
    });

    expect(onDelete).toHaveBeenCalledWith(entry.id);
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});
