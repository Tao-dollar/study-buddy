import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const uuid = z.string().uuid();
const reportStatus = z.enum(["new", "in_progress", "resolved"]);
const reportCategory = z.enum(["bug", "feedback", "account", "other"]);

async function requireAdmin(userId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("admin_users")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    console.error("Study Bud couldn't verify admin access.", error);
    throw new Error("Admin access couldn't be verified. Check the admin board database setup.");
  }
  if (!data) throw new Response("Admin access required.", { status: 403 });
  return supabaseAdmin;
}

function throwDatabaseError(message: string, error: unknown): never {
  console.error(message, error);
  throw new Error(message);
}

async function ensureNotAdmin(
  supabaseAdmin: Awaited<ReturnType<typeof requireAdmin>>,
  targetUserId: string,
) {
  const { data, error } = await supabaseAdmin
    .from("admin_users")
    .select("user_id")
    .eq("user_id", targetUserId)
    .maybeSingle();
  if (error) throwDatabaseError("Study Bud couldn't check the target account's role.", error);
  if (data) throw new Error("Remove admin access in Supabase before changing this account.");
}

export const getAdminStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin
      .from("admin_users")
      .select("user_id")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (error) throwDatabaseError("Study Bud couldn't verify admin access.", error);
    return { isAdmin: Boolean(data) };
  });

export const getAdminOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const supabaseAdmin = await requireAdmin(context.userId);
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const [users, activeSessions, recentSessions, newReports, clockIns] = await Promise.all([
      supabaseAdmin.from("profiles").select("id", { count: "exact", head: true }),
      supabaseAdmin
        .from("reading_sessions")
        .select("id", { count: "exact", head: true })
        .not("started_at", "is", null)
        .is("completed_at", null),
      supabaseAdmin
        .from("reading_sessions")
        .select("id", { count: "exact", head: true })
        .not("started_at", "is", null)
        .gte("started_at", since),
      supabaseAdmin
        .from("user_reports")
        .select("id", { count: "exact", head: true })
        .eq("status", "new"),
      supabaseAdmin
        .from("reading_sessions")
        .select("id, user_id, goal_id, started_at, completed_at, minutes_done")
        .not("started_at", "is", null)
        .order("started_at", { ascending: false })
        .limit(20),
    ]);

    const queryError = [
      users.error,
      activeSessions.error,
      recentSessions.error,
      newReports.error,
      clockIns.error,
    ].find(Boolean);
    if (queryError) throwDatabaseError("Study Bud couldn't load admin overview data.", queryError);

    const userIds = [...new Set((clockIns.data ?? []).map((session) => session.user_id))];
    const goalIds = [
      ...new Set(
        (clockIns.data ?? [])
          .map((session) => session.goal_id)
          .filter((goalId): goalId is string => goalId !== null),
      ),
    ];
    const [profiles, goals] = await Promise.all([
      userIds.length
        ? supabaseAdmin.from("profiles").select("id, name").in("id", userIds)
        : Promise.resolve({ data: [], error: null }),
      goalIds.length
        ? supabaseAdmin.from("reading_goals").select("id, course_code").in("id", goalIds)
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (profiles.error)
      throwDatabaseError("Study Bud couldn't load reading-session users.", profiles.error);
    if (goals.error)
      throwDatabaseError("Study Bud couldn't load reading-session goals.", goals.error);

    const profileNames = new Map(
      (profiles.data ?? []).map((profile) => [profile.id, profile.name]),
    );
    const goalNames = new Map((goals.data ?? []).map((goal) => [goal.id, goal.course_code]));

    return {
      metrics: {
        users: users.count ?? 0,
        activeReadingSessions: activeSessions.count ?? 0,
        readingSessionsLastSevenDays: recentSessions.count ?? 0,
        newReports: newReports.count ?? 0,
      },
      clockIns: (clockIns.data ?? []).map((session) => ({
        ...session,
        userName: profileNames.get(session.user_id) ?? "Study Bud user",
        courseCode: session.goal_id ? (goalNames.get(session.goal_id) ?? "Reading") : "Reading",
      })),
    };
  });

