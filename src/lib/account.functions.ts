import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const deleteMyAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error: sessionsError } = await supabaseAdmin
      .from("reading_sessions")
      .delete()
      .eq("user_id", context.userId);
    if (sessionsError) throw new Error("Account data could not be removed. Please try again.");

    const tables = [
      "push_subscriptions",
      "notifications",
      "reading_goals",
      "reminders",
      "timetable_entries",
      "courses",
    ] as const;

    for (const table of tables) {
      const { error } = await context.supabase.from(table).delete().eq("user_id", context.userId);
      if (error) throw new Error("Account data could not be removed. Please try again.");
    }

    const { error } = await supabaseAdmin.auth.admin.deleteUser(context.userId);
    if (error) throw new Error("Your account could not be deleted. Please try again.");
    return { deleted: true };
  });
