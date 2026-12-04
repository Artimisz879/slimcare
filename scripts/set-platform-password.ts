import "dotenv/config";
import bcrypt from "bcryptjs";
import prisma from "../src/lib/database";

/** Dev/demo helper: set a platform user's password directly (bypasses length policy). */
async function main() {
  const email = process.argv[2];
  const password = process.argv[3];
  if (!email || !password) {
    console.error("Usage: npx tsx scripts/set-platform-password.ts <email> <password>");
    process.exitCode = 1;
    return;
  }
  const passwordHash = await bcrypt.hash(password, 10);
  const r = await prisma.platformUser.update({
    where: { email: email.toLowerCase() },
    data: { passwordHash },
    select: { email: true },
  });
  console.log("password updated for", r.email);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