export const listAdminUsers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z.object({ page: z.number().int().min(1).max(10_000).default(1) }).parse(input),
  )
  .handler(async ({ context, data }) => {
    const supabaseAdmin = await requireAdmin(context.userId);
    const perPage = 25;
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.listUsers({
      page: data.page,
      perPage,
    });
    if (authError) throwDatabaseError("Study Bud couldn't load user accounts.", authError);

    const ids = authData.users.map((user) => user.id);
    const [profiles, admins] = await Promise.all([
      ids.length
        ? supabaseAdmin
            .from("profiles")
            .select("id, name, university, course_of_study, level, created_at")
            .in("id", ids)
        : Promise.resolve({ data: [], error: null }),
      ids.length
        ? supabaseAdmin.from("admin_users").select("user_id").in("user_id", ids)
        : Promise.resolve({ data: [], error: null }),
    ]);
    const profileError = profiles.error ?? admins.error;
    if (profileError) throwDatabaseError("Study Bud couldn't load user profiles.", profileError);

    const profileById = new Map((profiles.data ?? []).map((profile) => [profile.id, profile]));
    const adminIds = new Set((admins.data ?? []).map((admin) => admin.user_id));
    return {
      users: authData.users.map((authUser) => {
        const profile = profileById.get(authUser.id);
        const bannedUntil = authUser.banned_until ? Date.parse(authUser.banned_until) : 0;
        return {
          id: authUser.id,
          email: authUser.email ?? "",
          createdAt: authUser.created_at,
          lastSignInAt: authUser.last_sign_in_at ?? null,
          isSuspended: Number.isFinite(bannedUntil) && bannedUntil > Date.now(),
          name: profile?.name ?? null,
          university: profile?.university ?? null,
          courseOfStudy: profile?.course_of_study ?? null,
          level: profile?.level ?? null,
          isAdmin: adminIds.has(authUser.id),
        };
      }),
      hasMore: authData.users.length === perPage,
    };
  });

export const updateAdminUserProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z
      .object({
        userId: uuid,
        name: z.string().trim().max(120),
        university: z.string().trim().max(160),
        courseOfStudy: z.string().trim().max(160),
        level: z.string().trim().max(80),
      })
      .parse(input),
  )
  .handler(async ({ context, data }) => {
    const supabaseAdmin = await requireAdmin(context.userId);
    const { data: updated, error } = await supabaseAdmin
      .from("profiles")
      .update({
        name: data.name || null,
        university: data.university || null,
        course_of_study: data.courseOfStudy || null,
        level: data.level || null,
      })
      .eq("id", data.userId)
      .select("id")
      .maybeSingle();
    if (error) throwDatabaseError("Study Bud couldn't save the user's profile.", error);
    if (!updated) throw new Error("That user profile couldn't be found.");
    return { updated: true };
  });

export const setAdminUserSuspended = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => z.object({ userId: uuid, suspended: z.boolean() }).parse(input))
  .handler(async ({ context, data }) => {
    const supabaseAdmin = await requireAdmin(context.userId);
    await ensureNotAdmin(supabaseAdmin, data.userId);
    const { error } = await supabaseAdmin.auth.admin.updateUserById(data.userId, {
      ban_duration: data.suspended ? "876000h" : "none",
    });
    if (error) throwDatabaseError("Study Bud couldn't update the account status.", error);
    return { updated: true };
  });

export const deleteAdminUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => z.object({ userId: uuid }).parse(input))
  .handler(async ({ context, data }) => {
    if (data.userId === context.userId) throw new Error("You can't delete your own admin account.");
    const supabaseAdmin = await requireAdmin(context.userId);
    await ensureNotAdmin(supabaseAdmin, data.userId);
    const tables = [
      "push_subscriptions",
      "notifications",
      "reading_sessions",
      "reading_goals",
      "reminders",
      "timetable_entries",
      "courses",
    ] as const;
    for (const table of tables) {
      const { error: deleteError } = await supabaseAdmin
        .from(table)
        .delete()
        .eq("user_id", data.userId);
      if (deleteError)
        throwDatabaseError("Study Bud couldn't remove all data for that account.", deleteError);
    }
    const { error } = await supabaseAdmin.auth.admin.deleteUser(data.userId);
    if (error) throwDatabaseError("Study Bud couldn't delete the account.", error);
    return { deleted: true };
  });

export const getAdminContent = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const supabaseAdmin = await requireAdmin(context.userId);
    const [tips, announcements] = await Promise.all([
      supabaseAdmin.from("daily_tips").select("*").order("day_of_week"),
      supabaseAdmin.from("announcements").select("*").order("created_at", { ascending: false }),
    ]);
    if (tips.error) throwDatabaseError("Study Bud couldn't load daily tips.", tips.error);
    if (announcements.error)
      throwDatabaseError("Study Bud couldn't load announcements.", announcements.error);
    return { tips: tips.data, announcements: announcements.data };
  });

export const saveAdminTip = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z
      .object({
        dayOfWeek: z.number().int().min(0).max(6),
        content: z.string().trim().min(1).max(500),
        isActive: z.boolean(),
      })
      .parse(input),
  )
  .handler(async ({ context, data }) => {
    const supabaseAdmin = await requireAdmin(context.userId);
    const { error } = await supabaseAdmin.from("daily_tips").upsert(
      {
        day_of_week: data.dayOfWeek,
        content: data.content,
        is_active: data.isActive,
      },
      { onConflict: "day_of_week" },
    );
    if (error) throwDatabaseError("Study Bud couldn't save the daily tip.", error);
    return { saved: true };
  });

