"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { getAdminSession } from "@/lib/admin/auth";
import { roleHasPermission, type Permission } from "@/lib/admin/permissions";
import { auditContext, writeAudit } from "@/lib/admin/audit";
import { z } from "@/lib/validation/zod";

/**
 * Audited admin mutations. Every action: server-side session → fresh DB role
 * → permission check → mutation → audit row. Admin pages call these as
 * server actions; the permission check is never left to the page alone.
 */

export type ActionResult = { ok: true } | { ok: false; error: string };

/*
 * S-10: server actions are public POST endpoints — TypeScript types don't
 * exist at runtime. Every argument is parsed here before use, so malformed
 * calls get a clean error instead of a thrown exception.
 */
const id = z.string().min(1).max(64);
const reasonText = z.string().trim().min(4, "A reason is required.").max(1000);
const notesText = z.string().trim().min(4, "Notes are required.").max(2000);
const roleEnum = z.enum(["USER", "SUPPORT", "MODERATOR", "OPERATIONS", "ANALYST", "ADMIN", "SUPER_ADMIN"]);
const reportStatus = z.enum(["NEW", "INVESTIGATING", "RESOLVED", "DISMISSED"]);

function invalid(error: z.ZodError): { ok: false; error: string } {
  return { ok: false, error: error.issues[0]?.message ?? "Invalid request." };
}

async function guard(permission: Permission): Promise<{ admin: NonNullable<Awaited<ReturnType<typeof getAdminSession>>> } | { error: string }> {
  const admin = await getAdminSession();
  if (!admin) return { error: "Unauthorized" };
  if (!roleHasPermission(admin.role, permission)) return { error: "Forbidden" };
  return { admin };
}

const SUPER_ADMIN_ROLES = ["ADMIN", "SUPER_ADMIN"] as const;

async function audit(input: {
  adminId: string;
  action: string;
  category: Parameters<typeof writeAudit>[0]["category"];
  resourceType: string;
  resourceId: string;
  severity?: "INFO" | "WARNING" | "ERROR" | "CRITICAL";
  result?: "SUCCESS" | "FAILURE" | "DENIED";
  reason?: string | null;
  metadata?: Record<string, string | number>;
}) {
  await writeAudit({
    action: input.action,
    category: input.category,
    actorType: "ADMIN",
    actorId: input.adminId,
    severity: input.severity ?? "WARNING",
    result: input.result ?? "SUCCESS",
    resourceType: input.resourceType,
    resourceId: input.resourceId,
    reason: input.reason ?? null,
    metadata: input.metadata ?? null,
    context: await auditContext(),
  });
}

/* ------------------------------------------------------------------ users */

export async function setUserSuspended(
  userId: string,
  suspend: boolean,
  reason: string
): Promise<ActionResult> {
  const args = z.tuple([id, z.boolean(), reasonText]).safeParse([userId, suspend, reason]);
  if (!args.success) return invalid(args.error);
  const g = await guard("USER_SUSPEND");
  if ("error" in g) return { ok: false, error: g.error };

  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target) return { ok: false, error: "User not found." };

  await prisma.user.update({
    where: { id: userId },
    data: { suspendedAt: suspend ? new Date() : null },
  });

  await audit({
    adminId: g.admin.user.id,
    action: suspend ? "USER_SUSPENDED" : "USER_REACTIVATED",
    category: "ADMIN",
    resourceType: "USER",
    resourceId: userId,
    reason,
    metadata: { targetActorId: userId },
  });

  revalidatePath("/admin/users");
  revalidatePath(`/admin/users/${userId}`);
  return { ok: true };
}

