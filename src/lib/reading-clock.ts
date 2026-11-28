export function readingErrorMessage(error: unknown): string {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "object" &&
          error !== null &&
          "message" in error &&
          typeof error.message === "string"
        ? error.message
        : "An unexpected error occurred.";
  const code =
    typeof error === "object" && error !== null && "code" in error ? error.code : undefined;

  if (
    (code === "42703" || /column .*started_at .*does not exist/i.test(message)) &&
    message.includes("started_at")
  ) {
    return "Apply drizzle/migrations/0001_reading_session_timer.sql in your Supabase SQL Editor to enable the reading timer.";
  }
  return message;
}