export const saveAdminAnnouncement = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z
      .object({
        id: uuid.optional(),
        title: z.string().trim().min(1).max(120),
        body: z.string().trim().min(1).max(2000),
        isActive: z.boolean(),
        startsAt: z.string().datetime().nullable(),
        endsAt: z.string().datetime().nullable(),
      })
      .refine(
        ({ startsAt, endsAt }) => !startsAt || !endsAt || Date.parse(endsAt) > Date.parse(startsAt),
        { message: "The end time must be after the start time." },
      )
      .parse(input),
  )
  .handler(async ({ context, data }) => {
    const supabaseAdmin = await requireAdmin(context.userId);
    const payload = {
      title: data.title,
      body: data.body,
      is_active: data.isActive,
      starts_at: data.startsAt,
      ends_at: data.endsAt,
      created_by: context.userId,
    };
    const result = data.id
      ? await supabaseAdmin
          .from("announcements")
          .update(payload)
          .eq("id", data.id)
          .select("id")
          .single()
      : await supabaseAdmin.from("announcements").insert(payload).select("id").single();
    if (result.error) throwDatabaseError("Study Bud couldn't save the announcement.", result.error);
    return { saved: true };
  });

export const deleteAdminAnnouncement = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => z.object({ id: uuid }).parse(input))
  .handler(async ({ context, data }) => {
    const supabaseAdmin = await requireAdmin(context.userId);
    const { error } = await supabaseAdmin.from("announcements").delete().eq("id", data.id);
    if (error) throwDatabaseError("Study Bud couldn't delete the announcement.", error);
    return { deleted: true };
  });

export const getAdminReports = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const supabaseAdmin = await requireAdmin(context.userId);
    const { data: reports, error } = await supabaseAdmin
      .from("user_reports")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throwDatabaseError("Study Bud couldn't load user reports.", error);
    const userIds = [...new Set((reports ?? []).map((report) => report.user_id))];
    const { data: profiles, error: profileError } = userIds.length
      ? await supabaseAdmin.from("profiles").select("id, name").in("id", userIds)
      : { data: [], error: null };
    if (profileError) throwDatabaseError("Study Bud couldn't load report authors.", profileError);
    const names = new Map((profiles ?? []).map((profile) => [profile.id, profile.name]));
    return (reports ?? []).map((report) => ({
      ...report,
      userName: names.get(report.user_id) ?? "Study Bud user",
    }));
  });

export const updateAdminReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z
      .object({
        id: uuid,
        status: reportStatus,
        adminNotes: z.string().trim().max(2000),
      })
      .parse(input),
  )
  .handler(async ({ context, data }) => {
    const supabaseAdmin = await requireAdmin(context.userId);
    const { data: updated, error } = await supabaseAdmin
      .from("user_reports")
      .update({ status: data.status, admin_notes: data.adminNotes || null })
      .eq("id", data.id)
      .select("id")
      .maybeSingle();
    if (error) throwDatabaseError("Study Bud couldn't update the report.", error);
    if (!updated) throw new Error("That report couldn't be found.");
    return { updated: true };
  });

export const getAdminSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const supabaseAdmin = await requireAdmin(context.userId);
    const { data, error } = await supabaseAdmin
      .from("app_settings")
      .select("*")
      .eq("id", true)
      .single();
    if (error) throwDatabaseError("Study Bud couldn't load app settings.", error);
    return data;
  });

export const saveAdminSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z
      .object({
        maintenanceMode: z.boolean(),
        maintenanceMessage: z.string().trim().min(1).max(500),
        defaultNotifyClassMinutes: z.number().int().min(1).max(120),
        defaultNotifyDeadlineDay: z.boolean(),
        defaultNotifyDeadlineHour: z.boolean(),
        defaultNotifyReading: z.boolean(),
      })
      .parse(input),
  )
  .handler(async ({ context, data }) => {
    const supabaseAdmin = await requireAdmin(context.userId);
    const { data: updated, error } = await supabaseAdmin
      .from("app_settings")
      .update({
        maintenance_mode: data.maintenanceMode,
        maintenance_message: data.maintenanceMessage,
        default_notify_class_minutes: data.defaultNotifyClassMinutes,
        default_notify_deadline_day: data.defaultNotifyDeadlineDay,
        default_notify_deadline_hour: data.defaultNotifyDeadlineHour,
        default_notify_reading: data.defaultNotifyReading,
      })
      .eq("id", true)
      .select("id")
      .single();
    if (error) throwDatabaseError("Study Bud couldn't save app settings.", error);
    if (!updated) throw new Error("App settings couldn't be found.");
    return { saved: true };
  });

export const createUserReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z
      .object({
        category: reportCategory,
        title: z.string().trim().min(1).max(120),
        details: z.string().trim().min(1).max(3000),
      })
      .parse(input),
  )
  .handler(async ({ context, data }) => {
    const { data: report, error } = await context.supabase
      .from("user_reports")
      .insert({
        user_id: context.userId,
        category: data.category,
        title: data.title,
        details: data.details,
      })
      .select("id")
      .single();
    if (error) throwDatabaseError("Study Bud couldn't submit your report.", error);
    return report;
  });