export async function changeUserRole(
  userId: string,
  newRole: "USER" | "SUPPORT" | "MODERATOR" | "OPERATIONS" | "ANALYST" | "ADMIN" | "SUPER_ADMIN",
  reason: string
): Promise<ActionResult> {
  const args = z.tuple([id, roleEnum, reasonText]).safeParse([userId, newRole, reason]);
  if (!args.success) return invalid(args.error);
  const g = await guard("ADMIN_USER_MANAGE"); // SUPER_ADMIN-only by design
  if ("error" in g) return { ok: false, error: g.error };

  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target) return { ok: false, error: "User not found." };
  if (target.adminRole === newRole) return { ok: false, error: "User already has that role." };

  // Safeguard: never leave the platform with zero super admins.
  if ((SUPER_ADMIN_ROLES as readonly string[]).includes(target.adminRole)) {
    const remaining = await prisma.user.count({
      where: { adminRole: { in: [...SUPER_ADMIN_ROLES] }, id: { not: userId } },
    });
    if (remaining === 0) {
      return { ok: false, error: "Cannot demote the last admin/super-admin account." };
    }
  }

  await prisma.user.update({ where: { id: userId }, data: { adminRole: newRole } });

  await audit({
    adminId: g.admin.user.id,
    action: "ADMIN_ROLE_CHANGED",
    category: "ADMIN",
    resourceType: "USER",
    resourceId: userId,
    reason,
    metadata: { oldRole: target.adminRole, newRole, targetActorId: userId },
  });

  revalidatePath("/admin/users");
  revalidatePath(`/admin/users/${userId}`);
  revalidatePath("/admin/admin-users");
  return { ok: true };
}

/* --------------------------------------------------------------- vehicles */

export async function setQrActive(
  vehicleId: string,
  active: boolean,
  reason: string
): Promise<ActionResult> {
  const args = z.tuple([id, z.boolean(), reasonText]).safeParse([vehicleId, active, reason]);
  if (!args.success) return invalid(args.error);
  const g = await guard("QR_MANAGE");
  if ("error" in g) return { ok: false, error: g.error };

  const vehicle = await prisma.vehicle.findUnique({ where: { id: vehicleId } });
  if (!vehicle) return { ok: false, error: "Vehicle not found." };

  // S-03: deactivation places a moderation hold the owner can't lift;
  // re-activation by an admin clears it.
  await prisma.vehicle.update({
    where: { id: vehicleId },
    data: { qrActive: active, qrDisabledByAdminAt: active ? null : new Date() },
  });

  await audit({
    adminId: g.admin.user.id,
    action: active ? "QR_ACTIVATED" : "QR_DEACTIVATED",
    category: "QR",
    resourceType: "VEHICLE",
    resourceId: vehicleId,
    reason,
    metadata: { actorRole: g.admin.role },
  });

  revalidatePath("/admin/vehicles");
  revalidatePath(`/admin/users/${vehicle.ownerId}`);
  return { ok: true };
}

/* ---------------------------------------------------------------- reports */

export async function updateReportStatus(
  reportId: string,
  status: "NEW" | "INVESTIGATING" | "RESOLVED" | "DISMISSED",
  notes: string
): Promise<ActionResult> {
  const args = z.tuple([id, reportStatus, notesText]).safeParse([reportId, status, notes]);
  if (!args.success) return invalid(args.error);
  const g = await guard("REPORT_MANAGE");
  if ("error" in g) return { ok: false, error: g.error };

  const report = await prisma.report.findUnique({ where: { id: reportId } });
  if (!report) return { ok: false, error: "Report not found." };

  await prisma.report.update({
    where: { id: reportId },
    data: { status, adminNotes: notes, assignedAdminId: g.admin.user.id },
  });

  await audit({
    adminId: g.admin.user.id,
    action: "MESSAGE_MODERATED",
    category: "REPORT",
    resourceType: "REPORT",
    resourceId: reportId,
    reason: notes,
    metadata: { toStatus: status },
  });

  revalidatePath("/admin/reports");
  return { ok: true };
}

/* ------------------------------------------------- message content access */

export type RevealedMessage = { senderType: "VISITOR" | "OWNER"; body: string; createdAt: string };
export type ContentResult = { ok: true; messages: RevealedMessage[] } | { ok: false; error: string };

