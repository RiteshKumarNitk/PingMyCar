import { test, expect } from "@playwright/test";
import { parseAnalyticsRange, rangeWindow, sumPoints } from "@/lib/admin/analytics";

test.describe("analytics period", () => {
  test("only 7, 30 or 90 days; anything else is 30", () => {
    expect(parseAnalyticsRange("7")).toBe(7);
    expect(parseAnalyticsRange("90")).toBe(90);
    expect(parseAnalyticsRange(["7", "90"])).toBe(7);
    for (const bad of [undefined, "", "0", "-7", "365", "30.5", "7days", "Infinity"]) {
      expect(parseAnalyticsRange(bad)).toBe(30);
    }
  });

  test("days are India days, today included", () => {
    // 29 Dec 2026, 20:00 UTC = 30 Dec 01:30 in India: "today" is the 30th.
    const { since, dayKeys } = rangeWindow(7, new Date("2026-12-29T20:00:00Z"));
    expect(dayKeys).toEqual(["2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30"]);
    // 24 Dec 00:00 in India is 23 Dec 18:30 UTC.
    expect(since.toISOString()).toBe("2026-12-23T18:30:00.000Z");
  });

  test("before 05:30 UTC it is still the same India day", () => {
    const { dayKeys } = rangeWindow(1, new Date("2026-12-29T05:29:00Z"));
    expect(dayKeys).toEqual(["2026-12-29"]);
    expect(rangeWindow(1, new Date("2026-12-29T18:30:00Z")).dayKeys).toEqual(["2026-12-30"]);
  });

  test("a period crossing months and years has one key per day", () => {
    const { dayKeys } = rangeWindow(90, new Date("2027-01-15T06:00:00Z"));
    expect(dayKeys).toHaveLength(90);
    expect(new Set(dayKeys).size).toBe(90);
    expect(dayKeys.at(-1)).toBe("2027-01-15");
    expect(dayKeys[0]).toBe("2026-10-18");
  });

  test("sumPoints adds the day counts", () => {
    expect(sumPoints([{ day: "a", value: 2 }, { day: "b", value: 0 }, { day: "c", value: 5 }])).toBe(7);
    expect(sumPoints([])).toBe(0);
  });
});
