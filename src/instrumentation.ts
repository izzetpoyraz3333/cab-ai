/**
 * Runs once when a server instance starts. Opens the database (embedded mode creates and
 * migrates it) so the first visitor doesn't pay for it. A failure is logged, not fatal:
 * requests retry the connection and show an error page until the database is reachable.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build") return;
  const { warmUp } = await import("@/lib/db");
  try {
    await warmUp();
  } catch (error) {
    console.error("[db] startup connection failed:", error instanceof Error ? error.message : error);
  }
}
