import type { TemplatePriority } from "@prisma/client";
import { reasonLabel } from "@/types";

/**
 * What a conversation is about, for the owner's inbox, thread and the admin
 * screens. Conversations started from a category show the category; older
 * ones (before categories) show their fixed reason.
 */
export type Topic = {
  label: string;
  icon: string | null;
  color: string | null;
  priority: TemplatePriority;
};

type CategoryLike = { name: string; icon: string; color: string; priority: TemplatePriority } | null | undefined;

export function conversationTopic(c: { reason: string; category?: CategoryLike }): Topic {
  if (c.category) {
    return { label: c.category.name, icon: c.category.icon, color: c.category.color, priority: c.category.priority };
  }
  return { label: reasonLabel(c.reason), icon: null, color: null, priority: "NORMAL" };
}

/** Prisma select for the fields conversationTopic needs. */
export const TOPIC_CATEGORY_SELECT = { select: { name: true, icon: true, color: true, priority: true } } as const;
