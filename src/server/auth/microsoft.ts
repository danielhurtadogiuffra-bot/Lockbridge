import { type RolInterno, esRolInterno, validarDestinoInterno } from "../../lib/acceso/roles";

export const DOMINIO_MICROSOFT_POR_DEFECTO = "lockbridge.pe";

const TENANTS_MULTITENANT_RECHAZADOS = new Set(["common", "organizations", "consumers"]);
const PATRON_DOMINIO_VALIDO =
  /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/;

export interface ConfigMicrosoft {
  clientId: string;
  clientSecret: string;
  tenantId: string;
  allowedDomain: string;
}

export interface PerfilMicrosoftBasico {
  email?: string | null;
  preferred_username?: string | null;
  upn?: string | null;
  name?: string | null;
  tid?: string | null;
  acct?: number | string | null;
  email_verified?: boolean | string | null;
  xms_edov?: boolean | null;
  verified_primary_email?: string[] | null;
}

export type MotivoRechazoMicrosoft =
  | "TENANT_NO_AUTORIZADO"
  | "INVITADO_TENANT_NO_PERMITIDO"
  | "DOMINIO_NO_AUTORIZADO"
  | "NO_INVITADO"
  | "ROL_INVERSIONISTA_NO_PERMITIDO";

export interface EntradaEvaluacionMicrosoft {
  correo: string | null | undefined;
  tid?: string | null;
  acct?: number | string | null;
  config: ConfigMicrosoft;
  usuarioExistente: {
    id: string;
    rol: string;
  } | null;
  invitacionVigente: {
    id: string;
    rol: string;
    nombre: string;
    fondosIds: string[];
  } | null;
}

export type ResultadoEvaluacionMicrosoft =
  | {
      permitido: true;
      origen: "USUARIO_EXISTENTE";
      usuarioId: string;
      rol: RolInterno;
    }
  | {
      permitido: true;
      origen: "INVITACION_VIGENTE";
      invitacionId: string;
      rol: RolInterno;
      nombre: string;
      fondosIds: string[];
    }
  | {
      permitido: false;
      codigo: MotivoRechazoMicrosoft;
      mensaje: string;
    };

export const MENSAJES_ERROR_MICROSOFT: Record<string, string> = {
  TENANT_NO_AUTORIZADO: "Esta cuenta no pertenece al entorno corporativo autorizado de Lockbridge.",
  INVITADO_TENANT_NO_PERMITIDO:
    "Las cuentas externas invitadas en Microsoft no tienen acceso a la plataforma.",
  DOMINIO_NO_AUTORIZADO:
    "Solo se permiten cuentas corporativas del dominio autorizado de Lockbridge.",
  NO_INVITADO: "Tu cuenta aún no tiene una invitación vigente. Solicita acceso a un administrador.",
  ROL_INVERSIONISTA_NO_PERMITIDO:
    "El acceso con Microsoft está reservado para el equipo interno. Ingresa con tu correo y contraseña.",
  access_denied: "Cancelaste el inicio de sesión con Microsoft. Puedes intentarlo nuevamente.",
  account_not_linked:
    "No se pudo vincular tu cuenta de Microsoft con tu perfil actual. Contacta a un administrador.",
  email_not_found:
    "Microsoft no entregó un correo válido para esta cuenta. Contacta a soporte interno.",
  EMAIL_NOT_FOUND:
    "Microsoft no entregó un correo válido para esta cuenta. Contacta a soporte interno.",
  provider_not_found: "El inicio de sesión con Microsoft no está disponible en este momento.",
  signup_disabled:
    "No se pudo habilitar tu acceso con Microsoft. Solicita revisión a un administrador.",
  unable_to_create_user:
    "No se pudo habilitar tu acceso con Microsoft. Solicita revisión a un administrador.",
  USAR_MICROSOFT_365:
    "Esta cuenta del equipo usa inicio de sesión con Microsoft 365. Haz clic en Entrar con Microsoft.",
};

export function debeRechazarClavePorCuentaMicrosoft(entrada: {
  rol: string;
  tieneCuentaMicrosoft: boolean;
}): boolean {
  return entrada.tieneCuentaMicrosoft && esRolInterno(entrada.rol);
}

const MENSAJE_ERROR_MICROSOFT_POR_DEFECTO =
  "No se pudo completar el inicio de sesión con Microsoft. Intenta nuevamente o contacta a un administrador.";

export function normalizarCorreo(correo: string | null | undefined): string {
  return (correo ?? "").trim().toLowerCase();
}

