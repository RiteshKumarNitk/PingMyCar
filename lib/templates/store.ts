import type { CategoryUse, NotificationCategory, NotificationMessageTemplate, Prisma, SenderType } from "@prisma/client";
import { prisma } from "@/lib/db";
import type { ContactFlags } from "@/types";
import { cooldownMs, effectivePriority, switchAllows, type PublicCategory } from "@/lib/templates/rules";

/**
 * Database side of predefined messages. Every message a visitor or owner
 * sends is built here from the template row: text sent by a client is never
 * stored. Rules without the database are in ./rules.ts.
 */

const LIVE = { deletedAt: null, enabled: true } as const;

export type TemplateWithCategory = NotificationMessageTemplate & { category: NotificationCategory };

function toPublic(c: NotificationCategory & { templates: NotificationMessageTemplate[] }): PublicCategory {
  return {
    id: c.id,
    name: c.name,
    description: c.description,
    icon: c.icon,
    color: c.color,
    priority: c.priority,
    messages: c.templates.map((t) => ({ id: t.id, text: t.text, priority: effectivePriority(t, c) })),
  };
}

/**
 * Active categories for one use, each with its active messages, in admin
 * order. Categories without an active message are left out. For the QR page
 * pass the vehicle's contact switches: categories the owner turned off are
 * left out too.
 */
export async function listCategories(use: CategoryUse, flags?: ContactFlags): Promise<PublicCategory[]> {
  const rows = await prisma.notificationCategory.findMany({
    where: { use, ...LIVE },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: { templates: { where: LIVE, orderBy: [{ sortOrder: "asc" }, { text: "asc" }] } },
  });
  return rows
    .filter((c) => c.templates.length > 0 && (!flags || switchAllows(c.ownerSwitch, flags)))
    .map(toPublic);
}

/**
 * The template a client asked for, only if it exists, is enabled, is not
 * deleted, belongs to an enabled category for this use, and (when given)
 * belongs to that category. Anything else is null, and the send is refused.
 */
export async function resolveTemplate(input: {
  use: CategoryUse;
  messageId: string;
  categoryId?: string;
}): Promise<TemplateWithCategory | null> {
  return prisma.notificationMessageTemplate.findFirst({
    where: {
      id: input.messageId,
      ...LIVE,
      category: { use: input.use, ...LIVE, ...(input.categoryId ? { id: input.categoryId } : {}) },
    },
    include: { category: true },
  });
}

export type SendOutcome<T> = ({ ok: true } & T) | { ok: false; retryAt: Date };

async function lock(tx: Prisma.TransactionClient, scope: string, id: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${scope}), hashtext(${id}))`;
}

function historyData(template: TemplateWithCategory, senderType: SenderType) {
  return {
    categoryId: template.categoryId,
    templateId: template.id,
    senderType,
    categoryName: template.category.name,
    messageText: template.text,
    priority: effectivePriority(template, template.category),
  };
}

/**
 * Starts a conversation from a visitor's predefined message. The same
 * message to the same vehicle is refused until its cooldown has passed;
 * the check and the insert hold one lock per vehicle, so two parallel sends
 * can't both pass.
 */
export async function startConversationFromTemplate(input: {
  vehicleId: string;
  visitorTokenHash: string;
  expiresAt: Date;
  template: TemplateWithCategory;
  now?: Date;
}): Promise<SendOutcome<{ conversationId: string }>> {
  const { vehicleId, template } = input;
  const now = input.now ?? new Date();
  const wait = cooldownMs(template);
  return prisma.$transaction(async (tx) => {
    await lock(tx, "template-send", vehicleId);
    const recent = await tx.notificationHistory.findFirst({
      where: { vehicleId, templateId: template.id, senderType: "VISITOR", createdAt: { gte: new Date(now.getTime() - wait) } },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    });
    if (recent) return { ok: false, retryAt: new Date(recent.createdAt.getTime() + wait) };

    const reason = template.category.reasonCode;
    const conversation = await tx.conversation.create({
      data: {
        vehicleId,
        visitorTokenHash: input.visitorTokenHash,
        reason,
        categoryId: template.categoryId,
        expiresAt: input.expiresAt,
        messages: { create: { senderType: "VISITOR", reason, body: template.text, templateId: template.id } },
      },
      select: { id: true },
    });
    await tx.notificationHistory.create({
      data: { ...historyData(template, "VISITOR"), vehicleId, conversationId: conversation.id },
    });
    return { ok: true, conversationId: conversation.id };
  });
}

/**
 * Adds a predefined reply (owner or visitor) to a conversation. The same
 * side can't send the same message again within its cooldown (at least a
 * minute), so a double tap or a script can't repeat it.
 */
export async function addReplyFromTemplate(input: {
  conversationId: string;
  vehicleId: string;
  senderType: SenderType;
  template: TemplateWithCategory;
  now?: Date;
}): Promise<SendOutcome<object>> {
  const { conversationId, senderType, template } = input;
  const now = input.now ?? new Date();
  const wait = cooldownMs(template);
  return prisma.$transaction(async (tx) => {
    await lock(tx, "template-reply", conversationId);
    const recent = await tx.notificationHistory.findFirst({
      where: { conversationId, senderType, templateId: template.id, createdAt: { gte: new Date(now.getTime() - wait) } },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    });
    if (recent) return { ok: false, retryAt: new Date(recent.createdAt.getTime() + wait) };

    // B-06: the message and the inbox-ordering bump commit together.
    await tx.conversation.update({
      where: { id: conversationId },
      data: { updatedAt: now, messages: { create: { senderType, body: template.text, templateId: template.id } } },
    });
    await tx.notificationHistory.create({
      data: { ...historyData(template, senderType), vehicleId: input.vehicleId, conversationId },
    });
    return { ok: true };
  });
}

/** A category as the owner's "What visitors see" preview needs it. */
export type PreviewCategory = Pick<NotificationCategory, "id" | "name" | "icon" | "color" | "priority" | "ownerSwitch">;

/**
 * Every active first-message category with at least one active message,
 * with the switch that hides it, so the owner's preview can follow their
 * switches as they flip them.
 */
export async function listContactCategoriesForPreview(): Promise<PreviewCategory[]> {
  return prisma.notificationCategory.findMany({
    where: { use: "CONTACT", ...LIVE, templates: { some: LIVE } },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true, icon: true, color: true, priority: true, ownerSwitch: true },
  });
}
