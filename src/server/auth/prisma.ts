import { PrismaClient } from "@prisma/client";

const globalParaPrisma = globalThis as unknown as {
  lockbridgePrisma?: PrismaClient;
};

export const prisma =
  globalParaPrisma.lockbridgePrisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalParaPrisma.lockbridgePrisma = prisma;
}
