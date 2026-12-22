/** How often expired-data cleanup may run per server instance. */
export const CLEANUP_EVERY_MS = 6 * 60 * 60 * 1000;

/** Pure throttle: whether a run is due, given the last run and now (ms). */
export function cleanupDue(lastRun: number, now: number, everyMs = CLEANUP_EVERY_MS): boolean {
  return now - lastRun >= everyMs;
}
