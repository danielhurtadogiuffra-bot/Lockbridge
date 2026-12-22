import { type UsuarioAcceso, debeConfigurarSegundoFactor, puede } from "../acceso";

function usuarioSupervisionActivo(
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
    usuario.rol === "BACKOFFICE" ||
    usuario.rol === "COMITE"
  );
}

/**
 * Determina si el usuario puede ingresar al módulo de supervisión (lectura o gestión).
 * Bloquea a `INVERSIONISTA` y a usuarios internos pendientes de segundo factor o cambio de clave.
 */
export function puedeAccederModuloSupervision(usuario: UsuarioAcceso | null | undefined): boolean {
  return usuarioSupervisionActivo(usuario);
}

/**
 * Lectura de supervisión por fondo: ADMIN (todos), o INVERSIONES / BACKOFFICE / COMITE asignados.
 */
export function puedeVerSupervisionFondo(
  usuario: UsuarioAcceso | null | undefined,
  fondoId: string | null | undefined,
): boolean {
  if (!fondoId || !usuarioSupervisionActivo(usuario)) {
    return false;
  }
  return puede(usuario, "fondo:ver", fondoId);
}

/**
 * Operación en supervisión (cuotas, pagos, garantías, tasaciones, reportes, comentarios, alertas):
 * ADMIN, o INVERSIONES / BACKOFFICE asignados al fondo. COMITE solo lectura.
 */
export function puedeOperarSupervisionFondo(
  usuario: UsuarioAcceso | null | undefined,
  fondoId: string | null | undefined,
): boolean {
  if (!fondoId || !usuarioSupervisionActivo(usuario)) {
    return false;
  }
  return puede(usuario, "fondo:evaluar", fondoId) || puede(usuario, "fondo:administrar", fondoId);
}

/**
 * Edición de umbrales de LTV configurables por fondo:
 * estrictamente ADMIN o BACKOFFICE asignado (`fondo:administrar`).
 */
export function puedeEditarUmbralesLtvFondo(
  usuario: UsuarioAcceso | null | undefined,
  fondoId: string | null | undefined,
): boolean {
  if (!fondoId || !usuarioSupervisionActivo(usuario)) {
    return false;
  }
  return puede(usuario, "fondo:administrar", fondoId);
}

/**
 * Devuelve `undefined` para ADMIN (acceso a todos los fondos) o el listado deduplicado
 * de IDs de fondo a los que el usuario tiene permiso `fondo:ver`.
 */
export function obtenerFondosSupervisionPermitidos(
  usuario: UsuarioAcceso | null | undefined,
): string[] | undefined {
  if (!usuarioSupervisionActivo(usuario)) {
    return [];
  }
  if (usuario.rol === "ADMIN") {
    return undefined;
  }

  const ids = new Set<string>();
  for (const asignacion of usuario.asignaciones) {
    if (puede(usuario, "fondo:ver", asignacion.fondoId)) {
      ids.add(asignacion.fondoId);
    }
  }
  return Array.from(ids);
}

/**
 * Regla de inclusión de proyectos supervisados dentro de un fondo.
 */
export function esProyectoSupervisado(operacion: { etapa: string; estado: string }): boolean {
  return (
    operacion.etapa === "DESEMBOLSADO" ||
    operacion.estado === "VIGENTE" ||
    operacion.estado === "EN_VIGILANCIA" ||
    operacion.estado === "PAGADA"
  );
}
