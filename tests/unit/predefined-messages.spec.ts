import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test, expect } from "@playwright/test";
import { DEFAULT_CATEGORIES, defaultCategories } from "@/lib/templates/defaults";
import { COLOR_SWATCHES, ICON_KEYS, MIN_ICON_CONTRAST, contrastOnWhite } from "@/lib/templates/icons";
import { alertBody, alertTitle, lockScreenBody, cooldownMs, DUPLICATE_WINDOW_MS, effectivePriority, switchAllows, waitText } from "@/lib/templates/rules";
import { categoryInput, newCategoryInput, normalizeForUse, templateInput } from "@/lib/templates/validation";
import { replyMessageSchema, startConversationSchema } from "@/lib/validation/publicMessage";
import { roleHasPermission } from "@/lib/admin/permissions";
import type { ContactFlags } from "@/types";

const all: ContactFlags = {
  allowMessages: true,
  allowParkingAlerts: true,
  allowVehicleIssues: true,
  allowDamageReports: true,
  allowEmergencyAlerts: true,
};

test.describe("owner switches", () => {
  test("nothing shows when the vehicle doesn't accept messages", () => {
    for (const s of ["PARKING", "VEHICLE_ISSUES", "DAMAGE", "EMERGENCY", "ALWAYS"] as const) {
      expect(switchAllows(s, { ...all, allowMessages: false })).toBe(false);
    }
  });

  test("each switch hides its own categories only; ALWAYS stays", () => {
    const off: ContactFlags = { allowMessages: true, allowParkingAlerts: false, allowVehicleIssues: false, allowDamageReports: false, allowEmergencyAlerts: false };
    expect(switchAllows("ALWAYS", off)).toBe(true);
    expect(switchAllows("PARKING", off)).toBe(false);
    expect(switchAllows("PARKING", { ...off, allowParkingAlerts: true })).toBe(true);
    expect(switchAllows("VEHICLE_ISSUES", { ...off, allowVehicleIssues: true })).toBe(true);
    expect(switchAllows("DAMAGE", { ...off, allowDamageReports: true })).toBe(true);
    expect(switchAllows("EMERGENCY", { ...off, allowEmergencyAlerts: true })).toBe(true);
    expect(switchAllows("EMERGENCY", { ...off, allowDamageReports: true })).toBe(false);
  });

  test("the demo page's defaults follow the same switches", () => {
    const names = defaultCategories("CONTACT", { ...all, allowEmergencyAlerts: false }).map((c) => c.name);
    expect(names).not.toContain("Emergency");
    expect(names).not.toContain("Security");
    expect(names).toContain("General");
    expect(defaultCategories("OWNER_REPLY").map((c) => c.name)).toEqual(["Owner replies"]);
  });
});

test.describe("priority, cooldown and alert text", () => {
  test("a message's own priority wins over its category's", () => {
    expect(effectivePriority({ priority: null }, { priority: "HIGH" })).toBe("HIGH");
    expect(effectivePriority({ priority: "EMERGENCY" }, { priority: "NORMAL" })).toBe("EMERGENCY");
  });

  test("the cooldown is never shorter than the duplicate window", () => {
    expect(cooldownMs({ cooldownMinutes: 0 })).toBe(DUPLICATE_WINDOW_MS);
    expect(cooldownMs({ cooldownMinutes: 5 })).toBe(5 * 60_000);
    expect(waitText(30)).toBe("a minute");
    expect(waitText(301)).toBe("6 minutes");
  });

  test("urgent alerts say so first", () => {
    expect(alertTitle("EMERGENCY", "Honda City")).toBe("Emergency: Honda City");
    expect(alertTitle("HIGH", "Honda City")).toBe("Urgent: Honda City");
    expect(alertTitle("NORMAL", "Honda City")).toBe("New message about Honda City");
    expect(alertBody("Parking", "Please adjust your parking.")).toBe("Parking: Please adjust your parking.");
    // The privacy policy: the lock screen shows the kind of message, never the message.
    expect(lockScreenBody("Parking")).toBe("Parking: someone contacted you about your vehicle.");
    expect(lockScreenBody("Parking")).not.toContain("adjust");
  });
});

test.describe("what clients may send", () => {
  const ids = { categoryId: DEFAULT_CATEGORIES[0]!.id, messageId: DEFAULT_CATEGORIES[0]!.templates[0]!.id };

  test("a first message is two ids; typed text is dropped", () => {
    const parsed = startConversationSchema.safeParse({ publicToken: "ABC", ...ids, body: "call me", reason: "OTHER" });
    expect(parsed.success).toBe(true);
    expect(parsed.data).toEqual({ publicToken: "ABC", ...ids });
  });

  test("the old free-text format is refused", () => {
    expect(startConversationSchema.safeParse({ publicToken: "ABC", reason: "LIGHTS_ON", body: "Your lights are on" }).success).toBe(false);
    const reply = replyMessageSchema.safeParse({ body: "On my way" });
    expect(reply.success).toBe(false);
    expect(reply.error!.issues[0]!.message).toContain("update the OwnerPing app");
    expect(replyMessageSchema.safeParse({ messageId: "not-an-id" }).success).toBe(false);
  });
});

