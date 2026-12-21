// Emergency password reset for the Super Admin account, run on the server:
//   npm run admin:reset-password
// Prompts for the new password (input hidden) and signs the admin out of all sessions.
import "dotenv/config";
import readline from "node:readline";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { buildDbConfig } from "../src/lib/db-config.mjs";

function createAdapter() {
  const { pool, schema } = buildDbConfig();
  return new PrismaPg(pool, schema ? { schema } : undefined);
}

function askHidden(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (s) => {
      if (s.includes(question)) rl.output.write(s);
    };
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write("\n");
      resolve(answer);
    });
  });
}

const prisma = new PrismaClient({ adapter: createAdapter() });

try {
  const admin = await prisma.user.findFirst({ where: { systemRole: "SUPER_ADMIN" }, orderBy: { id: "asc" } });
  if (!admin) {
    console.error("No Super Admin account exists yet. Open /setup in the browser to create one.");
    process.exit(1);
  }
  console.log(`Resetting password for ${admin.name} <${admin.email}>`);
  const password = await askHidden("New password: ");
  const confirm = await askHidden("Confirm password: ");
  if (password !== confirm) throw new Error("Passwords do not match");
  if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    throw new Error("Password must be at least 8 characters and contain letters and numbers");
  }
  await prisma.user.update({
    where: { id: admin.id },
    data: { passwordHash: await bcrypt.hash(password, 12), sessionVersion: { increment: 1 }, isActive: true },
  });
  await prisma.auditLog.create({
    data: { userId: admin.id, action: "PASSWORD_RESET", entityType: "User", entityId: admin.id, description: "Super Admin password reset from the command line" },
  });
  console.log("✔ Password updated.");
} catch (e) {
  console.error("✖", e.message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
