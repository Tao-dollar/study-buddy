import { useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { Loader2, Sprout } from "lucide-react";
import { toast } from "sonner";

import { isSupabaseConfigured, supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const Route = createFileRoute("/auth")({
  validateSearch: (search: Record<string, unknown>) => ({
    redirect: typeof search["redirect"] === "string" ? (search["redirect"] as string) : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Sign in — Study Bud" },
      {
        name: "description",
        content: "Sign in to Study Bud with your Google account.",
      },
      { property: "og:title", content: "Sign in — Study Bud" },
      {
        property: "og:description",
        content: "Sign in to Study Bud with your Google account.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function GoogleMark() {
  return (
    <svg className="size-5" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.57 5.57 0 0 1-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09A11.99 11.99 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29A7.2 7.2 0 0 1 4.89 12c0-.8.14-1.57.38-2.29V6.62H1.29a12 12 0 0 0 0 10.76l3.98-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42A11.98 11.98 0 0 0 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75Z"
      />
    </svg>
  );
}

function AuthPage() {
  const { redirect: redirectTo } = Route.useSearch();
  const [busy, setBusy] = useState(false);
  const supabaseConfigured = isSupabaseConfigured();

  async function handleGoogleSignIn() {
    setBusy(true);
    try {
      const destination =
        redirectTo && redirectTo.startsWith("/") && !redirectTo.startsWith("//")
          ? redirectTo
          : "/dashboard";
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: new URL(destination, window.location.origin).toString(),
        },
      });
      if (error) {
        toast.error("We couldn't reach Google just now — please try again.");
        setBusy(false);
      }
    } catch {
      toast.error("We couldn't reach Google just now — please try again.");
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-6">
      <Card className="w-full max-w-sm border-border/70 shadow-sm">
        <CardHeader className="items-center text-center">
          <span className="mb-2 flex size-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
            <Sprout className="size-6" />
          </span>
          <CardTitle className="font-display text-2xl">Welcome to Study Bud</CardTitle>
          <CardDescription className="text-base">
            One tap and you're in — your week is about to feel a lot lighter.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Button
            size="lg"
            variant="outline"
            className="w-full gap-3"
            onClick={handleGoogleSignIn}
            disabled={busy || !supabaseConfigured}
          >
            {busy ? <Loader2 className="size-5 animate-spin" /> : <GoogleMark />}
            {busy
              ? "Opening Google…"
              : supabaseConfigured
                ? "Continue with Google"
                : "Sign-in setup required"}
          </Button>
          {!supabaseConfigured && (
            <p className="text-center text-sm text-muted-foreground" role="status">
              Google sign-in is unavailable until the site is connected to its Supabase project.
            </p>
          )}
          <p className="text-center text-xs text-muted-foreground">
            By continuing you agree to let Study Bud keep your timetable and reminders safe and
            private — they're yours alone.
          </p>
          <Link
            to="/"
            className="text-center text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            Back to home
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
