import { obtenerAlmacenamientoArchivos } from "../../integrations/almacenamiento";
import type { UsuarioAcceso } from "../../lib/acceso";
import { RepositorioReportesPrisma } from "./repositorio-prisma";
import { crearServicioReportes } from "./servicio";
import type {
  DependenciasReportes,
  FondoResumenReporteDTO,
  MemoriaPublicadaDTO,
  ResultadoDescargaReporte,
  VistaReportesFondoDTO,
} from "./types";

export * from "./types";
export {
  leerCuerpoJsonObjeto,
  obtenerIpSolicitud,
  responderDescargaReporte,
  responderErrorReporte,
} from "./http";
export {
  crearServicioReportes,
  type ServicioReportes,
  validarAnioReporte,
  validarTipoReporteXlsx,
} from "./servicio";

function obtenerServicioPorDefecto(deps?: DependenciasReportes) {
  if (deps) {
    return crearServicioReportes(deps);
  }
  return crearServicioReportes({
    repositorio: new RepositorioReportesPrisma(),
    almacenamiento: obtenerAlmacenamientoArchivos(),
  });
}

export async function listarFondosReportes(
  usuario: UsuarioAcceso | null | undefined,
  deps?: DependenciasReportes,
): Promise<FondoResumenReporteDTO[]> {
  return obtenerServicioPorDefecto(deps).listarFondosReportes(usuario);
}

export async function obtenerVistaReportesFondo(
  usuario: UsuarioAcceso | null | undefined,
  fondoId: string,
  anio?: unknown,
  deps?: DependenciasReportes,
): Promise<VistaReportesFondoDTO> {
  return obtenerServicioPorDefecto(deps).obtenerVistaReportesFondo(usuario, fondoId, anio);
}

export async function generarDescargaMemoriaDocx(
  usuario: UsuarioAcceso | null | undefined,
  fondoId: string,
  anio: unknown,
  ipAddress?: string | null,
  deps?: DependenciasReportes,
): Promise<ResultadoDescargaReporte> {
  return obtenerServicioPorDefecto(deps).generarDescargaMemoriaDocx(
    usuario,
    fondoId,
    anio,
    ipAddress,
  );
}

export async function publicarMemoriaEnDocumentos(
  usuario: UsuarioAcceso | null | undefined,
  fondoId: string,
  anio: unknown,
  ipAddress?: string | null,
  deps?: DependenciasReportes,
): Promise<MemoriaPublicadaDTO> {
  return obtenerServicioPorDefecto(deps).publicarMemoriaEnDocumentos(
    usuario,
    fondoId,
    anio,
    ipAddress,
  );
}

export async function generarDescargaXlsx(
  usuario: UsuarioAcceso | null | undefined,
  fondoId: string,
  anio: unknown,
  tipo: unknown,
  ipAddress?: string | null,
  deps?: DependenciasReportes,
): Promise<ResultadoDescargaReporte> {
  return obtenerServicioPorDefecto(deps).generarDescargaXlsx(
    usuario,
    fondoId,
    anio,
    tipo,
    ipAddress,
  );
}
