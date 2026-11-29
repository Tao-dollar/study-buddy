import { useRef, useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { AppHeader } from "@/components/layout/app-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { createUserReport } from "@/lib/admin.functions";

const reportsQuery = (userId: string) =>
  queryOptions({
    queryKey: ["feedback", "reports", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("user_reports")
        .select("id, category, title, details, status, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

export const Route = createFileRoute("/_authenticated/feedback")({
  head: () => ({
    meta: [
      { title: "Feedback — Study Bud" },
      { name: "description", content: "Send feedback or report an issue to Study Bud." },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(reportsQuery(context.user.id)),
  component: FeedbackPage,
});

function FeedbackPage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const reports = useQuery(reportsQuery(user.id));
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  async function submitReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const category = String(form.get("category"));
    if (
      category !== "bug" &&
      category !== "feedback" &&
      category !== "account" &&
      category !== "other"
    ) {
      toast.error("Choose a valid report category.");
      return;
    }

    setBusy(true);
    try {
      await createUserReport({
        data: {
          category,
          title: String(form.get("title") ?? ""),
          details: String(form.get("details") ?? ""),
        },
      });
      await queryClient.invalidateQueries({ queryKey: ["feedback", "reports", user.id] });
      toast.success("Thanks — your report has been sent to the Study Bud team.");
      formRef.current?.reset();
    } catch (error) {
      console.error("Study Bud couldn't submit feedback.", error);
      toast.error("Your report couldn't be submitted. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="mx-auto max-w-3xl px-6 py-10">
        <p className="text-sm text-muted-foreground">Help us make Study Bud better</p>
        <h1 className="mt-1 font-display text-3xl font-semibold">Feedback & reports</h1>
        <Card className="mt-8">
          <CardHeader>
            <CardTitle>Send a report</CardTitle>
            <CardDescription>
              Please don’t include passwords, payment information, or other sensitive details.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              ref={formRef}
              id="feedback-form"
              onSubmit={(event) => void submitReport(event)}
              className="grid gap-4"
            >
              <Label className="grid gap-1.5">
                Category
                <select
                  name="category"
                  className="h-10 rounded-md border bg-background px-3 text-sm"
                  defaultValue="bug"
                >
                  <option value="bug">Bug or technical issue</option>
                  <option value="feedback">Suggestion or feedback</option>
                  <option value="account">Account help</option>
                  <option value="other">Other</option>
                </select>
              </Label>
              <Label className="grid gap-1.5">
                Short title
                <Input name="title" maxLength={120} required />
              </Label>
              <Label className="grid gap-1.5">
                Details
                <Textarea name="details" maxLength={3000} minLength={5} required />
              </Label>
              <Button type="submit" disabled={busy}>
                {busy ? "Sending…" : "Send report"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <section className="mt-10">
          <h2 className="font-display text-xl font-semibold">Your reports</h2>
          {reports.isPending && (
            <p className="mt-3 text-sm text-muted-foreground">Loading reports…</p>
          )}
          {reports.error && (
            <p className="mt-3 text-sm text-destructive" role="alert">
              Your reports couldn’t be loaded: {reports.error.message}
            </p>
          )}
          {reports.data?.length === 0 && (
            <p className="mt-3 text-sm text-muted-foreground">
              You haven’t submitted any reports yet.
            </p>
          )}
          <ul className="mt-4 space-y-3">
            {reports.data?.map((report) => (
              <li key={report.id} className="rounded-xl border bg-card p-4">
                <div className="flex flex-wrap justify-between gap-2">
                  <p className="font-medium">{report.title}</p>
                  <span className="rounded-full bg-secondary px-2.5 py-1 text-xs capitalize">
                    {report.status.replace("_", " ")}
                  </span>
                </div>
                <p className="mt-1 text-xs capitalize text-muted-foreground">
                  {report.category} · {new Date(report.created_at).toLocaleDateString()}
                </p>
                <p className="mt-3 whitespace-pre-wrap text-sm text-muted-foreground">
                  {report.details}
                </p>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}
