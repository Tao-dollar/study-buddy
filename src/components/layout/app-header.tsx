import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  BookOpen,
  CalendarDays,
  Download,
  LayoutDashboard,
  ListTodo,
  LogOut,
  Menu,
  MessageSquareText,
  Settings,
  Shield,
  Sprout,
  Trophy,
} from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { applyTheme } from "@/lib/theme";
import { getAdminStatus } from "@/lib/admin.functions";
import { useInstallPrompt } from "@/hooks/use-install-prompt";

export function AppHeader() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { installed, install } = useInstallPrompt();
  const adminStatus = useQuery({
    queryKey: ["admin", "status"],
    queryFn: () => getAdminStatus(),
    staleTime: 60_000,
    retry: false,
  });
  const navLinks = [
    { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { to: "/timetable", label: "Timetable", icon: CalendarDays },
    { to: "/reminders", label: "Reminders", icon: ListTodo },
    { to: "/reading", label: "Reading", icon: BookOpen },
    { to: "/feedback", label: "Feedback", icon: MessageSquareText },
    { to: "/leaderboard", label: "Leaderboard", icon: Trophy },
    { to: "/notifications", label: "Notifications", icon: Bell },
    { to: "/settings", label: "Settings", icon: Settings },
    ...(adminStatus.data?.isAdmin ? [{ to: "/admin", label: "Admin", icon: Shield }] : []),
  ] as const;

  async function handleInstall() {
    const result = await install();
    if (result === "installed") toast.success("Study Bud is ready on your home screen.");
    if (result === "unavailable")
      toast.error("One-tap installation isn't available in this browser.");
  }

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
        <nav className="hidden min-w-0 items-center gap-1 lg:flex" aria-label="Main">
          {navLinks.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              activeOptions={{ exact: true }}
              className="flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground sm:px-3"
              activeProps={{ className: "bg-secondary/60 text-secondary-foreground" }}
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          {adminStatus.error && (
            <span className="hidden shrink-0 text-xs text-destructive sm:inline" role="status">
              Admin check unavailable
            </span>
          )}
          {!installed && (
            <Button
              variant="outline"
              size="sm"
              className="gap-2"
              aria-label="Install Study Bud"
              onClick={() => {
                handleInstall().catch(() => toast.error("Study Bud couldn't start installation."));
              }}
            >
              <Download className="size-4" aria-hidden="true" />
              <span className="hidden sm:inline">Install</span>
            </Button>
          )}
          <Sheet>
            <SheetTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                className="lg:hidden"
                aria-label="Open navigation menu"
              >
                <Menu aria-hidden="true" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-[85vw] max-w-sm">
              <SheetHeader className="text-left">
                <SheetTitle>Study Bud menu</SheetTitle>
                <SheetDescription>Choose a page to open.</SheetDescription>
              </SheetHeader>
              <nav className="mt-6 flex flex-col gap-1" aria-label="Main menu">
                {navLinks.map((link) => (
                  <SheetClose asChild key={link.to}>
                    <Link
                      to={link.to}
                      activeOptions={{ exact: true }}
                      className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
                      activeProps={{ className: "bg-secondary/60 text-secondary-foreground" }}
                    >
                      <link.icon className="size-4" aria-hidden="true" />
                      {link.label}
                    </Link>
                  </SheetClose>
                ))}
              </nav>
            </SheetContent>
          </Sheet>
          <Button
            variant="outline"
            size="sm"
            className="gap-2"
            aria-label="Sign out"
            onClick={() => {
              handleSignOut().catch(() =>
                toast.error("Sign-out hit a snag — please try once more."),
              );
            }}
          >
            <LogOut className="size-4" />
            <span className="hidden sm:inline">Sign out</span>
          </Button>
        </div>
      </div>
    </header>
  );
}
