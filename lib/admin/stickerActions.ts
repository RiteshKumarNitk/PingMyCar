"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { getAdminSession, type AdminSession } from "@/lib/admin/auth";
import { roleHasPermission } from "@/lib/admin/permissions";
import { auditContext, writeAudit } from "@/lib/admin/audit";
import { reorder } from "@/lib/admin/reorder";
import { z } from "@/lib/validation/zod";
import { direction, entityId } from "@/lib/templates/validation";
import { artworkId } from "@/lib/stickers/layout";
import { categoryName, designInput, settingsInput, stickerStatus } from "@/lib/stickers/validation";

/**
 * Admin changes to designer stickers. Same shape as templateActions.ts:
 * session → fresh database role → STICKER_MANAGE → parsed arguments → change
 * → audit row.
 */

export type StickerActionResult = { ok: true; id?: string } | { ok: false; error: string };

const GONE = { ok: false, error: "This sticker design no longer exists." } as const;
const NO_CATEGORY = { ok: false, error: "This category no longer exists." } as const;

async function guard(): Promise<{ admin: AdminSession } | { ok: false; error: string }> {
  const admin = await getAdminSession();
  if (!admin) return { ok: false, error: "Unauthorized" };
  if (!roleHasPermission(admin.role, "STICKER_MANAGE")) return { ok: false, error: "Forbidden" };
  return { admin };
}

function invalid(error: z.ZodError): { ok: false; error: string } {
  return { ok: false, error: error.issues[0]?.message ?? "Invalid request." };
}

async function done(admin: AdminSession, action: string, resourceType: string, resourceId: string, metadata: Record<string, string | number> = {}) {
  await writeAudit({
    action,
    category: "SYSTEM",
    actorType: "ADMIN",
    actorId: admin.user.id,
    resourceType,
    resourceId,
    metadata: { ...metadata, actorRole: admin.role },
    context: await auditContext(),
  });
  revalidatePath("/admin/sticker-designs", "layout");
}

/* ---------------------------------------------------------------- designs */

/** Checks what the schema can't: the category and the artwork exist. */
async function designData(input: unknown) {
  const parsed = designInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const art = artworkId(parsed.data.layout);
  const [category, artwork] = await Promise.all([
    prisma.stickerCategory.findUnique({ where: { id: parsed.data.categoryId }, select: { id: true } }),
    art ? prisma.stickerArtwork.findUnique({ where: { id: art }, select: { id: true } }) : null,
  ]);
  if (!category) return NO_CATEGORY;
  if (art && !artwork) return { ok: false as const, error: "Upload the artwork again." };
  return { data: { ...parsed.data, artworkId: art } };
}

async function nextOrder(): Promise<number> {
  const last = await prisma.stickerDesign.aggregate({ _max: { sortOrder: true } });
  return (last._max.sortOrder ?? 0) + 10;
}

/** New designs start hidden; the admin then makes them Coming Soon or Active. */
export async function createDesign(input: unknown): Promise<StickerActionResult> {
  const g = await guard();
  if ("error" in g) return g;
  const checked = await designData(input);
  if ("error" in checked) return checked;
  const created = await prisma.stickerDesign.create({ data: { ...checked.data, sortOrder: await nextOrder() }, select: { id: true } });
  await done(g.admin, "sticker.design.create", "StickerDesign", created.id, { name: checked.data.name });
  return { ok: true, id: created.id };
}

export async function updateDesign(id: unknown, input: unknown): Promise<StickerActionResult> {
  const g = await guard();
  if ("error" in g) return g;
  const parsedId = entityId.safeParse(id);
  if (!parsedId.success) return invalid(parsedId.error);
  const checked = await designData(input);
  if ("error" in checked) return checked;
  const result = await prisma.stickerDesign.updateMany({ where: { id: parsedId.data, deletedAt: null }, data: checked.data });
  if (result.count === 0) return GONE;
  await done(g.admin, "sticker.design.update", "StickerDesign", parsedId.data, { name: checked.data.name });
  return { ok: true };
}

/** A hidden copy to recolour or reword. */
export async function duplicateDesign(id: unknown): Promise<StickerActionResult> {
  const g = await guard();
  if ("error" in g) return g;
  const parsedId = entityId.safeParse(id);
  if (!parsedId.success) return invalid(parsedId.error);
  const source = await prisma.stickerDesign.findFirst({ where: { id: parsedId.data, deletedAt: null } });
  if (!source) return GONE;
  const name = `${source.name.slice(0, 34)} copy`;
  const created = await prisma.stickerDesign.create({
    data: {
      categoryId: source.categoryId,
      name,
      description: source.description,
      pricing: source.pricing,
      pricePaise: source.pricePaise,
      layout: source.layout as object,
      artworkId: source.artworkId,
      sortOrder: await nextOrder(),
    },
    select: { id: true },
  });
  await done(g.admin, "sticker.design.create", "StickerDesign", created.id, { name });
  return { ok: true, id: created.id };
}

