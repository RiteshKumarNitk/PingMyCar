import "dotenv/config";
import { randomBytes } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { prisma } from "../lib/db";
import { generatePublicToken, generateVisitorToken, hashVisitorToken } from "../lib/security/tokens";

/**
 * Local development seed.
 *
 * B-12: accounts are created directly (user + "credential" account hashed
 * with Better Auth's own hasher). The previous `auth.api.signUpEmail` call
 * always failed because public email sign-up is disabled.
 *
 * S-09: refuses to run against anything but a local database, and never
 * uses a password committed to the repo — set SEED_ADMIN_PASSWORD /
 * SEED_DEMO_PASSWORD, or a random one is generated and printed once.
 */

const DEMO_EMAIL = "demo@pingmycar.test";
const ADMIN_EMAIL = "admin@pingmycar.test";

function assertLocalDatabase() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to seed with NODE_ENV=production.");
  }
  const url = process.env.DATABASE_URL ?? "";
  let host = "";
  try {
    host = new URL(url).hostname;
  } catch {
    throw new Error("DATABASE_URL is missing or not a valid URL.");
  }
  const local = ["localhost", "127.0.0.1", "::1", "[::1]", "postgres"];
  if (!local.includes(host) && process.env.SEED_ALLOW_REMOTE !== "1") {
    throw new Error(
      `Refusing to seed non-local database host "${host}". ` +
        "Set SEED_ALLOW_REMOTE=1 only for a disposable dev/branch database."
    );
  }
}

function seedPassword(envName: string): { password: string; generated: boolean } {
  const fromEnv = process.env[envName];
  if (fromEnv && fromEnv.length >= 8) return { password: fromEnv, generated: false };
  return { password: randomBytes(12).toString("base64url"), generated: true };
}

/**
 * Creates the user and its email/password account if missing. An existing
 * user is left untouched (its password is never reset by re-seeding).
 */
async function ensureAccount(email: string, password: string, name: string) {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return { user: existing, created: false };

  const passwordHash = await hashPassword(password);
  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({ data: { email, name, emailVerified: true } });
    // Same shape Better Auth's own sign-up writes: accountId = user id.
    await tx.account.create({
      data: { userId: created.id, providerId: "credential", accountId: created.id, password: passwordHash },
    });
    return created;
  });
  return { user, created: true };
}

async function main() {
  assertLocalDatabase();

  const adminPw = seedPassword("SEED_ADMIN_PASSWORD");
  const demoPw = seedPassword("SEED_DEMO_PASSWORD");

  const admin = await ensureAccount(ADMIN_EMAIL, adminPw.password, "OwnerPing Super Admin");
  const adminUser = admin.user;
  await prisma.user.update({
    where: { id: adminUser.id },
    data: { adminRole: "SUPER_ADMIN", name: "OwnerPing Super Admin" },
  });

  const demo = await ensureAccount(DEMO_EMAIL, demoPw.password, "Demo Owner");
  const user = demo.user;

  let vehicle = await prisma.vehicle.findFirst({
    where: { ownerId: user.id },
    include: { profile: true },
  });

  if (!vehicle) {
    vehicle = await prisma.vehicle.create({
      data: {
        ownerId: user.id,
        type: "CAR",
        name: "Honda City",
        registrationNumber: "RJ14XX1234",
        publicToken: generatePublicToken(),
        profile: { create: {} },
      },
      include: { profile: true },
    });
  } else if (!vehicle.profile) {
    await prisma.vehicleProfile.create({ data: { vehicleId: vehicle.id } });
  }

  const existingConversations = await prisma.conversation.count({
    where: { vehicleId: vehicle.id },
  });

  if (existingConversations === 0) {
    const readAt = new Date(Date.now() - 24 * 60 * 60 * 1000);
    await prisma.conversation.create({
      data: {
        vehicleId: vehicle.id,
        visitorTokenHash: hashVisitorToken(generateVisitorToken()),
        reason: "DAMAGE",
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        messages: {
          create: [
            {
              senderType: "VISITOR",
              reason: "DAMAGE",
              body: "Someone may have hit your vehicle while parking. There's a small scrape on the rear bumper.",
              createdAt: readAt,
              readAt,
            },
            {
              senderType: "OWNER",
              body: "Thanks for the heads-up, I'll check it out this evening.",
              createdAt: new Date(Date.now() - 20 * 60 * 60 * 1000),
            },
          ],
        },
      },
    });

    await prisma.conversation.create({
      data: {
        vehicleId: vehicle.id,
        visitorTokenHash: hashVisitorToken(generateVisitorToken()),
        reason: "LIGHTS_ON",
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        messages: {
          create: [
            {
              senderType: "VISITOR",
              reason: "LIGHTS_ON",
              body: "Your headlights are still on!",
            },
          ],
        },
      },
    });
  }

  const base = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3100";
  console.log(`QR page: ${base}/v/${vehicle.publicToken}`);
  const describe = (email: string, acct: { created: boolean }, pw: { password: string; generated: boolean }) =>
    !acct.created
      ? `${email} (already existed — password unchanged)`
      : pw.generated
        ? `${email} / ${pw.password}   (generated; shown once)`
        : `${email} (password from env)`;
  console.log(`Owner login:    ${describe(DEMO_EMAIL, demo, demoPw)}`);
  console.log(`Superadmin:     ${describe(ADMIN_EMAIL, admin, adminPw)}  -> sign in at ${base}/login/staff`);
  console.log(`Admin console:  ${base}/admin`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
