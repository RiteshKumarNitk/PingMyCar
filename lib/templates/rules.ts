import type { CategoryUse, OwnerContactSwitch, TemplatePriority } from "@prisma/client";
import type { ContactFlags } from "@/types";

/**
 * Rules for predefined messages that need no database: which categories a
 * vehicle shows, a message's priority, cooldowns, and how the owner's alert
 * reads. The database side is lib/templates/store.ts.
 */

/** A category as the QR page, the app and the API show it. */
export type PublicCategory = {
  id: string;
  name: string;
  description: string | null;
  icon: string;
  color: string;
  priority: TemplatePriority;
  messages: PublicMessage[];
};

export type PublicMessage = { id: string; text: string; priority: TemplatePriority };

/** Whether the owner's per-vehicle switches let this category be shown. */
export function switchAllows(ownerSwitch: OwnerContactSwitch, flags: ContactFlags): boolean {
  if (!flags.allowMessages) return false;
  switch (ownerSwitch) {
    case "PARKING":
      return flags.allowParkingAlerts;
    case "VEHICLE_ISSUES":
      return flags.allowVehicleIssues;
    case "DAMAGE":
      return flags.allowDamageReports;
    case "EMERGENCY":
      return flags.allowEmergencyAlerts;
    case "ALWAYS":
      return true;
  }
}

export function effectivePriority(
  template: { priority: TemplatePriority | null },
  category: { priority: TemplatePriority }
): TemplatePriority {
  return template.priority ?? category.priority;
}

/**
 * Nobody can send the very same predefined message twice in a row within
 * this window (a double tap, a resend after a slow network, a script).
 */
export const DUPLICATE_WINDOW_MS = 60_000;

/**
 * How long the same message to the same vehicle stays blocked after it was
 * sent: the admin's cooldown, never less than the duplicate window.
 */
export function cooldownMs(template: { cooldownMinutes: number }): number {
  return Math.max(template.cooldownMinutes * 60_000, DUPLICATE_WINDOW_MS);
}

/** The owner's alert title: urgent messages say so first. */
export function alertTitle(priority: TemplatePriority, vehicleName: string): string {
  if (priority === "EMERGENCY") return `Emergency: ${vehicleName}`;
  if (priority === "HIGH") return `Urgent: ${vehicleName}`;
  return `New message about ${vehicleName}`;
}

/** The alert text for email (an inbox the owner controls): category and message. */
export function alertBody(categoryName: string, text: string): string {
  return `${categoryName}: ${text}`;
}

/**
 * The lock-screen line (web push and FCM). The privacy policy promises the
 * lock screen shows only what kind of message it is, never the message, so
 * this names the category only (S-08).
 */
export function lockScreenBody(categoryName: string): string {
  return `${categoryName}: someone contacted you about your vehicle.`;
}

export const USE_LABELS: Record<CategoryUse, string> = {
  CONTACT: "Visitor's first message",
  OWNER_REPLY: "Owner replies",
  VISITOR_REPLY: "Visitor follow-ups",
};

export const PRIORITY_LABELS: Record<TemplatePriority, string> = {
  NORMAL: "Normal",
  HIGH: "High priority",
  EMERGENCY: "Emergency",
};

export const SWITCH_LABELS: Record<OwnerContactSwitch, string> = {
  PARKING: "Parking alerts",
  VEHICLE_ISSUES: "Vehicle issues",
  DAMAGE: "Damage reports",
  EMERGENCY: "Emergency alerts",
  ALWAYS: "Always shown",
};

/** Sort for display: sortOrder, then name / text, so equal orders stay stable. */
export function byOrder<T extends { sortOrder: number }>(key: (x: T) => string) {
  return (a: T, b: T) => a.sortOrder - b.sortOrder || key(a).localeCompare(key(b));
}

/** Seconds until a refused send may be tried again (at least 1). */
export function secondsUntil(retryAt: Date, now = new Date()): number {
  return Math.max(1, Math.ceil((retryAt.getTime() - now.getTime()) / 1000));
}

/** "a minute" / "5 minutes": for the refusal message. */
export function waitText(seconds: number): string {
  const minutes = Math.ceil(seconds / 60);
  return minutes <= 1 ? "a minute" : `${minutes} minutes`;
}
