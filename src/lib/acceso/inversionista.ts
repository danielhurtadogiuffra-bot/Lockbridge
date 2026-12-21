import type { UsuarioAcceso } from "./permisos";

/**
 * Determina si un usuario con rol INVERSIONISTA puede consultar un fondo específico
 * a partir de los identificadores de fondos en los que mantiene suscripción.
 */
export function inversionistaPuedeVerFondo(
  usuario: UsuarioAcceso | null | undefined,
  fondoId: string,
  fondosSuscritosIds: Iterable<string>,
): boolean {
  if (!usuario || usuario.rol !== "INVERSIONISTA" || !fondoId) {
    return false;
  }

  const permitidos =
    fondosSuscritosIds instanceof Set ? fondosSuscritosIds : new Set(fondosSuscritosIds);

  return permitidos.has(fondoId);
}

/**
 * Filtra una colección de fondos conservando únicamente aquellos en los que el
 * inversionista tiene suscripción registrada.
 */
export function filtrarFondosSuscritos<T extends { id: string }>(
  fondos: readonly T[],
  fondosSuscritosIds: Iterable<string>,
): T[] {
  const permitidos =
    fondosSuscritosIds instanceof Set ? fondosSuscritosIds : new Set(fondosSuscritosIds);

  return fondos.filter((fondo) => permitidos.has(fondo.id));
}
