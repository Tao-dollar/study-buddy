import { useEffect, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import {
  ArrowRight,
  BellRing,
  BookOpen,
  CalendarCheck,
  Download,
  Flame,
  Sprout,
} from "lucide-react";

import { isSupabaseConfigured, supabase } from "@/integrations/supabase/client";
import { useInstallPrompt } from "@/hooks/use-install-prompt";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Study Bud — Your calm companion for uni life" },
      {
        name: "description",
        content:
          "Study Bud keeps your timetable, deadlines and reading goals in one calm place, so you can spend less time juggling and more time learning.",
      },
      { property: "og:title", content: "Study Bud — Your calm companion for uni life" },
      {
        property: "og:description",
        content:
          "Timetable, reminders and a reading planner, wrapped in one gentle app for university students.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const features = [
  {
    icon: CalendarCheck,
    title: "Your week at a glance",
    description:
      "A friendly timetable that shows classes, labs and study blocks — and gently flags clashes before they happen.",
  },
  {
    icon: BellRing,
    title: "Deadlines without the dread",
    description:
      "Reminders that nudge, never nag. Prioritise, snooze, and enjoy the small joy of ticking things off.",
  },
  {
    icon: BookOpen,
    title: "Reading that actually happens",
    description:
      "Tell Study Bud your goals and it plans bite-sized sessions around your week. Progress rings keep it satisfying.",
  },
  {
    icon: Flame,
    title: "Gentle momentum",
    description: "Streaks and a daily tip keep you moving — a little encouragement, never guilt.",
  },
];

// Shows "Open dashboard" once the student is signed in, "Get started" otherwise.
function HeaderAuthButton() {
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;

    supabase.auth.getSession().then(({ data }) => {
      setSignedIn(Boolean(data.session));
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN") setSignedIn(true);
      if (event === "SIGNED_OUT") setSignedIn(false);
    });
    return () => subscription.unsubscribe();
  }, []);

  return (
    <Button asChild>
      <Link to={signedIn ? "/dashboard" : "/auth"} search={{ redirect: undefined }}>
        {signedIn ? "Open dashboard" : "Get started"}
      </Link>
    </Button>
  );
}

function Index() {
  const { installed, install } = useInstallPrompt();

  async function handleInstall() {
    const result = await install();
    if (result === "unavailable")
      toast.error("One-tap installation isn't available in this browser.");
    if (result === "installed") toast.success("Study Bud is ready on your home screen.");
  }

  return (
    <div className="min-h-screen bg-background font-sans text-foreground">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-6 py-5">
        <Link to="/" className="flex items-center gap-2">
          <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <Sprout className="size-5" />
          </span>
          <span className="font-display text-xl font-semibold">Study Bud</span>
        </Link>
        <nav className="flex items-center gap-2">
          <Button variant="ghost" asChild>
            <a href="#features">Features</a>
          </Button>
          <HeaderAuthButton />
        </nav>
      </header>

      <main>
        <section className="mx-auto max-w-3xl px-6 pb-20 pt-16 text-center sm:pt-24">
          <p className="mb-4 inline-block rounded-full bg-secondary px-4 py-1.5 text-sm font-medium text-secondary-foreground">
            Made for university students
          </p>
          <h1 className="font-display text-4xl font-semibold leading-tight tracking-tight sm:text-6xl">
            Uni life, gently organised.
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-lg text-muted-foreground">
            Study Bud keeps your timetable, deadlines and reading goals in one calm place — so you
            can spend less time juggling and more time learning.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Button size="lg" asChild>
              <Link to="/auth" search={{ redirect: undefined }}>
                Get started — it's free
                <ArrowRight className="size-4" />
              </Link>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <a href="#features">See how it works</a>
            </Button>
            {!installed && (
              <Button
                size="lg"
                variant="ghost"
                onClick={() => {
                  handleInstall().catch(() =>
                    toast.error("Study Bud couldn't start installation."),
                  );
                }}
              >
                <Download className="size-4" aria-hidden="true" />
                Install Study Bud
              </Button>
            )}
          </div>
        </section>

        <section id="features" className="mx-auto max-w-5xl px-6 pb-20">
          <div className="grid gap-5 sm:grid-cols-2">
            {features.map((feature) => (
              <Card key={feature.title} className="border-border/70 shadow-sm">
                <CardHeader>
                  <span className="mb-2 flex size-10 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                    <feature.icon className="size-5" />
                  </span>
                  <CardTitle className="font-display text-xl">{feature.title}</CardTitle>
                  <CardDescription className="text-base">{feature.description}</CardDescription>
                </CardHeader>
              </Card>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-3xl px-6 pb-24">
          <div className="rounded-3xl bg-primary px-8 py-10 text-center text-primary-foreground">
            <h2 className="font-display text-2xl font-semibold sm:text-3xl">
              A calmer way to keep up
            </h2>
            <p className="mx-auto mt-3 max-w-md text-primary-foreground/85">
              No clutter, no pressure. Just a study buddy that remembers the details so you don't
              have to.
            </p>
            <Button size="lg" variant="secondary" className="mt-6" asChild>
              <Link to="/auth" search={{ redirect: undefined }}>
                Start your first week
                <ArrowRight className="size-4" />
              </Link>
            </Button>
          </div>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-6 text-sm text-muted-foreground">
          <span className="flex items-center gap-2">
            <Sprout className="size-4" />
            Study Bud
          </span>
          <span>Made with care for students.</span>
        </div>
      </footer>
    </div>
  );
}
