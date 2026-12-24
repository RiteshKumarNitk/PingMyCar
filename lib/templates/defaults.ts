import type { CategoryUse, ContactReason, OwnerContactSwitch, TemplatePriority } from "@prisma/client";
import type { IconKey } from "@/lib/templates/icons";
import type { ContactFlags } from "@/types";
import { switchAllows, type PublicCategory } from "@/lib/templates/rules";

/**
 * The categories and predefined messages the app starts with. The migration
 * `20261224120000_predefined_messages` inserts exactly these rows (same ids),
 * and the demo QR page shows them without touching the database. After that,
 * admins change them in /admin/categories: this file is not read in
 * production for real vehicles.
 *
 * A unit test checks that the migration and this file agree.
 */
export type DefaultTemplate = {
  id: string;
  text: string;
  priority?: TemplatePriority;
  cooldownMinutes?: number;
};

export type DefaultCategory = {
  id: string;
  use: CategoryUse;
  name: string;
  description: string | null;
  icon: IconKey;
  color: string;
  priority: TemplatePriority;
  ownerSwitch: OwnerContactSwitch;
  reasonCode: ContactReason;
  templates: DefaultTemplate[];
};

const cat = (n: number) => `c0000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;
const tpl = (n: number) => `70000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;

export const DEFAULT_CATEGORIES: DefaultCategory[] = [
  {
    id: cat(1),
    use: "CONTACT",
    name: "Emergency",
    description: "Urgent: the vehicle has to move now",
    icon: "siren",
    color: "#DC2626",
    priority: "EMERGENCY",
    ownerSwitch: "EMERGENCY",
    reasonCode: "URGENT",
    templates: [
      { id: tpl(1), text: "Please move your car immediately.", cooldownMinutes: 2 },
      { id: tpl(2), text: "Your vehicle is blocking emergency access.", cooldownMinutes: 2 },
      { id: tpl(3), text: "Urgent vehicle movement required.", cooldownMinutes: 2 },
    ],
  },
  {
    id: cat(2),
    use: "CONTACT",
    name: "Parking",
    description: "Blocked in or parked in your space",
    icon: "parking",
    color: "#2563EB",
    priority: "NORMAL",
    ownerSwitch: "PARKING",
    reasonCode: "MOVE_VEHICLE",
    templates: [
      { id: tpl(4), text: "Your car is blocking my vehicle.", cooldownMinutes: 5 },
      { id: tpl(5), text: "Please adjust your parking.", cooldownMinutes: 5 },
      { id: tpl(6), text: "Your vehicle is parked in my parking space.", cooldownMinutes: 5 },
    ],
  },
  {
    id: cat(3),
    use: "CONTACT",
    name: "Lights and doors",
    description: "Something was left on or open",
    icon: "lightbulb",
    color: "#B45309",
    priority: "NORMAL",
    ownerSwitch: "PARKING",
    reasonCode: "LIGHTS_ON",
    templates: [
      { id: tpl(7), text: "Your vehicle's lights are on.", cooldownMinutes: 15 },
      { id: tpl(8), text: "A door or window of your vehicle is open.", cooldownMinutes: 15 },
      { id: tpl(9), text: "Your vehicle's alarm is going off.", cooldownMinutes: 10 },
    ],
  },
  {
    id: cat(4),
    use: "CONTACT",
    name: "Vehicle issue",
    description: "Something looks wrong with the vehicle",
    icon: "wrench",
    color: "#0E7490",
    priority: "NORMAL",
    ownerSwitch: "VEHICLE_ISSUES",
    reasonCode: "VEHICLE_ISSUE",
    templates: [
      { id: tpl(10), text: "Your vehicle has a flat tyre.", cooldownMinutes: 30 },
      { id: tpl(11), text: "Something is leaking from your vehicle.", cooldownMinutes: 30 },
      { id: tpl(12), text: "Your vehicle may need attention.", cooldownMinutes: 30 },
    ],
  },
  {
    id: cat(5),
    use: "CONTACT",
    name: "Damage",
    description: "The vehicle was hit or damaged",
    icon: "alert",
    color: "#C2410C",
    priority: "HIGH",
    ownerSwitch: "DAMAGE",
    reasonCode: "DAMAGE",
    templates: [
      { id: tpl(13), text: "Someone hit your vehicle while it was parked.", cooldownMinutes: 10 },
      { id: tpl(14), text: "Your vehicle appears to have been damaged.", cooldownMinutes: 10 },
    ],
  },
  {
    id: cat(6),
    use: "CONTACT",
    name: "Security",
    description: "The vehicle may not be safe",
    icon: "shield",
    color: "#7C3AED",
    priority: "HIGH",
    ownerSwitch: "EMERGENCY",
    reasonCode: "SECURITY",
    templates: [
      { id: tpl(15), text: "Someone is tampering with your vehicle.", priority: "EMERGENCY", cooldownMinutes: 5 },
      { id: tpl(16), text: "Your vehicle looks unlocked.", cooldownMinutes: 15 },
      { id: tpl(17), text: "Valuables are visible inside your vehicle.", cooldownMinutes: 15 },
    ],
  },
  {
    id: cat(7),
    use: "CONTACT",
    name: "General",
    description: "Anything else about the vehicle",
    icon: "message",
    color: "#475569",
    priority: "NORMAL",
    ownerSwitch: "ALWAYS",
    reasonCode: "OTHER",
    templates: [
      { id: tpl(18), text: "Please come to your vehicle when you can.", cooldownMinutes: 10 },
      { id: tpl(19), text: "I need you to move your vehicle soon.", cooldownMinutes: 10 },
    ],
  },
  {
    id: cat(8),
    use: "OWNER_REPLY",
    name: "Owner replies",
    description: "What the owner can answer",
    icon: "car",
    color: "#2563EB",
    priority: "NORMAL",
    ownerSwitch: "ALWAYS",
    reasonCode: "OTHER",
    templates: [
      { id: tpl(20), text: "On my way, 2 minutes." },
      { id: tpl(21), text: "Moving it now." },
      { id: tpl(22), text: "Thanks for letting me know!" },
      { id: tpl(23), text: "Sorry about that, coming now." },
      { id: tpl(24), text: "I'll check it soon." },
      { id: tpl(25), text: "I can't come right now. Please wait a little." },
    ],
  },
  {
    id: cat(9),
    use: "VISITOR_REPLY",
    name: "Visitor follow-ups",
    description: "What the visitor can send after the first message",
    icon: "message",
    color: "#475569",
    priority: "NORMAL",
    ownerSwitch: "ALWAYS",
    reasonCode: "OTHER",
    templates: [
      { id: tpl(26), text: "Thank you!" },
      { id: tpl(27), text: "Okay, I'll wait." },
      { id: tpl(28), text: "It's still a problem." },
      { id: tpl(29), text: "Please hurry, it's urgent." },
      { id: tpl(30), text: "All sorted now, thanks." },
    ],
  },
];

/**
 * The defaults in the shape the QR page and the app use, for demo screens
 * that must not read the database (lib/guest/demo.ts, the demo QR page).
 */
export function defaultCategories(use: CategoryUse, flags?: ContactFlags): PublicCategory[] {
  return DEFAULT_CATEGORIES.filter((c) => c.use === use && (!flags || switchAllows(c.ownerSwitch, flags))).map((c) => ({
    id: c.id,
    name: c.name,
    description: c.description,
    icon: c.icon,
    color: c.color,
    priority: c.priority,
    messages: c.templates.map((t) => ({ id: t.id, text: t.text, priority: t.priority ?? c.priority })),
  }));
}
