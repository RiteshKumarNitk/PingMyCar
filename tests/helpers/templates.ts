import { DEFAULT_CATEGORIES } from "@/lib/templates/defaults";

/**
 * The starting categories and messages the migration inserts (same ids), for
 * tests that send messages. Tests that change templates create their own
 * category instead of editing these, so other tests keep working.
 */
const general = DEFAULT_CATEGORIES.find((c) => c.use === "CONTACT" && c.ownerSwitch === "ALWAYS")!;
const emergency = DEFAULT_CATEGORIES.find((c) => c.use === "CONTACT" && c.priority === "EMERGENCY")!;
const ownerReplies = DEFAULT_CATEGORIES.find((c) => c.use === "OWNER_REPLY")!;
const visitorReplies = DEFAULT_CATEGORIES.find((c) => c.use === "VISITOR_REPLY")!;

/** A first message every vehicle that accepts messages shows ("General"). */
export const CONTACT = { categoryId: general.id, messageId: general.templates[0]!.id, text: general.templates[0]!.text, categoryName: general.name };
/** A second first message in the same category, for cooldown tests. */
export const CONTACT_2 = { categoryId: general.id, messageId: general.templates[1]!.id, text: general.templates[1]!.text };
export const EMERGENCY = { categoryId: emergency.id, messageId: emergency.templates[0]!.id, text: emergency.templates[0]!.text, categoryName: emergency.name };
export const OWNER_REPLY = { messageId: ownerReplies.templates[1]!.id, text: ownerReplies.templates[1]!.text };
export const OWNER_REPLY_2 = { messageId: ownerReplies.templates[2]!.id, text: ownerReplies.templates[2]!.text };
export const VISITOR_REPLY = { messageId: visitorReplies.templates[0]!.id, text: visitorReplies.templates[0]!.text };