test.describe("admin input", () => {
  const ok = {
    name: "  Fuel   cap ",
    description: "",
    icon: "info",
    color: "#15803d",
    priority: "NORMAL",
    ownerSwitch: "ALWAYS",
    reasonCode: "OTHER",
    enabled: true,
  };

  test("names are tidied, colors normalized, empty descriptions stored as null", () => {
    const parsed = categoryInput.parse(ok);
    expect(parsed.name).toBe("Fuel cap");
    expect(parsed.color).toBe("#15803D");
    expect(parsed.description).toBeNull();
  });

  test("markup, unknown icons and colors too light for a white icon are refused", () => {
    expect(categoryInput.safeParse({ ...ok, name: "<b>Hi</b>" }).success).toBe(false);
    expect(categoryInput.safeParse({ ...ok, icon: "rocket" }).success).toBe(false);
    expect(categoryInput.safeParse({ ...ok, color: "#FDE68A" }).success).toBe(false);
    expect(categoryInput.safeParse({ ...ok, color: "red" }).success).toBe(false);
    expect(newCategoryInput.safeParse({ ...ok, use: "SOMETHING" }).success).toBe(false);
  });

  test("reply categories can't be urgent or hidden by owner switches", () => {
    const fixed = normalizeForUse("OWNER_REPLY", { priority: "EMERGENCY", ownerSwitch: "PARKING", reasonCode: "URGENT" });
    expect(fixed).toEqual({ priority: "NORMAL", ownerSwitch: "ALWAYS", reasonCode: "OTHER" });
    expect(normalizeForUse("CONTACT", { priority: "HIGH", ownerSwitch: "PARKING", reasonCode: "URGENT" }).priority).toBe("HIGH");
  });

  test("messages are one line of 2 to 160 characters with a sane cooldown", () => {
    const m = { text: "Please\nmove   your car.", priority: null, cooldownMinutes: "5", enabled: true };
    expect(templateInput.parse(m)).toEqual({ text: "Please move your car.", priority: null, cooldownMinutes: 5, enabled: true });
    expect(templateInput.safeParse({ ...m, text: "x" }).success).toBe(false);
    expect(templateInput.safeParse({ ...m, text: "a".repeat(161) }).success).toBe(false);
    expect(templateInput.safeParse({ ...m, text: "<script>alert(1)</script>" }).success).toBe(false);
    expect(templateInput.safeParse({ ...m, cooldownMinutes: -1 }).success).toBe(false);
    expect(templateInput.safeParse({ ...m, cooldownMinutes: 1441 }).success).toBe(false);
    expect(templateInput.safeParse({ ...m, cooldownMinutes: 1.5 }).success).toBe(false);
  });

  test("only ADMIN and SUPER_ADMIN manage categories", () => {
    const roles = ["USER", "SUPPORT", "MODERATOR", "OPERATIONS", "ANALYST", "ADMIN", "SUPER_ADMIN"] as const;
    expect(roles.filter((r) => roleHasPermission(r, "TEMPLATE_MANAGE"))).toEqual(["ADMIN", "SUPER_ADMIN"]);
  });
});

test.describe("starting data", () => {
  const sql = readFileSync(join(process.cwd(), "prisma/migrations/20261224120000_predefined_messages/migration.sql"), "utf8");
  const q = (s: string) => `'${s.replace(/'/g, "''")}'`;

  test("the migration inserts exactly the defaults (same ids and text)", () => {
    const templates = DEFAULT_CATEGORIES.flatMap((c) => c.templates);
    expect(sql.match(/INSERT INTO "NotificationCategory"/g)).toHaveLength(DEFAULT_CATEGORIES.length);
    expect(sql.match(/INSERT INTO "NotificationMessageTemplate"/g)).toHaveLength(templates.length);
    for (const c of DEFAULT_CATEGORIES) {
      expect(sql, c.name).toContain(`VALUES (${q(c.id)},'${c.use}',${q(c.name)},`);
      for (const t of c.templates) expect(sql, t.text).toContain(`VALUES (${q(t.id)},${q(c.id)},${q(t.text)},`);
    }
  });

  test("the migration only adds: no drops, no changes to existing rows", () => {
    // Statements only (foreign keys' "ON DELETE / ON UPDATE" clauses are fine).
    expect(sql).not.toMatch(/^\s*(DROP|DELETE|UPDATE|TRUNCATE)\b|ALTER COLUMN|DROP COLUMN|DROP CONSTRAINT/im);
    for (const alter of sql.match(/^ALTER TABLE .*$/gm) ?? []) expect(alter).toMatch(/ADD (COLUMN|CONSTRAINT)/);
  });

  test("every default is valid admin input, and every first-message category has messages", () => {
    for (const c of DEFAULT_CATEGORIES) {
      expect(categoryInput.safeParse({ ...c, enabled: true }).success, c.name).toBe(true);
      expect(c.templates.length, c.name).toBeGreaterThan(0);
      for (const t of c.templates) {
        expect(templateInput.safeParse({ text: t.text, priority: t.priority ?? null, cooldownMinutes: t.cooldownMinutes ?? 0, enabled: true }).success, t.text).toBe(true);
      }
    }
    // Every vehicle that accepts messages offers at least one category.
    expect(DEFAULT_CATEGORIES.some((c) => c.use === "CONTACT" && c.ownerSwitch === "ALWAYS")).toBe(true);
  });

  test("the admin's color swatches all pass the contrast check", () => {
    for (const c of COLOR_SWATCHES) expect(contrastOnWhite(c), c).toBeGreaterThanOrEqual(MIN_ICON_CONTRAST);
    expect(ICON_KEYS).toContain("message");
  });
});
