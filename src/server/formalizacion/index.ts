import { obtenerAlmacenamientoArchivos } from "../../integrations/almacenamiento";
import type { UsuarioAcceso } from "../../lib/acceso";
import { RepositorioFormalizacionPrisma } from "./repositorio-prisma";
import { crearServicioFormalizacion, type ServicioFormalizacion } from "./servicio";
import type {
  DependenciasFormalizacion,
  EntradaActualizarItem,
  EntradaCitaNotaria,
  EntradaRegistrarDesembolso,
  EntradaSubirDocumentoItem,
} from "./types";

export * from "./types";
export { crearServicioFormalizacion, type ServicioFormalizacion };

function obtenerServicio(deps?: DependenciasFormalizacion): ServicioFormalizacion {
  if (deps) {
    return crearServicioFormalizacion(deps);
  }
  return crearServicioFormalizacion({
    repositorio: new RepositorioFormalizacionPrisma(),
    almacenamiento: obtenerAlmacenamientoArchivos(),
  });
}

export async function listarPanelFormalizacion(
  usuario: UsuarioAcceso | null | undefined,
  fondoIdFiltro?: string | null,
  operacionIdFiltro?: string | null,
  deps?: DependenciasFormalizacion,
) {
  return obtenerServicio(deps).listarPanelFormalizacion(usuario, fondoIdFiltro, operacionIdFiltro);
}

export async function obtenerVistaFormalizacionOperacion(
  usuario: UsuarioAcceso | null | undefined,
  operacionId: string,
  deps?: DependenciasFormalizacion,
) {
  return obtenerServicio(deps).obtenerVistaFormalizacionOperacion(usuario, operacionId);
}

export async function actualizarItemFormalizacion(
  usuario: UsuarioAcceso | null | undefined,
  itemId: string,
  input: EntradaActualizarItem,
  deps?: DependenciasFormalizacion,
) {
  return obtenerServicio(deps).actualizarItemFormalizacion(usuario, itemId, input);
}

export async function subirDocumentoItemFormalizacion(
  usuario: UsuarioAcceso | null | undefined,
  itemId: string,
  input: EntradaSubirDocumentoItem,
  deps?: DependenciasFormalizacion,
) {
  return obtenerServicio(deps).subirDocumentoItemFormalizacion(usuario, itemId, input);
}

export async function descargarDocumentoFormalizacion(
  usuario: UsuarioAcceso | null | undefined,
  documentoId: string,
  ipAddress?: string | null,
  deps?: DependenciasFormalizacion,
) {
  return obtenerServicio(deps).descargarDocumentoFormalizacion(usuario, documentoId, ipAddress);
}

export async function programarCitaNotaria(
  usuario: UsuarioAcceso | null | undefined,
  operacionId: string,
  input: EntradaCitaNotaria,
  deps?: DependenciasFormalizacion,
) {
  return obtenerServicio(deps).programarCitaNotaria(usuario, operacionId, input);
}

export async function registrarDesembolso(
  usuario: UsuarioAcceso | null | undefined,
  operacionId: string,
  input: EntradaRegistrarDesembolso,
  deps?: DependenciasFormalizacion,
) {
  return obtenerServicio(deps).registrarDesembolso(usuario, operacionId, input);
}
