import { type UsuarioAcceso, puede } from "../acceso";
import type { EstadoReporteMensualCodigo } from "./types";

export interface ReporteVisibilidadInput {
  fondoId: string;
  estado: EstadoReporteMensualCodigo;
}

export function inversionistaPuedeVerReporte(
  reporte: ReporteVisibilidadInput,
  fondosSuscritosIds: Iterable<string>,
): boolean {
  if (reporte.estado !== "PUBLICADO") {
    return false;
  }

  for (const fondoId of fondosSuscritosIds) {
    if (fondoId === reporte.fondoId) {
      return true;
    }
  }

  return false;
}

export function usuarioPuedeEditarOneSheet(
  usuario: UsuarioAcceso | null | undefined,
  fondoId: string,
): boolean {
  if (!usuario || !fondoId) {
    return false;
  }

  if (usuario.rol !== "ADMIN" && usuario.rol !== "BACKOFFICE") {
    return false;
  }

  return puede(usuario, "fondo:administrar", fondoId);
}

export function usuarioPuedeListarBackofficeOneSheet(
  usuario: UsuarioAcceso | null | undefined,
): boolean {
  if (!usuario) {
    return false;
  }

  if (usuario.rol !== "ADMIN" && usuario.rol !== "BACKOFFICE") {
    return false;
  }

  return puede(usuario, "fondo:administrar");
}
