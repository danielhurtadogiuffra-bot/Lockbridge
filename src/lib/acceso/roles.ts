export const ROLES_USUARIO = [
  "ADMIN",
  "BACKOFFICE",
  "INVERSIONES",
  "COMITE",
  "INVERSIONISTA",
  "EMPRESA",
] as const;

export type RolUsuario = (typeof ROLES_USUARIO)[number];

export const ROLES_INTERNOS = [
  "ADMIN",
  "BACKOFFICE",
  "INVERSIONES",
  "COMITE",
] as const satisfies readonly RolUsuario[];

export type RolInterno = (typeof ROLES_INTERNOS)[number];

export type PortalId = "inversionista" | "equipo" | "backoffice" | "empresa";

export interface OpcionesSegundoFactor {
  autenticadoConMicrosoft?: boolean;
}

export const ETIQUETA_ROL: Record<RolUsuario, string> = {
  ADMIN: "Administración",
  BACKOFFICE: "Backoffice",
  INVERSIONES: "Inversiones",
  COMITE: "Comité de inversiones",
  INVERSIONISTA: "Inversionista",
  EMPRESA: "Empresa originadora",
};

const ROLES_POR_PORTAL: Record<PortalId, readonly RolUsuario[]> = {
  inversionista: ["INVERSIONISTA"],
  equipo: ["INVERSIONES", "COMITE", "ADMIN"],
  backoffice: ["BACKOFFICE", "ADMIN"],
  empresa: ["EMPRESA"],
};

const CONJUNTO_ROLES_USUARIO = new Set<string>(ROLES_USUARIO);
const CONJUNTO_ROLES_INTERNOS = new Set<string>(ROLES_INTERNOS);

export function esRolUsuario(valor: unknown): valor is RolUsuario {
  return typeof valor === "string" && CONJUNTO_ROLES_USUARIO.has(valor);
}

export function esRolInterno(valor: unknown): valor is RolInterno {
  return typeof valor === "string" && CONJUNTO_ROLES_INTERNOS.has(valor);
}

/**
 * El segundo factor es obligatorio para roles internos salvo que la sesión haya
 * sido autenticada con Microsoft 365 o que el servidor defina
 * SEGUNDO_FACTOR_OBLIGATORIO=false (piloto). Solo se evalúa en el servidor: en
 * el navegador la variable no existe y la función devuelve el valor por
 * defecto, así que los componentes cliente deben usar lo que responde
 * /api/auth/estado.
 */
export function segundoFactorObligatorio(): boolean {
  return process.env.SEGUNDO_FACTOR_OBLIGATORIO !== "false";
}

export function requiereSegundoFactor(rol: RolUsuario, opciones?: OpcionesSegundoFactor): boolean {
  if (opciones?.autenticadoConMicrosoft) {
    return false;
  }
  return CONJUNTO_ROLES_INTERNOS.has(rol) && segundoFactorObligatorio();
}

export function portalPrincipalPorRol(rol: RolUsuario): string {
  switch (rol) {
    case "INVERSIONISTA":
      return "/inversionista";
    case "INVERSIONES":
    case "COMITE":
      return "/equipo";
    case "BACKOFFICE":
    case "ADMIN":
      return "/backoffice";
    case "EMPRESA":
      return "/empresa";
  }
}

export function rolesPermitidosParaPortal(portal: PortalId): readonly RolUsuario[] {
  return ROLES_POR_PORTAL[portal];
}

export function puedeAccederPortal(rol: RolUsuario, portal: PortalId): boolean {
  return ROLES_POR_PORTAL[portal].includes(rol);
}

export function resolverPortalDeRuta(pathname: string): PortalId | null {
  if (pathname === "/inversionista" || pathname.startsWith("/inversionista/")) {
    return "inversionista";
  }
  if (pathname === "/equipo" || pathname.startsWith("/equipo/")) {
    return "equipo";
  }
  if (pathname === "/backoffice" || pathname.startsWith("/backoffice/")) {
    return "backoffice";
  }
  if (pathname === "/empresa" || pathname.startsWith("/empresa/")) {
    return "empresa";
  }
  return null;
}

export function validarDestinoInterno(
  destino: string | null | undefined,
  fallback: string,
): string {
  if (!destino || !destino.startsWith("/") || destino.startsWith("//") || destino.includes("\\")) {
    return fallback;
  }

  const rutaBase = destino.split(/[?#]/)[0] ?? "";
  if (
    rutaBase === "/ingresar" ||
    rutaBase === "/salir" ||
    rutaBase === "/recuperar" ||
    rutaBase === "/segundo-factor" ||
    rutaBase === "/acceso-denegado" ||
    rutaBase === "/cambiar-clave" ||
    rutaBase === "/activar"
  ) {
    return fallback;
  }

  return destino;
}
