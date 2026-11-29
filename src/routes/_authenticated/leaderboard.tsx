import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Flame, Trophy } from "lucide-react";

import { AppHeader } from "@/components/layout/app-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/leaderboard")({
  head: () => ({
    meta: [
      { title: "Streak leaderboard — Study Bud" },
      {
        name: "description",
        content: "See current and all-time reading streaks shared by Study Bud students.",
      },
    ],
  }),
  component: LeaderboardPage,
});

function LeaderboardPage() {
  const { user } = Route.useRouteContext();
  const leaderboard = useQuery({
    queryKey: ["leaderboard", "streaks", user.id],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_streak_leaderboard");
      if (error) throw error;
      return data;
    },
    staleTime: 30_000,
  });

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="mx-auto max-w-3xl px-6 py-10">
        <header className="mb-6">
          <p className="flex items-center gap-2 text-sm font-medium text-primary">
            <Trophy className="size-4" aria-hidden="true" />
            Study community
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold text-foreground">
            Streak leaderboard
          </h1>
          <p className="mt-2 max-w-2xl text-muted-foreground">
            Celebrate the reading habits students choose to share. Rankings are based on each
            student&apos;s best streak; current streaks are shown too.
          </p>
          <Button asChild className="mt-4" variant="outline" size="sm">
            <Link to="/settings">Manage sharing</Link>
          </Button>
        </header>

        <Card>
          <CardHeader>
            <CardTitle>Top reading streaks</CardTitle>
            <CardDescription>
              Only students who opted in appear here. Streak days are calculated using UTC.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {leaderboard.isPending ? (
              <p role="status" className="py-6 text-center text-sm text-muted-foreground">
                Loading the leaderboard…
              </p>
            ) : leaderboard.error ? (
              <p role="alert" className="py-6 text-center text-sm text-destructive">
                The leaderboard couldn&apos;t load: {leaderboard.error.message}
              </p>
            ) : leaderboard.data.length === 0 ? (
              <div className="py-8 text-center">
                <p className="font-medium">No shared streaks yet</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Opt in from Settings to share your name and reading streaks with the community.
                </p>
                <Button asChild className="mt-4" variant="outline">
                  <Link to="/settings">Open Settings</Link>
                </Button>
              </div>
            ) : (
              <ol aria-label="Students ranked by best reading streak" className="divide-y">
                {leaderboard.data.map((student, index) => (
                  <li
                    key={`${student.display_name}-${index}`}
                    className="flex items-center gap-4 py-4"
                  >
                    <span
                      className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-semibold text-secondary-foreground"
                      aria-label={`Rank ${index + 1}`}
                    >
                      {index + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{student.display_name}</p>
                      <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                        <Flame className="size-4 text-primary" aria-hidden="true" />
                        {student.current_streak} day
                        {student.current_streak === 1 ? "" : "s"} current
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-semibold tabular-nums">{student.best_streak}</p>
                      <p className="text-xs text-muted-foreground">
                        best day{student.best_streak === 1 ? "" : "s"}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
