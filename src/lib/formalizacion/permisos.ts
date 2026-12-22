import { type UsuarioAcceso, debeConfigurarSegundoFactor, puede } from "../acceso";

function usuarioFormalizacionActivo(
  usuario: UsuarioAcceso | null | undefined,
): usuario is UsuarioAcceso {
  if (!usuario) {
    return false;
  }
  if (usuario.requiereCambioClave) {
    return false;
  }
  if (debeConfigurarSegundoFactor(usuario)) {
    return false;
  }
  return (
    usuario.rol === "ADMIN" ||
    usuario.rol === "INVERSIONES" ||
    usuario.rol === "COMITE" ||
    usuario.rol === "BACKOFFICE"
  );
}

/**
 * Permite ingresar al módulo de formalización (lectura o edición según rol).
 * `INVERSIONISTA` queda bloqueado.
 */
export function puedeAccederModuloFormalizacion(
  usuario: UsuarioAcceso | null | undefined,
): boolean {
  return usuarioFormalizacionActivo(usuario);
}

/**
 * Lectura de formalización por fondo:
 * - ADMIN: todos los fondos.
 * - INVERSIONES, COMITE y BACKOFFICE: fondos asignados.
 * - INVERSIONISTA: sin acceso.
 */
export function puedeVerFormalizacionFondo(
  usuario: UsuarioAcceso | null | undefined,
  fondoId: string | null,
): boolean {
  if (!fondoId || !usuarioFormalizacionActivo(usuario)) {
    return false;
  }
  if (usuario.rol === "ADMIN") {
    return true;
  }
  return puede(usuario, "fondo:ver", fondoId);
}

/**
 * Edición de formalización (checklist, documentos, cita en notaría y desembolso):
 * - ADMIN: todos los fondos.
 * - INVERSIONES: fondos asignados.
 * - COMITE y BACKOFFICE: solo lectura.
 * - INVERSIONISTA: sin acceso.
 */
export function puedeEditarFormalizacionFondo(
  usuario: UsuarioAcceso | null | undefined,
  fondoId: string | null,
): boolean {
  if (!fondoId || !usuarioFormalizacionActivo(usuario)) {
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
