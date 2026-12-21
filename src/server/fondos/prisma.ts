import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  lockbridgePrisma?: PrismaClient;
};

export const prisma =
  globalForPrisma.lockbridgePrisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.lockbridgePrisma = prisma;
}
