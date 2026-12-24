"use server";

import { revalidatePath } from "next/cache";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getAdminSession } from "@/lib/admin/auth";
import { roleHasPermission } from "@/lib/admin/permissions";
import { auditContext, writeAudit } from "@/lib/admin/audit";
import { z } from "@/lib/validation/zod";
import {
  categoryInput,
  direction,
  entityId,
  newCategoryInput,
  normalizeForUse,
  templateInput,
} from "@/lib/templates/validation";

/**
 * Admin changes to categories and predefined messages. Same shape as
 * lib/admin/actions.ts: session → fresh database role → TEMPLATE_MANAGE →
 * parsed arguments → change → audit row. Deletes are soft: rows stay so old
 * conversations and the send history keep their labels.
 */

export type TemplateActionResult = { ok: true; id?: string } | { ok: false; error: string };

type Admin = NonNullable<Awaited<ReturnType<typeof getAdminSession>>>;

async function guard(): Promise<{ admin: Admin } | { error: string }> {
  const admin = await getAdminSession();
  if (!admin) return { error: "Unauthorized" };
  if (!roleHasPermission(admin.role, "TEMPLATE_MANAGE")) return { error: "Forbidden" };
  return { admin };
}

function invalid(error: z.ZodError): { ok: false; error: string } {
  return { ok: false, error: error.issues[0]?.message ?? "Invalid request." };
}

async function audit(admin: Admin, action: string, resourceType: string, resourceId: string, metadata: Record<string, string | number>) {
  await writeAudit({
    action,
    category: "SYSTEM",
    actorType: "ADMIN",
    actorId: admin.user.id,
    severity: "INFO",
    result: "SUCCESS",
    resourceType,
    resourceId,
    reason: null,
    metadata: { ...metadata, actorRole: admin.role },
    context: await auditContext(),
  });
}

function refresh(categoryId?: string) {
  revalidatePath("/admin/categories");
  if (categoryId) revalidatePath(`/admin/categories/${categoryId}`);
}

const NOT_DELETED = { deletedAt: null } as const;

/* ------------------------------------------------------------- categories */

export async function createCategory(input: unknown): Promise<TemplateActionResult> {
  const g = await guard();
  if ("error" in g) return { ok: false, error: g.error };
  const parsed = newCategoryInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const data = normalizeForUse(parsed.data.use, parsed.data);

  const last = await prisma.notificationCategory.findFirst({
    where: { use: data.use, ...NOT_DELETED },
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true },
  });
  const created = await prisma.notificationCategory.create({
    data: { ...data, sortOrder: (last?.sortOrder ?? 0) + 10 },
    select: { id: true },
  });
  await audit(g.admin, "template.category.create", "NotificationCategory", created.id, { name: data.name, use: data.use });
  refresh();
  return { ok: true, id: created.id };
}

export async function updateCategory(id: unknown, input: unknown): Promise<TemplateActionResult> {
  const g = await guard();
  if ("error" in g) return { ok: false, error: g.error };
  const parsedId = entityId.safeParse(id);
  if (!parsedId.success) return invalid(parsedId.error);
  const parsed = categoryInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);

  const existing = await prisma.notificationCategory.findFirst({
    where: { id: parsedId.data, ...NOT_DELETED },
    select: { id: true, use: true },
  });
  if (!existing) return { ok: false, error: "This category no longer exists." };

  // `use` never changes after creation: a reply category can't turn into a
  // QR-page category with replies' wording.
  await prisma.notificationCategory.update({
    where: { id: existing.id },
    data: normalizeForUse(existing.use, parsed.data),
  });
  await audit(g.admin, "template.category.update", "NotificationCategory", existing.id, { name: parsed.data.name });
  refresh(existing.id);
  return { ok: true };
}

