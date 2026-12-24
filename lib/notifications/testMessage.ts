/** One channel's result from POST /api/devices/test. */
export type Delivery = { configured: boolean; devices: number; delivered: number; error?: string };

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** What the owner is told on the website after "Send a test notification". */
export function testNotificationMessage({ web, mobile }: { web: Delivery; mobile: Delivery }): string {
  if (web.delivered > 0 || mobile.delivered > 0) {
    const where = [
      web.delivered > 0 ? plural(web.delivered, "browser") : null,
      mobile.delivered > 0 ? plural(mobile.delivered, "phone") : null,
    ].filter(Boolean);
    return `Sent to ${where.join(" and ")}. It should appear within a few seconds.`;
  }
  if (mobile.devices > 0 && (mobile.error === "credentials" || mobile.error === "sender-mismatch")) {
    // Only the website reaches this; the browser result follows on its own.
    return "Phone alerts aren't working on our side right now, so the test didn't reach your phone. Try again later.";
  }
  if (!web.configured) return "Browser notifications aren't set up on this server yet.";
  if (web.devices === 0) return "This browser isn't registered for alerts yet. Reload the page and try again.";
  return "The test couldn't be delivered. Turn notifications off and on again for this site, then retry.";
}
