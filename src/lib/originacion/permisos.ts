import { type UsuarioAcceso, puede, requiereSegundoFactor } from "../acceso";

function usuarioActivoConEquipo(usuario: UsuarioAcceso | null | undefined): boolean {
  if (!usuario) {
    return false;
  }
  if (usuario.requiereCambioClave) {
    return false;
  }
  if (requiereSegundoFactor(usuario.rol) && !usuario.twoFactorEnabled) {
    return false;
  }
  return usuario.rol === "ADMIN" || usuario.rol === "INVERSIONES" || usuario.rol === "COMITE";
}

/**
 * Determina si el usuario puede consultar un fondo en el portal del equipo.
 * Las operaciones sin fondo asignado (`fondoId === null`) solo las ven ADMIN e INVERSIONES,
 * nunca COMITE ni INVERSIONISTA.
 */
export function puedeVerFondoOriginacion(
  usuario: UsuarioAcceso | null | undefined,
  fondoId: string | null,
): boolean {
  if (!usuarioActivoConEquipo(usuario) || !usuario) {
    return false;
  }
  if (usuario.rol === "ADMIN") {
    return true;
  }
  if (fondoId === null) {
    return usuario.rol === "INVERSIONES";
  }
  return puede(usuario, "fondo:ver", fondoId);
}

/**
 * Determina si el usuario puede crear o editar operaciones en un fondo dado.
 * `COMITE` tiene acceso de solo lectura.
 */
export function puedeEditarFondoOriginacion(
  usuario: UsuarioAcceso | null | undefined,
  fondoId: string | null,
): boolean {
  if (!usuarioActivoConEquipo(usuario) || !usuario) {
    return false;
  }
  if (usuario.rol === "ADMIN") {
    return true;
  }
  if (usuario.rol === "COMITE") {
    return false;
  }
  if (fondoId === null) {
    return usuario.rol === "INVERSIONES";
  }
  return puede(usuario, "fondo:evaluar", fondoId);
}

export function esSoloLecturaOriginacion(usuario: UsuarioAcceso | null | undefined): boolean {
  return !usuario || usuario.rol === "COMITE";
}
