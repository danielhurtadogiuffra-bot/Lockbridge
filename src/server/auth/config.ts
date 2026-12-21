import { betterAuth, type BetterAuthPlugin } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { createAuthMiddleware, isAPIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { twoFactor } from "better-auth/plugins/two-factor";
import { registrarEventoAcceso } from "./audit";
import { prisma } from "./prisma";

const ES_FASE_BUILD = process.env.NEXT_PHASE === "phase-production-build";
const ES_PRODUCCION = process.env.NODE_ENV === "production";
const NOMBRE_COOKIE_2FA = "two_factor";

export function resolverSecretoAuth(): string {
  const secreto = process.env.BETTER_AUTH_SECRET;
  if (secreto && secreto.length >= 32) {
    return secreto;
  }
  if (ES_PRODUCCION && !ES_FASE_BUILD) {
    throw new Error(
      "BETTER_AUTH_SECRET es obligatorio en producción y debe tener al menos 32 caracteres.",
    );
  }
  return secreto || "lockbridge-solo-desarrollo-y-build-no-usar-en-produccion";
}

function obtenerIp(headers: Headers | undefined): string | null {
  if (!headers) {
    return null;
  }
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const primeraIp = forwarded.split(",")[0]?.trim();
    if (primeraIp) {
      return primeraIp;
    }
  }
  return headers.get("x-real-ip")?.trim() || null;
}

interface ActorAuditoria {
  id: string;
  email: string;
}

interface ContextoPrevioAuditoria {
  actor?: ActorAuditoria | null;
  tieneSesionActiva?: boolean;
}

const contextoPrevioPorPeticion = new WeakMap<object, ContextoPrevioAuditoria>();

async function resolverActorDesdeCookie2fa(ctx: {
  getSignedCookie: (key: string, secret: string) => Promise<string | false | null>;
  context: {
    secret: string;
    createAuthCookie: (cookieName: string) => { name: string };
    internalAdapter: {
      findVerificationValue: (identifier: string) => Promise<{ value: string } | null>;
      findUserById: (id: string) => Promise<{ id: string; email: string } | null>;
    };
  };
}): Promise<ActorAuditoria | null> {
  try {
    const cookie2fa = ctx.context.createAuthCookie(NOMBRE_COOKIE_2FA);
    const identificador = await ctx.getSignedCookie(cookie2fa.name, ctx.context.secret);
    if (!identificador) {
      return null;
    }
    const verificacion = await ctx.context.internalAdapter.findVerificationValue(identificador);
    if (!verificacion) {
      return null;
    }
    const usuario = await ctx.context.internalAdapter.findUserById(verificacion.value);
    if (!usuario) {
      return null;
    }
    return { id: usuario.id, email: usuario.email };
  } catch {
    return null;
  }
}

async function resolverActorDesdeCookieSesion(ctx: {
  getSignedCookie: (key: string, secret: string) => Promise<string | false | null>;
  context: {
    secret: string;
    authCookies: { sessionToken: { name: string } };
    internalAdapter: {
      findSession: (token: string) => Promise<{ user: { id: string; email: string } } | null>;
    };
  };
}): Promise<ActorAuditoria | null> {
  try {
    const token = await ctx.getSignedCookie(
      ctx.context.authCookies.sessionToken.name,
      ctx.context.secret,
    );
    if (!token) {
      return null;
    }
    const sesion = await ctx.context.internalAdapter.findSession(token);
    if (!sesion) {
      return null;
    }
    return { id: sesion.user.id, email: sesion.user.email };
  } catch {
    return null;
  }
}

