import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

/** Swaps a row with its neighbor, then renumbers 10, 20, 30… so equal orders can't stick. */
export async function reorder<T extends { id: string }>(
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