export function normalizarDominio(dominio: string | null | undefined): string {
  const limpio = (dominio ?? "").trim().toLowerCase();
  return limpio.startsWith("@") ? limpio.slice(1) : limpio;
}

export function leerConfigMicrosoft(
  env: Record<string, string | undefined> = process.env,
): ConfigMicrosoft | null {
  const clientId = env.MICROSOFT_CLIENT_ID?.trim() ?? "";
  const clientSecret = env.MICROSOFT_CLIENT_SECRET?.trim() ?? "";
  if (!clientId || !clientSecret) {
    return null;
  }

  const tenantId = env.MICROSOFT_TENANT_ID?.trim() ?? "";
  if (!tenantId || TENANTS_MULTITENANT_RECHAZADOS.has(tenantId.toLowerCase())) {
    return null;
  }

  const dominioCrudo =
    env.MICROSOFT_ALLOWED_DOMAIN === undefined
      ? DOMINIO_MICROSOFT_POR_DEFECTO
      : env.MICROSOFT_ALLOWED_DOMAIN;
  const allowedDomain = normalizarDominio(dominioCrudo);
  if (!allowedDomain || !PATRON_DOMINIO_VALIDO.test(allowedDomain)) {
    return null;
  }

  return {
    clientId,
    clientSecret,
    tenantId,
    allowedDomain,
  };
}

export function diagnosticoConfigMicrosoft(
  env: Record<string, string | undefined> = process.env,
): string | null {
  const clientId = env.MICROSOFT_CLIENT_ID?.trim() ?? "";
  const clientSecret = env.MICROSOFT_CLIENT_SECRET?.trim() ?? "";
  if (!clientId && !clientSecret) {
    return null;
  }
  if (!clientId || !clientSecret) {
    return "Microsoft 365 está parcialmente configurado: faltan MICROSOFT_CLIENT_ID o MICROSOFT_CLIENT_SECRET.";
  }

  const tenantId = env.MICROSOFT_TENANT_ID?.trim() ?? "";
  if (!tenantId) {
    return "Microsoft 365 deshabilitado: MICROSOFT_TENANT_ID es obligatorio para restringir el acceso al tenant de Lockbridge.";
  }
  if (TENANTS_MULTITENANT_RECHAZADOS.has(tenantId.toLowerCase())) {
    return `Microsoft 365 deshabilitado: MICROSOFT_TENANT_ID no debe ser "${tenantId}". Usa el ID único del tenant de Lockbridge.`;
  }

  const dominioCrudo =
    env.MICROSOFT_ALLOWED_DOMAIN === undefined
      ? DOMINIO_MICROSOFT_POR_DEFECTO
      : env.MICROSOFT_ALLOWED_DOMAIN;
  const allowedDomain = normalizarDominio(dominioCrudo);
  if (!allowedDomain || !PATRON_DOMINIO_VALIDO.test(allowedDomain)) {
    return "Microsoft 365 deshabilitado: MICROSOFT_ALLOWED_DOMAIN no tiene un formato de dominio válido.";
  }

  return null;
}

export function microsoftEstaConfigurado(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return leerConfigMicrosoft(env) !== null;
}

/**
 * Valida igualdad exacta del dominio del correo (sin permitir subdominios ni
 * sufijos engañosos como `evil-lockbridge.pe` o `lockbridge.pe.otro.com`).
 */
export function esCorreoDeDominioPermitido(
  correo: string | null | undefined,
  dominioPermitido: string,
): boolean {
  const correoNormalizado = normalizarCorreo(correo);
  const dominioNormalizado = normalizarDominio(dominioPermitido);

  if (!correoNormalizado || !dominioNormalizado || /\s/.test(correoNormalizado)) {
    return false;
  }

  const partes = correoNormalizado.split("@");
  if (partes.length !== 2) {
    return false;
  }

  const [usuario, dominio] = partes;
  if (!usuario || !dominio) {
    return false;
  }

  return dominio === dominioNormalizado;
}

export function extraerCorreoMicrosoft(profile: PerfilMicrosoftBasico): string {
  const candidatos = [profile.email, profile.preferred_username, profile.upn];
  for (const candidato of candidatos) {
    const normalizado = normalizarCorreo(candidato);
    if (normalizado) {
      return normalizado;
    }
  }
  return "";
}

function esCuentaInvitadaTenant(acct: number | string | null | undefined): boolean {
  return acct === 1 || acct === "1";
}