/** Hidden, Coming Soon or Active. Takes effect for owners right away. */
export async function setDesignStatus(id: unknown, status: unknown): Promise<StickerActionResult> {
  const g = await guard();
  if ("error" in g) return g;
  const args = z.tuple([entityId, stickerStatus]).safeParse([id, status]);
  if (!args.success) return invalid(args.error);
  const [designId, to] = args.data;
  const before = await prisma.stickerDesign.findFirst({ where: { id: designId, deletedAt: null }, select: { status: true } });
  if (!before) return GONE;
  await prisma.stickerDesign.updateMany({ where: { id: designId, deletedAt: null }, data: { status: to } });
  await done(g.admin, "sticker.design.status", "StickerDesign", designId, { fromStatus: before.status, toStatus: to });
  return { ok: true };
}

export async function moveDesign(id: unknown, dir: unknown): Promise<StickerActionResult> {
  const g = await guard();
  if ("error" in g) return g;
  const args = z.tuple([entityId, direction]).safeParse([id, dir]);
  if (!args.success) return invalid(args.error);
  const [designId, d] = args.data;
  const target = await prisma.stickerDesign.findFirst({ where: { id: designId, deletedAt: null }, select: { categoryId: true } });
  if (!target) return GONE;
  const rows = await prisma.stickerDesign.findMany({
    where: { categoryId: target.categoryId, deletedAt: null },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true },
  });
  await reorder(rows, designId, d, (tx, rowId, sortOrder) => tx.stickerDesign.update({ where: { id: rowId }, data: { sortOrder } }));
  await done(g.admin, "sticker.design.reorder", "StickerDesign", designId, { direction: d });
  return { ok: true };
}

export async function deleteDesign(id: unknown): Promise<StickerActionResult> {
  const g = await guard();
  if ("error" in g) return g;
  const parsedId = entityId.safeParse(id);
  if (!parsedId.success) return invalid(parsedId.error);
  const result = await prisma.stickerDesign.updateMany({
    where: { id: parsedId.data, deletedAt: null },
    data: { deletedAt: new Date(), status: "HIDDEN" },
  });
  if (result.count === 0) return GONE;
  await done(g.admin, "sticker.design.delete", "StickerDesign", parsedId.data);
  return { ok: true };
}

/* ------------------------------------------------------------- categories */

export async function createStickerCategory(name: unknown): Promise<StickerActionResult> {
  const g = await guard();
  if ("error" in g) return g;
  const parsed = categoryName.safeParse(name);
  if (!parsed.success) return invalid(parsed.error);
  const last = await prisma.stickerCategory.aggregate({ _max: { sortOrder: true } });
  const created = await prisma.stickerCategory.create({
    data: { name: parsed.data, sortOrder: (last._max.sortOrder ?? 0) + 10 },
    select: { id: true },
  });
  await done(g.admin, "sticker.category.create", "StickerCategory", created.id, { name: parsed.data });
  return { ok: true, id: created.id };
}

export async function renameStickerCategory(id: unknown, name: unknown): Promise<StickerActionResult> {
  const g = await guard();
  if ("error" in g) return g;
  const args = z.tuple([entityId, categoryName]).safeParse([id, name]);
  if (!args.success) return invalid(args.error);
  const result = await prisma.stickerCategory.updateMany({ where: { id: args.data[0] }, data: { name: args.data[1] } });
  if (result.count === 0) return NO_CATEGORY;
  await done(g.admin, "sticker.category.update", "StickerCategory", args.data[0], { name: args.data[1] });
  return { ok: true };
}

export async function setStickerCategoryEnabled(id: unknown, enabled: unknown): Promise<StickerActionResult> {
  const g = await guard();
  if ("error" in g) return g;
  const args = z.tuple([entityId, z.boolean()]).safeParse([id, enabled]);
  if (!args.success) return invalid(args.error);
  const [categoryId, on] = args.data;
  const result = await prisma.stickerCategory.updateMany({ where: { id: categoryId }, data: { enabled: on } });
  if (result.count === 0) return NO_CATEGORY;
  await done(g.admin, on ? "sticker.category.enable" : "sticker.category.disable", "StickerCategory", categoryId);
  return { ok: true };
}

export async function moveStickerCategory(id: unknown, dir: unknown): Promise<StickerActionResult> {
  const g = await guard();
  if ("error" in g) return g;
  const args = z.tuple([entityId, direction]).safeParse([id, dir]);
  if (!args.success) return invalid(args.error);
  const [categoryId, d] = args.data;
  const rows = await prisma.stickerCategory.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true } });
  const found = await reorder(rows, categoryId, d, (tx, rowId, sortOrder) => tx.stickerCategory.update({ where: { id: rowId }, data: { sortOrder } }));
  if (!found) return NO_CATEGORY;
  await done(g.admin, "sticker.category.reorder", "StickerCategory", categoryId, { direction: d });
  return { ok: true };
}

/* --------------------------------------------------------------- settings */

export async function updateStickerSettings(input: unknown): Promise<StickerActionResult> {
  const g = await guard();
  if ("error" in g) return g;
  const parsed = settingsInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  await prisma.stickerSettings.upsert({ where: { id: "default" }, create: { id: "default", ...parsed.data }, update: parsed.data });
  await done(g.admin, "sticker.settings.update", "StickerSettings", "default");
  return { ok: true };
}
