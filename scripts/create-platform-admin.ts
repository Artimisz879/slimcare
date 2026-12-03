import "dotenv/config";
import prisma from "../src/lib/database";
import { checkPasswordPolicy, hashPassword } from "../src/lib/auth/password";

/**
 * Creates or updates a platform administrator in `platform_users`.
 *
 * Usage:
 *   npx tsx scripts/create-platform-admin.ts --email ops@example.com \
 *     --name "Ops Admin" --password "a-long-password"
 *
 * Platform users never receive a clinic membership and cannot open patient or
 * clinical records (ARCHITECTURE §3.4).
 */
function readArg(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
}

async function main() {
  const email = readArg("email")?.trim().toLowerCase();
  const fullName = readArg("name")?.trim();
  const password = readArg("password");

  if (!email || !fullName || !password) {
    console.error(
      "Usage: npx tsx scripts/create-platform-admin.ts --email <email> --name <full name> --password <password>",
    );
    process.exitCode = 1;
    return;
  }

  const policy = checkPasswordPolicy(password);
  if (!policy.ok) {
    console.error(policy.reason);
    process.exitCode = 1;
    return;
  }

  const passwordHash = await hashPassword(password);

  await prisma.platformUser.upsert({
    where: { email },
    update: {
      fullName,
      passwordHash,
      status: "ACTIVE",
      deletedAt: null,
    },
    create: {
      email,
      fullName,
      passwordHash,
      status: "ACTIVE",
    },
  });

  console.log(`Platform administrator ready: ${email}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
