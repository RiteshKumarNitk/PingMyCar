import { test, expect } from "@playwright/test";
import { REMINDER_AFTER_MS, REMINDER_WINDOW_MS, reminderDue, reminderMayApply } from "@/lib/notifications/reminderRules";
import { testNotificationMessage } from "@/lib/notifications/testMessage";
import { formatReplyRate, formatReplyTime } from "@/lib/admin/responseStats";

const now = new Date("2026-12-24T12:00:00Z");
const ago = (ms: number) => new Date(now.getTime() - ms);
const min = 60 * 1000;
const visitor = (msAgo: number, seen = false) => ({ senderType: "VISITOR" as const, createdAt: ago(msAgo), readAt: seen ? ago(0) : null });
const owner = (msAgo: number) => ({ senderType: "OWNER" as const, createdAt: ago(msAgo), readAt: null });

test.describe("visitor-waiting reminder rules", () => {
  test("waits 3 minutes after the first visitor message", () => {
    expect(REMINDER_AFTER_MS).toBe(3 * min);
    expect(reminderDue([visitor(2 * min)], now)).toBe(false);
    expect(reminderDue([visitor(3 * min)], now)).toBe(true);
    expect(reminderMayApply([visitor(2 * min)], now)).toBe(false);
  });

  test("counts from the first message, not a later follow-up", () => {
    expect(reminderDue([visitor(5 * min), visitor(30 * 1000)], now)).toBe(true);
  });

  test("never once the owner has replied", () => {
    expect(reminderMayApply([visitor(10 * min), owner(5 * min)], now)).toBe(false);
    expect(reminderDue([visitor(10 * min), owner(5 * min)], now)).toBe(false);
  });

  test("not when the owner has already opened the message", () => {
    expect(reminderMayApply([visitor(10 * min, true)], now)).toBe(true);
    expect(reminderDue([visitor(10 * min, true)], now)).toBe(false);
  });

  test("not for an old thread reopened later", () => {
    expect(REMINDER_WINDOW_MS).toBe(60 * min);
    expect(reminderDue([visitor(61 * min)], now)).toBe(false);
    // The page still asks whether a reminder went out earlier.
    expect(reminderMayApply([visitor(61 * min)], now)).toBe(true);
  });

  test("an empty thread never reminds", () => {
    expect(reminderMayApply([], now)).toBe(false);
    expect(reminderDue([], now)).toBe(false);
  });
});

test.describe("test notification result wording", () => {
  const none = { configured: true, devices: 0, delivered: 0 };

  test("names what received it", () => {
    expect(testNotificationMessage({ web: { configured: true, devices: 1, delivered: 1 }, mobile: { configured: true, devices: 2, delivered: 2 } })).toBe(
      "Sent to 1 browser and 2 phones. It should appear within a few seconds.",
    );
    expect(testNotificationMessage({ web: none, mobile: { configured: true, devices: 1, delivered: 1 } })).toBe(
      "Sent to 1 phone. It should appear within a few seconds.",
    );
  });

  test("explains why nothing was sent", () => {
    expect(testNotificationMessage({ web: { configured: false, devices: 1, delivered: 0 }, mobile: none })).toBe(
      "Browser notifications aren't set up on this server yet.",
    );
    expect(testNotificationMessage({ web: none, mobile: none })).toBe(
      "This browser isn't registered for alerts yet. Reload the page and try again.",
    );
    expect(testNotificationMessage({ web: { configured: true, devices: 1, delivered: 0 }, mobile: none })).toContain("couldn't be delivered");
  });
});

test.describe("admin response stats formatting", () => {
  test("reply time", () => {
    expect(formatReplyTime(null)).toBe("—");
    expect(formatReplyTime(0.4)).toBe("under 1 min");
    expect(formatReplyTime(4.4)).toBe("4 min");
    expect(formatReplyTime(150)).toBe("2.5 h");
  });

  test("reply rate", () => {
    expect(formatReplyRate(0, 0)).toBe("—");
    expect(formatReplyRate(3, 4)).toBe("75%");
    expect(formatReplyRate(1, 3)).toBe("33%");
  });
});