/**
 * Returns a conversation's message bodies to an admin holding
 * MESSAGE_READ_CONTENT. The audit event is written BEFORE any content is
 * returned, so every view is tied to a logged reason. Bodies are never put in
 * the audit row — only the count.
 */
export async function readMessageContent(conversationId: string, reason: string): Promise<ContentResult> {
  const args = z.tuple([id, reasonText]).safeParse([conversationId, reason]);
  if (!args.success) return invalid(args.error);
  const g = await guard("MESSAGE_READ_CONTENT");
  if ("error" in g) return { ok: false, error: g.error };

  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: {
      id: true,
      messages: { orderBy: { createdAt: "asc" }, select: { senderType: true, body: true, createdAt: true } },
    },
  });
  if (!conversation) return { ok: false, error: "Conversation not found." };

  await audit({
    adminId: g.admin.user.id,
    action: "ADMIN_VIEWED_MESSAGE_CONTENT",
    category: "MESSAGE",
    resourceType: "CONVERSATION",
    resourceId: conversationId,
    severity: "WARNING",
    reason,
    metadata: { count: conversation.messages.length, actorRole: g.admin.role },
  });

  return {
    ok: true,
    messages: conversation.messages.map((m) => ({
      senderType: m.senderType,
      body: m.body,
      createdAt: m.createdAt.toISOString(),
    })),
  };
}

/* --------------------------------------------------- conversation actions */

/** Block (stop all replies) or reopen a conversation. */
export async function moderateConversation(
  conversationId: string,
  toStatus: "BLOCKED" | "OPEN",
  reason: string
): Promise<ActionResult> {
  const args = z.tuple([id, z.enum(["BLOCKED", "OPEN"]), reasonText]).safeParse([conversationId, toStatus, reason]);
  if (!args.success) return invalid(args.error);
  const g = await guard("MESSAGE_MODERATE");
  if ("error" in g) return { ok: false, error: g.error };

  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: { status: true },
  });
  if (!conversation) return { ok: false, error: "Conversation not found." };
  if (conversation.status === toStatus) return { ok: false, error: `Conversation is already ${toStatus}.` };

  await prisma.conversation.update({ where: { id: conversationId }, data: { status: toStatus } });

  await audit({
    adminId: g.admin.user.id,
    action: "ADMIN_MODERATED_CONVERSATION",
    category: "MESSAGE",
    resourceType: "CONVERSATION",
    resourceId: conversationId,
    reason,
    metadata: { fromStatus: conversation.status, toStatus, actorRole: g.admin.role },
  });

  revalidatePath("/admin/messages");
  revalidatePath(`/admin/messages/${conversationId}`);
  return { ok: true };
}

/**
 * Permanently deletes a conversation (messages and reports cascade) for
 * privacy/support/moderation reasons. The audit row keeps who/why/how many —
 * never the content.
 */
export async function deleteConversation(conversationId: string, reason: string): Promise<ActionResult> {
  const args = z.tuple([id, reasonText]).safeParse([conversationId, reason]);
  if (!args.success) return invalid(args.error);
  const g = await guard("CONVERSATION_DELETE");
  if ("error" in g) return { ok: false, error: g.error };

  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: { id: true, _count: { select: { messages: true, reports: true } } },
  });
  if (!conversation) return { ok: false, error: "Conversation not found." };

  await prisma.conversation.delete({ where: { id: conversationId } });

  await audit({
    adminId: g.admin.user.id,
    action: "ADMIN_DELETED_CONVERSATION",
    category: "MESSAGE",
    resourceType: "CONVERSATION",
    resourceId: conversationId,
    severity: "WARNING",
    reason,
    metadata: { count: conversation._count.messages, actorRole: g.admin.role },
  });

  revalidatePath("/admin/messages");
  revalidatePath("/admin/reports");
  return { ok: true };
}
