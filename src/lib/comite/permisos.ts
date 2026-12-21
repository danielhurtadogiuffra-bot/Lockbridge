import { type UsuarioAcceso, puede, requiereSegundoFactor } from "../acceso";

function usuarioEquipoActivo(usuario: UsuarioAcceso | null | undefined): usuario is UsuarioAcceso {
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
 * Permite consultar presentaciones, sesiones y actas del comité para un fondo.
 * Solo ADMIN, INVERSIONES asignados y COMITE asignados al fondo.
 */
export function puedeVerComiteFondo(
  usuario: UsuarioAcceso | null | undefined,
  fondoId: string | null,
): boolean {
  if (!fondoId || !usuarioEquipoActivo(usuario)) {
    return false;
  }
  if (usuario.rol === "ADMIN") {
    return true;
  }
  return puede(usuario, "fondo:ver", fondoId);
}

/**
 * Permite subir presentaciones, crear sesiones, modificar agenda, confirmar quórum
 * y pasar operaciones aprobadas a formalización.
 */
export function puedeGestionarComiteFondo(
  usuario: UsuarioAcceso | null | undefined,
  fondoId: string | null,
): boolean {
  if (!fondoId || !usuarioEquipoActivo(usuario)) {
    return false;
  }
  if (usuario.rol === "ADMIN") {
    return true;
  }
  if (usuario.rol !== "INVERSIONES") {
    return false;
  }
  return puede(usuario, "fondo:evaluar", fondoId);
}

/**
 * Regla estricta del paquete 10: solo votan miembros con rol `COMITE` asignados al fondo.
 * `ADMIN`, `INVERSIONES`, `BACKOFFICE` e `INVERSIONISTA` no pueden emitir votos.
 */
export function puedeVotarComiteFondo(
  usuario: UsuarioAcceso | null | undefined,
  fondoId: string | null,
): boolean {
  if (!fondoId || !usuarioEquipoActivo(usuario)) {
    return false;
  }
  if (usuario.rol !== "COMITE") {
    return false;
  }
  return usuario.asignaciones.some(
    (asignacion) => asignacion.fondoId === fondoId && asignacion.rol === "COMITE",
  );
}