export async function setCategoryEnabled(id: unknown, enabled: unknown): Promise<TemplateActionResult> {
  const g = await guard();
  if ("error" in g) return { ok: false, error: g.error };
  const args = z.tuple([entityId, z.boolean()]).safeParse([id, enabled]);
  if (!args.success) return invalid(args.error);
  const [categoryId, on] = args.data;

  const result = await prisma.notificationCategory.updateMany({ where: { id: categoryId, ...NOT_DELETED }, data: { enabled: on } });
  if (result.count === 0) return { ok: false, error: "This category no longer exists." };
  await audit(g.admin, on ? "template.category.enable" : "template.category.disable", "NotificationCategory", categoryId, {});
  refresh(categoryId);
  return { ok: true };
}

export async function deleteCategory(id: unknown): Promise<TemplateActionResult> {
  const g = await guard();
  if ("error" in g) return { ok: false, error: g.error };
  const parsedId = entityId.safeParse(id);
  if (!parsedId.success) return invalid(parsedId.error);

  const now = new Date();
  const result = await prisma.$transaction(async (tx) => {
    const updated = await tx.notificationCategory.updateMany({
      where: { id: parsedId.data, ...NOT_DELETED },
      data: { deletedAt: now, enabled: false },
    });
    // Its messages go with it (also soft), so they can't be sent by id.
    await tx.notificationMessageTemplate.updateMany({
      where: { categoryId: parsedId.data, ...NOT_DELETED },
      data: { deletedAt: now, enabled: false },
    });
    return updated.count;
  });
  if (result === 0) return { ok: false, error: "This category no longer exists." };
  await audit(g.admin, "template.category.delete", "NotificationCategory", parsedId.data, {});
  refresh();
  return { ok: true };
}

/** Swaps a row with its neighbor, then renumbers 10, 20, 30… so equal orders can't stick. */
async function reorder<T extends { id: string }>(
  rows: T[],
  targetId: string,
  dir: "up" | "down",
  write: (tx: Prisma.TransactionClient, id: string, sortOrder: number) => Promise<unknown>
): Promise<boolean> {
  const i = rows.findIndex((r) => r.id === targetId);
  if (i === -1) return false;
  const j = dir === "up" ? i - 1 : i + 1;
  if (j < 0 || j >= rows.length) return true;
  const next = [...rows];
  [next[i], next[j]] = [next[j]!, next[i]!];
  await prisma.$transaction(async (tx) => {
    for (const [k, row] of next.entries()) await write(tx, row.id, (k + 1) * 10);
  });
  return true;
}

export async function moveCategory(id: unknown, dir: unknown): Promise<TemplateActionResult> {
  const g = await guard();
  if ("error" in g) return { ok: false, error: g.error };
  const args = z.tuple([entityId, direction]).safeParse([id, dir]);
  if (!args.success) return invalid(args.error);
  const [categoryId, d] = args.data;

  const target = await prisma.notificationCategory.findFirst({ where: { id: categoryId, ...NOT_DELETED }, select: { use: true } });
  if (!target) return { ok: false, error: "This category no longer exists." };
  const rows = await prisma.notificationCategory.findMany({
    where: { use: target.use, ...NOT_DELETED },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true },
  });
  await reorder(rows, categoryId, d, (tx, rowId, sortOrder) =>
    tx.notificationCategory.update({ where: { id: rowId }, data: { sortOrder } })
  );
  await audit(g.admin, "template.category.reorder", "NotificationCategory", categoryId, { direction: d });
  refresh();
  return { ok: true };
}

/* --------------------------------------------------------------- messages */

async function liveCategory(id: string) {
  return prisma.notificationCategory.findFirst({ where: { id, ...NOT_DELETED }, select: { id: true, use: true } });
}

export async function createTemplate(categoryId: unknown, input: unknown): Promise<TemplateActionResult> {
  const g = await guard();
  if ("error" in g) return { ok: false, error: g.error };
  const parsedId = entityId.safeParse(categoryId);
  if (!parsedId.success) return invalid(parsedId.error);
  const parsed = templateInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);

  const category = await liveCategory(parsedId.data);
  if (!category) return { ok: false, error: "This category no longer exists." };
  const last = await prisma.notificationMessageTemplate.findFirst({
    where: { categoryId: category.id, ...NOT_DELETED },
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true },
  });
  const created = await prisma.notificationMessageTemplate.create({
    data: { ...forUse(category.use, parsed.data), categoryId: category.id, sortOrder: (last?.sortOrder ?? 0) + 10 },
    select: { id: true },
  });
  await audit(g.admin, "template.message.create", "NotificationMessageTemplate", created.id, { categoryId: category.id });
  refresh(category.id);
  return { ok: true, id: created.id };
}

