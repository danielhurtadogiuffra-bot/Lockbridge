import { obtenerAlmacenamientoArchivos } from "../../integrations/almacenamiento";
import type { UsuarioAcceso } from "../../lib/acceso";
import { RepositorioSupervisionPrisma } from "./repositorio-prisma";
import { type ServicioSupervision, crearServicioSupervision } from "./servicio";
import type {
  DependenciasSupervision,
  EntradaActualizarUmbralesLtv,
  EntradaCrearComentario,
  EntradaCrearCuota,
  EntradaGarantia,
  EntradaMarcarAlertaAtendida,
  EntradaRegistrarPagoCuota,
  EntradaRevisarReporte,
  EntradaSubirReporteOriginador,
} from "./types";

export * from "./types";
export { crearServicioSupervision, type ServicioSupervision };

function obtenerServicio(deps?: DependenciasSupervision): ServicioSupervision {
  if (deps) {
    return crearServicioSupervision(deps);
  }
  return crearServicioSupervision({
    repositorio: new RepositorioSupervisionPrisma(),
    almacenamiento: obtenerAlmacenamientoArchivos(),
  });
}

export async function obtenerPanelSupervision(
  usuario: UsuarioAcceso | null | undefined,
  opciones: {
    vista?: string | null;
    fondoId?: string | null;
    operacionId?: string | null;
  } = {},
  deps?: DependenciasSupervision,
) {
  return obtenerServicio(deps).obtenerPanelSupervision(usuario, opciones);
}

export async function obtenerVistaProyectoSupervision(
  usuario: UsuarioAcceso | null | undefined,
  operacionId: string,
  deps?: DependenciasSupervision,
) {
  return obtenerServicio(deps).obtenerVistaProyectoSupervision(usuario, operacionId);
}

export async function actualizarUmbralesLtv(
  usuario: UsuarioAcceso | null | undefined,
  fondoId: string,
  input: EntradaActualizarUmbralesLtv,
  deps?: DependenciasSupervision,
) {
  return obtenerServicio(deps).actualizarUmbralesLtv(usuario, fondoId, input);
}

export async function crearCuotaProyecto(
  usuario: UsuarioAcceso | null | undefined,
  operacionId: string,
  input: EntradaCrearCuota,
  deps?: DependenciasSupervision,
) {
  return obtenerServicio(deps).crearCuotaProyecto(usuario, operacionId, input);
}

export async function registrarPagoCuota(
  usuario: UsuarioAcceso | null | undefined,
  cuotaId: string,
  input: EntradaRegistrarPagoCuota,
  deps?: DependenciasSupervision,
) {
  return obtenerServicio(deps).registrarPagoCuota(usuario, cuotaId, input);
}

export async function crearGarantia(
  usuario: UsuarioAcceso | null | undefined,
  operacionId: string,
  input: EntradaGarantia,
  deps?: DependenciasSupervision,
) {
  return obtenerServicio(deps).crearGarantia(usuario, operacionId, input);
}

export async function actualizarGarantia(
  usuario: UsuarioAcceso | null | undefined,
  garantiaId: string,
  input: EntradaGarantia,
  deps?: DependenciasSupervision,
) {
  return obtenerServicio(deps).actualizarGarantia(usuario, garantiaId, input);
}

export async function subirReporteOriginador(
  usuario: UsuarioAcceso | null | undefined,
  operacionId: string,
  input: EntradaSubirReporteOriginador,
  deps?: DependenciasSupervision,
) {
  return obtenerServicio(deps).subirReporteOriginador(usuario, operacionId, input);
}

export async function revisarReporteOriginador(
  usuario: UsuarioAcceso | null | undefined,
  reporteId: string,
  input: EntradaRevisarReporte,
  deps?: DependenciasSupervision,
) {
  return obtenerServicio(deps).revisarReporteOriginador(usuario, reporteId, input);
}

export async function descargarDocumentoReporte(
  usuario: UsuarioAcceso | null | undefined,
  documentoId: string,
  ipAddress?: string | null,
  deps?: DependenciasSupervision,
) {
  return obtenerServicio(deps).descargarDocumentoReporte(usuario, documentoId, ipAddress);
}

export async function crearComentarioSupervision(
  usuario: UsuarioAcceso | null | undefined,
  operacionId: string,
  input: EntradaCrearComentario,
  deps?: DependenciasSupervision,
) {
  return obtenerServicio(deps).crearComentarioSupervision(usuario, operacionId, input);
}

export async function marcarAlertaAtendida(
  usuario: UsuarioAcceso | null | undefined,
  input: EntradaMarcarAlertaAtendida,
  deps?: DependenciasSupervision,
) {
  return obtenerServicio(deps).marcarAlertaAtendida(usuario, input);
}

export async function sincronizarAlertasFondo(
  usuario: UsuarioAcceso | null | undefined,
  fondoId: string,
  ipAddress?: string | null,
  deps?: DependenciasSupervision,
) {
  return obtenerServicio(deps).sincronizarAlertasFondo(usuario, fondoId, ipAddress);
}