function crearPluginAuditoriaAcceso(): BetterAuthPlugin {
  return {
    id: "lockbridge-auditoria-acceso",
    hooks: {
      before: [
        {
          matcher(ctx) {
            return (
              ctx.path === "/sign-out" ||
              ctx.path === "/two-factor/verify-totp" ||
              ctx.path === "/two-factor/verify-backup-code"
            );
          },
          handler: createAuthMiddleware(async (ctx) => {
            const actorSesion = await resolverActorDesdeCookieSesion(ctx);
            if (ctx.path === "/sign-out") {
              contextoPrevioPorPeticion.set(ctx.context, {
                actor: actorSesion,
                tieneSesionActiva: Boolean(actorSesion),
              });
              return;
            }
            const actor = actorSesion ?? (await resolverActorDesdeCookie2fa(ctx));
            contextoPrevioPorPeticion.set(ctx.context, {
              actor,
              tieneSesionActiva: Boolean(actorSesion),
            });
          }),
        },
      ],
      after: [
        {
          matcher(ctx) {
            return (
              ctx.path === "/sign-in/email" ||
              ctx.path === "/sign-out" ||
              ctx.path === "/two-factor/verify-totp" ||
              ctx.path === "/two-factor/verify-backup-code"
            );
          },
          handler: createAuthMiddleware(async (ctx) => {
            const returned = ctx.context.returned;
            const ipAddress = obtenerIp(ctx.headers);
            const previo = contextoPrevioPorPeticion.get(ctx.context);

            try {
              if (ctx.path === "/sign-in/email") {
                if (isAPIError(returned)) {
                  return;
                }
                const payload = returned as { twoFactorRedirect?: boolean } | undefined;
                if (payload?.twoFactorRedirect) {
                  return;
                }
                const nuevaSesion = ctx.context.newSession;
                if (!nuevaSesion?.user) {
                  return;
                }
                const usuario = nuevaSesion.user as {
                  id: string;
                  email: string;
                  rol?: string;
                };
                await registrarEventoAcceso({
                  actorId: usuario.id,
                  actorEmail: usuario.email,
                  action: "AUTH_LOGIN_SUCCESS",
                  entityType: "auth",
                  entityId: nuevaSesion.session.id,
                  metadata: {
                    metodo: "email",
                    rol: usuario.rol ?? "INVERSIONISTA",
                  },
                  ipAddress,
                });
                return;
              }

              if (
                ctx.path === "/two-factor/verify-totp" ||
                ctx.path === "/two-factor/verify-backup-code"
              ) {
                const metodo = ctx.path === "/two-factor/verify-totp" ? "totp" : "backup_code";
                if (isAPIError(returned)) {
                  const codigoError =
                    returned.body && typeof returned.body === "object" && "code" in returned.body
                      ? String(returned.body.code)
                      : "INVALID_CODE";
                  await registrarEventoAcceso({
                    actorId: previo?.actor?.id ?? null,
                    actorEmail: previo?.actor?.email ?? null,
                    action: "AUTH_2FA_FAILED",
                    entityType: "auth",
                    entityId: previo?.actor?.id ?? null,
                    metadata: {
                      metodo,
                      codigoError,
                    },
                    ipAddress,
                  });
                  return;
                }

                const payload = returned as
                  | {
                      user?: { id: string; email: string; rol?: string };
                    }
                  | undefined;
                const usuario = payload?.user;
                if (!usuario) {
                  return;
                }

                await registrarEventoAcceso({
                  actorId: usuario.id,
                  actorEmail: usuario.email,
                  action: previo?.tieneSesionActiva ? "AUTH_2FA_ENABLED" : "AUTH_LOGIN_2FA_SUCCESS",
                  entityType: "auth",
                  entityId: usuario.id,
                  metadata: {
                    metodo,
                    rol: usuario.rol ?? "INVERSIONISTA",
                  },
                  ipAddress,
                });
                return;
              }

              if (ctx.path === "/sign-out") {
                if (isAPIError(returned)) {
                  return;
                }
                const payload = returned as { success?: boolean } | undefined;
                if (!payload?.success || !previo?.actor) {
                  return;
                }
                await registrarEventoAcceso({
                  actorId: previo.actor.id,
                  actorEmail: previo.actor.email,
                  action: "AUTH_LOGOUT",
                  entityType: "auth",
                  entityId: previo.actor.id,
                  metadata: { metodo: "sign_out" },
                  ipAddress,
                });
              }
            } catch (error) {
              console.error("[Auth audit] No se pudo registrar el evento de auditoría:", error);
            }
          }),
        },
      ],
    },
  };
}

export const auth = betterAuth({
  appName: "Lockbridge Capital",
  secret: resolverSecretoAuth(),
  baseURL: process.env.BETTER_AUTH_URL || "http://localhost:3000",
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  emailAndPassword: {
    enabled: true,
    sendResetPassword: async ({ user, url }) => {
      console.info(`[Auth dev] Enlace de recuperación para ${user.email}: ${url}`);
    },
  },
  user: {
    additionalFields: {
      rol: {
        type: "string",
        defaultValue: "INVERSIONISTA",
        input: false,
      },
    },
  },
  plugins: [
    twoFactor({
      issuer: "Lockbridge Capital",
    }),
    crearPluginAuditoriaAcceso(),
    nextCookies(),
  ],
});
