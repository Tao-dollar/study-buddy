import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, LogOut, MessageSquareText, Settings, Shield, Sprout } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { applyTheme } from "@/lib/theme";
import { getAdminStatus } from "@/lib/admin.functions";

export function AppHeader() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const adminStatus = useQuery({
    queryKey: ["admin", "status"],
    queryFn: () => getAdminStatus(),
    staleTime: 60_000,
    retry: false,
  });
  const navLinks = [
    { to: "/dashboard", label: "Dashboard" },
    { to: "/timetable", label: "Timetable" },
    { to: "/reminders", label: "Reminders" },
    { to: "/reading", label: "Reading" },
    { to: "/feedback", label: "Feedback", icon: MessageSquareText },
    { to: "/notifications", label: "Notifications", icon: Bell },
    { to: "/settings", label: "Settings", icon: Settings },
    ...(adminStatus.data?.isAdmin ? [{ to: "/admin", label: "Admin", icon: Shield }] : []),
  ] as const;

  async function handleSignOut() {
    let pushCleanupFailed = false;
    try {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      if (
        session &&
        typeof navigator !== "undefined" &&
        "serviceWorker" in navigator &&
        "PushManager" in window
      ) {
        const registration = await navigator.serviceWorker.getRegistration();
        const pushSubscription = await registration?.pushManager.getSubscription();
        if (pushSubscription) {
          try {
            const { error } = await supabase
              .from("push_subscriptions")
              .delete()
              .eq("user_id", session.user.id)
              .eq("endpoint", pushSubscription.endpoint);
            if (error) throw error;
          } catch (error) {
            pushCleanupFailed = true;
            console.error("Study Bud couldn't remove the saved push subscription.", error);
          }

          try {
            const unsubscribed = await pushSubscription.unsubscribe();
            if (!unsubscribed) throw new Error("The browser didn't remove its push subscription.");
          } catch (error) {
            pushCleanupFailed = true;
            console.error(
              "Study Bud couldn't unsubscribe this browser from push notifications.",
              error,
            );
          }
        }
      }
    } catch (error) {
      pushCleanupFailed = true;
      console.error("Study Bud couldn't check push subscription before sign-out.", error);
    }

    await queryClient.cancelQueries();
    queryClient.clear();
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    applyTheme("light");
    navigate({ to: "/auth", search: { redirect: undefined }, replace: true });
    if (pushCleanupFailed) {
      toast.warning("Signed out, but background notification cleanup failed.");
    }
  }

  return (
    <header className="sticky top-0 z-20 border-b bg-background/90 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link to="/dashboard" className="flex items-center gap-2">
          <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Sprout className="size-4" />
          </span>
          <span className="font-display text-lg font-semibold text-foreground">Study Bud</span>
        </Link>
        <nav className="flex min-w-0 items-center gap-1 overflow-x-auto" aria-label="Main">
          {navLinks.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              activeOptions={{ exact: true }}
              className="flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground sm:px-3"
              activeProps={{ className: "bg-secondary/60 text-secondary-foreground" }}
            >
              {"icon" in link ? <link.icon className="size-4 sm:hidden" /> : null}
              <span className={"icon" in link ? "hidden sm:inline" : undefined}>{link.label}</span>
            </Link>
          ))}
        </nav>
        {adminStatus.error && (
          <span className="shrink-0 text-xs text-destructive" role="status">
            Admin check unavailable
          </span>
        )}
        <Button
          variant="outline"
          size="sm"
          className="gap-2"
          onClick={() => {
            handleSignOut().catch(() => toast.error("Sign-out hit a snag — please try once more."));
          }}
        >
          <LogOut className="size-4" />
          <span className="hidden sm:inline">Sign out</span>
        </Button>
      </div>
    </header>
  );
}
