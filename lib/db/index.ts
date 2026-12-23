import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

/**
 * True for Prisma's "record to update/delete not found" (P2025). Conditional
 * writes use it to turn a lost race (double tap, a parallel delete, an admin
 * hold set mid-request) into a 404/409 instead of a 500.
 */
export function isRecordNotFound(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { code?: unknown }).code === "P2025";
}
