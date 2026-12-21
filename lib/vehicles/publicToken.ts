import { prisma } from "@/lib/db";
import { generatePublicToken } from "@/lib/security/tokens";

/**
 * A publicToken no vehicle uses yet (B-05). The previous inline loops could
 * fall through with a still-colliding token; this either returns a free
 * token or throws. The unique index on Vehicle.publicToken still guards the
 * (astronomically unlikely) race between check and insert.
 */
export async function generateUniquePublicToken(maxAttempts = 10): Promise<string> {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const token = generatePublicToken();
    const taken = await prisma.vehicle.findUnique({ where: { publicToken: token }, select: { id: true } });
    if (!taken) return token;
  }
  throw new Error("Could not allocate a unique QR token");
}