export function esCorreoVerificadoMicrosoft(
  profile: PerfilMicrosoftBasico,
  correo: string,
  config: ConfigMicrosoft,
): boolean {
  const correoNormalizado = normalizarCorreo(correo);
  if (!correoNormalizado) {
    return false;
  }

  if (profile.email_verified === false || profile.email_verified === "false") {
    return false;
  }
  if (profile.xms_edov === false) {
    return false;
  }
  if (profile.email_verified === true || profile.email_verified === "true") {
    return true;
  }
  if (
    Array.isArray(profile.verified_primary_email) &&
    profile.verified_primary_email.some((item) => normalizarCorreo(item) === correoNormalizado)
  ) {
    return true;
  }

  const tid = (profile.tid ?? "").trim().toLowerCase();
  return (
    tid === config.tenantId.toLowerCase() &&
    !esCuentaInvitadaTenant(profile.acct) &&
    esCorreoDeDominioPermitido(correoNormalizado, config.allowedDomain)
  );
}

export function evaluarAccesoMicrosoft(
  entrada: EntradaEvaluacionMicrosoft,
): ResultadoEvaluacionMicrosoft {
  const tid = (entrada.tid ?? "").trim().toLowerCase();
  if (!tid || tid !== entrada.config.tenantId.toLowerCase()) {
    return {
      permitido: false,
      codigo: "TENANT_NO_AUTORIZADO",
      mensaje: MENSAJES_ERROR_MICROSOFT.TENANT_NO_AUTORIZADO,
    };
  }

  if (esCuentaInvitadaTenant(entrada.acct)) {
    return {
      permitido: false,
      codigo: "INVITADO_TENANT_NO_PERMITIDO",
      mensaje: MENSAJES_ERROR_MICROSOFT.INVITADO_TENANT_NO_PERMITIDO,
    };
  }

  if (!esCorreoDeDominioPermitido(entrada.correo, entrada.config.allowedDomain)) {
    return {
      permitido: false,
      codigo: "DOMINIO_NO_AUTORIZADO",
      mensaje: MENSAJES_ERROR_MICROSOFT.DOMINIO_NO_AUTORIZADO,
    };
  }

  if (entrada.usuarioExistente) {
    if (!esRolInterno(entrada.usuarioExistente.rol)) {
      return {
        permitido: false,
        codigo: "ROL_INVERSIONISTA_NO_PERMITIDO",
        mensaje: MENSAJES_ERROR_MICROSOFT.ROL_INVERSIONISTA_NO_PERMITIDO,
      };
    }
    return {
      permitido: true,
      origen: "USUARIO_EXISTENTE",
      usuarioId: entrada.usuarioExistente.id,
      rol: entrada.usuarioExistente.rol,
    };
  }

  if (!entrada.invitacionVigente) {
    return {
      permitido: false,
      codigo: "NO_INVITADO",
      mensaje: MENSAJES_ERROR_MICROSOFT.NO_INVITADO,
    };
  }

  if (!esRolInterno(entrada.invitacionVigente.rol)) {
    return {
      permitido: false,
      codigo: "ROL_INVERSIONISTA_NO_PERMITIDO",
      mensaje: MENSAJES_ERROR_MICROSOFT.ROL_INVERSIONISTA_NO_PERMITIDO,
    };
  }

  return {
    permitido: true,
    origen: "INVITACION_VIGENTE",
    invitacionId: entrada.invitacionVigente.id,
    rol: entrada.invitacionVigente.rol,
    nombre: entrada.invitacionVigente.nombre,
    fondosIds: entrada.invitacionVigente.fondosIds,
  };
}

export function obtenerMensajeErrorMicrosoft(codigo: string | null | undefined): string | null {
  const limpio = (codigo ?? "").trim();
  if (!limpio) {
    return null;
  }
  return (
    MENSAJES_ERROR_MICROSOFT[limpio] ??
    MENSAJES_ERROR_MICROSOFT[limpio.toLowerCase()] ??
    MENSAJE_ERROR_MICROSOFT_POR_DEFECTO
  );
}

export function construirCallbackMicrosoft(destinoInicial?: string | null): string {
  const destinoSeguro = validarDestinoInterno(destinoInicial, "");
  if (!destinoSeguro) {
    return "/ingresar?microsoft=1";
  }
  const params = new URLSearchParams({ microsoft: "1", destino: destinoSeguro });
  return `/ingresar?${params.toString()}`;
}
