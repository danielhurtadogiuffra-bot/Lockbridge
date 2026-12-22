import { type RolUsuario, puedeAccederPortal, requiereSegundoFactor } from "./roles";

export interface AsignacionFondoAcceso {
  fondoId: string;
  rol: RolUsuario;
}

export interface UsuarioAcceso {
  id: string;
  email?: string;
  nombre?: string;
  rol: RolUsuario;
  twoFactorEnabled: boolean;
  autenticadoConMicrosoft?: boolean;
  requiereCambioClave?: boolean;
  asignaciones: AsignacionFondoAcceso[];
}

export type AccionAcceso =
  | "portal:inversionista"
  | "portal:equipo"
  | "portal:backoffice"
  | "portal:empresa"
  | "fondo:ver"
  | "fondo:evaluar"
  | "fondo:votar_comite"
  | "fondo:administrar"
  | "participe:gestionar"
  | "auditoria:ver";

type AccionFondo =
  | "fondo:ver"
  | "fondo:evaluar"
  | "fondo:votar_comite"
  | "fondo:administrar"
  | "participe:gestionar";

const ACCIONES_BACKOFFICE = new Set<AccionFondo>([
  "fondo:ver",
  "fondo:administrar",
  "participe:gestionar",
]);

const ACCIONES_INVERSIONES = new Set<AccionFondo>(["fondo:ver", "fondo:evaluar"]);

const ACCIONES_COMITE = new Set<AccionFondo>(["fondo:ver", "fondo:votar_comite"]);

function tieneAsignacion(
  asignaciones: AsignacionFondoAcceso[],
  fondoId: string,
  rolesPermitidos: readonly RolUsuario[],
): boolean {
  return asignaciones.some(
    (asignacion) => asignacion.fondoId === fondoId && rolesPermitidos.includes(asignacion.rol),
  );
}

export function debeConfigurarSegundoFactor(
  usuario: Pick<UsuarioAcceso, "rol" | "twoFactorEnabled" | "autenticadoConMicrosoft">,
): boolean {
  return (
    requiereSegundoFactor(usuario.rol, {
      autenticadoConMicrosoft: usuario.autenticadoConMicrosoft,
    }) && !usuario.twoFactorEnabled
  );
}

export function puede(
  usuario: UsuarioAcceso | null | undefined,
  accion: AccionAcceso,
  fondoId?: string,
): boolean {
  if (!usuario) {
    return false;
  }

  if (usuario.requiereCambioClave) {
    return false;
  }

  if (debeConfigurarSegundoFactor(usuario)) {
    return false;
  }

  switch (accion) {
    case "portal:inversionista":
      return puedeAccederPortal(usuario.rol, "inversionista");
    case "portal:equipo":
      return puedeAccederPortal(usuario.rol, "equipo");
    case "portal:backoffice":
      return puedeAccederPortal(usuario.rol, "backoffice");
    case "portal:empresa":
      return puedeAccederPortal(usuario.rol, "empresa");
    case "auditoria:ver":
      return usuario.rol === "ADMIN";
    case "fondo:ver":
    case "fondo:evaluar":
    case "fondo:votar_comite":
    case "fondo:administrar":
    case "participe:gestionar": {
      if (usuario.rol === "ADMIN") {
        return true;
      }

      if (usuario.rol === "BACKOFFICE") {
        if (!ACCIONES_BACKOFFICE.has(accion)) {
          return false;
        }
        if (!fondoId) {
          return true;
        }
        return tieneAsignacion(usuario.asignaciones, fondoId, ["BACKOFFICE", "ADMIN"]);
      }

      if (usuario.rol === "INVERSIONES") {
        if (!ACCIONES_INVERSIONES.has(accion) || !fondoId) {
          return false;
        }
        return tieneAsignacion(usuario.asignaciones, fondoId, ["INVERSIONES"]);
      }

      if (usuario.rol === "COMITE") {
        if (!ACCIONES_COMITE.has(accion) || !fondoId) {
          return false;
        }
        return tieneAsignacion(usuario.asignaciones, fondoId, ["COMITE"]);
      }

      if (usuario.rol === "INVERSIONISTA") {
        if (accion !== "fondo:ver" || !fondoId) {
          return false;
        }
        return tieneAsignacion(usuario.asignaciones, fondoId, ["INVERSIONISTA"]);
      }

      return false;
    }
  }
}
