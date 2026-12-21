import { betterAuth, type BetterAuthPlugin } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware, isAPIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { twoFactor } from "better-auth/plugins/two-factor";
import { esRolInterno } from "../../lib/acceso/roles";
import { registrarEventoAcceso } from "./audit";
import {
  MENSAJES_ERROR_MICROSOFT,
  type PerfilMicrosoftBasico,
  debeRechazarClavePorCuentaMicrosoft,
  diagnosticoConfigMicrosoft,
  esCorreoVerificadoMicrosoft,
  evaluarAccesoMicrosoft,
  extraerCorreoMicrosoft,
  leerConfigMicrosoft,
  normalizarCorreo,
} from "./microsoft";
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
              ctx.path === "/sign-in/email" ||
              ctx.path === "/sign-out" ||
              ctx.path === "/two-factor/verify-totp" ||
              ctx.path === "/two-factor/verify-backup-code"
            );
          },
          handler: createAuthMiddleware(async (ctx) => {
            if (ctx.path === "/sign-in/email") {
              const body = ctx.body as { email?: unknown } | undefined;
              const correo = normalizarCorreo(typeof body?.email === "string" ? body.email : "");
              if (!correo) {
                return;
              }

              const usuario = await prisma.user.findFirst({
                where: { email: { equals: correo, mode: "insensitive" } },
                select: {
                  id: true,
                  email: true,
                  rol: true,
                  accounts: {
                    where: { providerId: "microsoft" },
                    select: { id: true },
                    take: 1,
                  },
                },
              });

              if (
                usuario &&
                debeRechazarClavePorCuentaMicrosoft({
                  rol: usuario.rol,
                  tieneCuentaMicrosoft: usuario.accounts.length > 0,
                })
              ) {
                await registrarEventoAcceso({
                  actorId: usuario.id,
                  actorEmail: usuario.email,
                  action: "AUTH_MICROSOFT_REJECTED",
                  entityType: "auth",
                  entityId: usuario.id,
                  metadata: {
                    metodo: "email",
                    motivo: "USAR_MICROSOFT_365",
                  },
                  ipAddress: obtenerIp(ctx.headers),
                }).catch((error) => {
                  console.error("[Auth audit] No se pudo registrar rechazo de clave:", error);
                });

                throw new APIError("FORBIDDEN", {
                  code: "USAR_MICROSOFT_365",
                  message: MENSAJES_ERROR_MICROSOFT.USAR_MICROSOFT_365,
                });
              }
              return;
            }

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

const configMicrosoft = leerConfigMicrosoft(process.env);
const diagnosticoMicrosoft = diagnosticoConfigMicrosoft(process.env);
if (diagnosticoMicrosoft && !ES_FASE_BUILD) {
  console.warn(`[Auth Microsoft] ${diagnosticoMicrosoft}`);
}

function esCallbackMicrosoft(
  context: { path?: string; params?: Record<string, unknown> } | null | undefined,
): boolean {
  if (!context?.path) {
    return false;
  }
  return (
    (context.path === "/callback/:id" && context.params?.id === "microsoft") ||
    context.path === "/callback/microsoft"
  );
}

async function buscarInvitacionVigentePorCorreo(correo: string, ahora: Date) {
  return prisma.invitacionUsuario.findFirst({
    where: {
      email: { equals: correo, mode: "insensitive" },
      usadaEn: null,
      revocadaEn: null,
      expiraEn: { gt: ahora },
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      rol: true,
      nombre: true,
      fondosIds: true,
    },
  });
}

export const auth = betterAuth({
  appName: "Lockbridge Capital",
  secret: resolverSecretoAuth(),
  baseURL: process.env.BETTER_AUTH_URL || "http://localhost:3000",
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  onAPIError: {
    errorURL: "/ingresar",
  },
  emailAndPassword: {
    enabled: true,
    sendResetPassword: async ({ user, url }) => {
      console.info(`[Auth dev] Enlace de recuperación para ${user.email}: ${url}`);
    },
  },
  ...(configMicrosoft
    ? {
        socialProviders: {
          microsoft: {
            clientId: configMicrosoft.clientId,
            clientSecret: configMicrosoft.clientSecret,
            tenantId: configMicrosoft.tenantId,
            disableProfilePhoto: true,
            prompt: "select_account",
            mapProfileToUser(profile) {
              const correo = extraerCorreoMicrosoft(profile);
              return {
                email: correo,
                name: profile.name?.trim() || correo,
                emailVerified: esCorreoVerificadoMicrosoft(profile, correo, configMicrosoft),
              };
            },
          },
        },
        account: {
          accountLinking: {
            enabled: true,
            trustedProviders: ["microsoft"],
          },
        },
      }
    : {}),
  user: {
    additionalFields: {
      rol: {
        type: "string",
        defaultValue: "INVERSIONISTA",
        input: false,
      },
    },
    async validateUserInfo(data, ctx) {
      if (data.source.method !== "oauth" || data.source.oauth?.providerId !== "microsoft") {
        return;
      }

      const ipAddress = obtenerIp(ctx.headers);
      const profile = data.source.oauth.profile as PerfilMicrosoftBasico | undefined;
      const correo = normalizarCorreo(
        typeof data.user.email === "string"
          ? data.user.email
          : extraerCorreoMicrosoft(profile ?? {}),
      );

      if (!configMicrosoft) {
        await registrarEventoAcceso({
          actorEmail: correo || null,
          action: "AUTH_MICROSOFT_REJECTED",
          entityType: "auth",
          metadata: { metodo: "microsoft", motivo: "PROVIDER_NOT_FOUND" },
          ipAddress,
        }).catch((error) => {
          console.error("[Auth audit] No se pudo registrar rechazo Microsoft:", error);
        });
        return {
          error: "provider_not_found",
          errorDescription: MENSAJES_ERROR_MICROSOFT.provider_not_found,
        };
      }

      const ahora = new Date();
      const usuarioExistente = correo
        ? await prisma.user.findFirst({
            where: { email: { equals: correo, mode: "insensitive" } },
            select: { id: true, rol: true },
          })
        : null;

      const invitacionVigente =
        !usuarioExistente && correo ? await buscarInvitacionVigentePorCorreo(correo, ahora) : null;

      const decision = evaluarAccesoMicrosoft({
        correo,
        tid: typeof profile?.tid === "string" ? profile.tid : null,
        acct:
          typeof profile?.acct === "number" || typeof profile?.acct === "string"
            ? profile.acct
            : null,
        config: configMicrosoft,
        usuarioExistente,
        invitacionVigente,
      });

      if (!decision.permitido) {
        await registrarEventoAcceso({
          actorId: usuarioExistente?.id ?? null,
          actorEmail: correo || null,
          action: "AUTH_MICROSOFT_REJECTED",
          entityType: "auth",
          entityId: usuarioExistente?.id ?? null,
          metadata: {
            metodo: "microsoft",
            motivo: decision.codigo,
          },
          ipAddress,
        }).catch((error) => {
          console.error("[Auth audit] No se pudo registrar rechazo Microsoft:", error);
        });
        return {
          error: decision.codigo,
          errorDescription: decision.mensaje,
        };
      }
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user, context) => {
          if (!esCallbackMicrosoft(context)) {
            return;
          }

          const correo = normalizarCorreo(user.email);
          const ahora = new Date();
          const invitacion = await buscarInvitacionVigentePorCorreo(correo, ahora);
          if (!invitacion || !esRolInterno(invitacion.rol)) {
            throw new APIError("FORBIDDEN", {
              code: "NO_INVITADO",
              message: MENSAJES_ERROR_MICROSOFT.NO_INVITADO,
            });
          }

          return {
            data: {
              ...user,
              email: correo,
              name: invitacion.nombre.trim() || user.name,
              rol: invitacion.rol,
            },
          };
        },
        after: async (user, context) => {
          if (!esCallbackMicrosoft(context)) {
            return;
          }

          const correo = normalizarCorreo(user.email);
          const ahora = new Date();
          const ipAddress = obtenerIp(context?.headers);

          try {
            await prisma.$transaction(async (tx) => {
              const invitacion = await tx.invitacionUsuario.findFirst({
                where: {
                  email: { equals: correo, mode: "insensitive" },
                  usadaEn: null,
                  revocadaEn: null,
                  expiraEn: { gt: ahora },
                },
                orderBy: { createdAt: "desc" },
                select: {
                  id: true,
                  rol: true,
                  fondosIds: true,
                },
              });

              if (!invitacion || !esRolInterno(invitacion.rol)) {
                return;
              }

              const actualizada = await tx.invitacionUsuario.updateMany({
                where: {
                  id: invitacion.id,
                  usadaEn: null,
                  revocadaEn: null,
                },
                data: {
                  usadaEn: ahora,
                  usuarioCreadoId: user.id,
                },
              });

              if (actualizada.count !== 1) {
                return;
              }

              if (invitacion.fondosIds.length > 0) {
                await tx.asignacionFondo.createMany({
                  data: invitacion.fondosIds.map((fondoId) => ({
                    usuarioId: user.id,
                    fondoId,
                    rol: invitacion.rol,
                  })),
                  skipDuplicates: true,
                });
              }

              await tx.auditLog.create({
                data: {
                  actorId: user.id,
                  actorEmail: correo,
                  action: "INVITACION_ACEPTADA",
                  entityType: "invitacion_usuario",
                  entityId: invitacion.id,
                  metadata: {
                    metodo: "microsoft",
                    usuarioId: user.id,
                    rol: invitacion.rol,
                    fondosIds: invitacion.fondosIds,
                  },
                  ipAddress,
                },
              });
            });
          } catch (error) {
            console.error(
              "[Auth Microsoft] No se pudo completar la aceptación de invitación:",
              error,
            );
          }
        },
      },
    },
    session: {
      create: {
        after: async (session, context) => {
          if (!esCallbackMicrosoft(context)) {
            return;
          }

          try {
            const usuario = await prisma.user.findUnique({
              where: { id: session.userId },
              select: { id: true, email: true, rol: true },
            });
            if (!usuario) {
              return;
            }
            await registrarEventoAcceso({
              actorId: usuario.id,
              actorEmail: usuario.email,
              action: "AUTH_LOGIN_MICROSOFT_SUCCESS",
              entityType: "auth",
              entityId: session.id,
              metadata: {
                metodo: "microsoft",
                rol: usuario.rol,
              },
              ipAddress: session.ipAddress ?? obtenerIp(context?.headers),
            });
          } catch (error) {
            console.error(
              "[Auth audit] No se pudo registrar el inicio de sesión con Microsoft:",
              error,
            );
          }
        },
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
