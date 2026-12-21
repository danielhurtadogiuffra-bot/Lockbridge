import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";

export type AccionAuditoriaAcceso =
  | "AUTH_LOGIN_SUCCESS"
  | "AUTH_LOGIN_2FA_SUCCESS"
  | "AUTH_LOGIN_MICROSOFT_SUCCESS"
  | "AUTH_MICROSOFT_REJECTED"
  | "INVITACION_ACEPTADA"
  | "AUTH_2FA_ENABLED"
  | "AUTH_2FA_FAILED"
  | "AUTH_LOGOUT";

export interface EventoAccesoInput {
  actorId?: string | null;
  actorEmail?: string | null;
  action: AccionAuditoriaAcceso;
  entityType?: string;
  entityId?: string | null;
  metadata?: Prisma.InputJsonValue;
  ipAddress?: string | null;
}

export async function registrarEventoAcceso(input: EventoAccesoInput): Promise<void> {
  await prisma.auditLog.create({
    data: {
      actorId: input.actorId ?? null,
      actorEmail: input.actorEmail ?? null,
      action: input.action,
      entityType: input.entityType ?? "auth",
      entityId: input.entityId ?? null,
      metadata: input.metadata,
      ipAddress: input.ipAddress ?? null,
    },
  });
}