async function liveTemplate(id: string) {
  return prisma.notificationMessageTemplate.findFirst({
    where: { id, ...NOT_DELETED, category: NOT_DELETED },
    select: { id: true, categoryId: true, category: { select: { use: true } } },
  });
}

/** Replies carry no priority of their own (they raise no urgent alert). */
function forUse<T extends { priority: string | null }>(use: string, data: T): T {
  return use === "CONTACT" ? data : { ...data, priority: null };
}

/**
 * Editing a message changes what is sent from now on. Messages already sent
 * keep the text they were sent with (Message.body and the send history).
 */
export async function updateTemplate(id: unknown, input: unknown): Promise<TemplateActionResult> {
  const g = await guard();
  if ("error" in g) return { ok: false, error: g.error };
  const parsedId = entityId.safeParse(id);
  if (!parsedId.success) return invalid(parsedId.error);
  const parsed = templateInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);

  const t = await liveTemplate(parsedId.data);
  if (!t) return { ok: false, error: "This message no longer exists." };
  await prisma.notificationMessageTemplate.update({ where: { id: t.id }, data: forUse(t.category.use, parsed.data) });
  await audit(g.admin, "template.message.update", "NotificationMessageTemplate", t.id, { categoryId: t.categoryId });
  refresh(t.categoryId);
  return { ok: true };
}

export async function setTemplateEnabled(id: unknown, enabled: unknown): Promise<TemplateActionResult> {
  const g = await guard();
  if ("error" in g) return { ok: false, error: g.error };
  const args = z.tuple([entityId, z.boolean()]).safeParse([id, enabled]);
  if (!args.success) return invalid(args.error);
  const [templateId, on] = args.data;

  const t = await liveTemplate(templateId);
  if (!t) return { ok: false, error: "This message no longer exists." };
  await prisma.notificationMessageTemplate.update({ where: { id: t.id }, data: { enabled: on } });
  await audit(g.admin, on ? "template.message.enable" : "template.message.disable", "NotificationMessageTemplate", t.id, {
    categoryId: t.categoryId,
  });
  refresh(t.categoryId);
  return { ok: true };
}

export async function deleteTemplate(id: unknown): Promise<TemplateActionResult> {
  const g = await guard();
  if ("error" in g) return { ok: false, error: g.error };
  const parsedId = entityId.safeParse(id);
  if (!parsedId.success) return invalid(parsedId.error);

  const t = await liveTemplate(parsedId.data);
  if (!t) return { ok: false, error: "This message no longer exists." };
  await prisma.notificationMessageTemplate.update({ where: { id: t.id }, data: { deletedAt: new Date(), enabled: false } });
  await audit(g.admin, "template.message.delete", "NotificationMessageTemplate", t.id, { categoryId: t.categoryId });
  refresh(t.categoryId);
  return { ok: true };
}

export async function moveTemplate(id: unknown, dir: unknown): Promise<TemplateActionResult> {
  const g = await guard();
  if ("error" in g) return { ok: false, error: g.error };
  const args = z.tuple([entityId, direction]).safeParse([id, dir]);
  if (!args.success) return invalid(args.error);
  const [templateId, d] = args.data;

  const t = await liveTemplate(templateId);
  if (!t) return { ok: false, error: "This message no longer exists." };
  const rows = await prisma.notificationMessageTemplate.findMany({
    where: { categoryId: t.categoryId, ...NOT_DELETED },
    orderBy: [{ sortOrder: "asc" }, { text: "asc" }],
    select: { id: true },
  });
  await reorder(rows, templateId, d, (tx, rowId, sortOrder) =>
    tx.notificationMessageTemplate.update({ where: { id: rowId }, data: { sortOrder } })
  );
  await audit(g.admin, "template.message.reorder", "NotificationMessageTemplate", templateId, { direction: d });
  refresh(t.categoryId);
  return { ok: true };
}
