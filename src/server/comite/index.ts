import { obtenerAlmacenamientoArchivos } from "../../integrations/almacenamiento";
import type { UsuarioAcceso } from "../../lib/acceso";
import { RepositorioComitePrisma } from "./repositorio-prisma";
import { crearServicioComite, type ServicioComite } from "./servicio";
import type {
  DependenciasComite,
  EntradaCrearSesion,
  EntradaEmitirVoto,
  EntradaSubirPresentacion,
} from "./types";

export * from "./types";
export { crearServicioComite, type ServicioComite };

function obtenerServicio(deps?: DependenciasComite): ServicioComite {
  if (deps) {
    return crearServicioComite(deps);
  }
  return crearServicioComite({
    repositorio: new RepositorioComitePrisma(),
    almacenamiento: obtenerAlmacenamientoArchivos(),
  });
}

export async function obtenerVistaComiteOperacion(
  usuario: UsuarioAcceso | null | undefined,
  operacionId: string,
  deps?: DependenciasComite,
) {
  return obtenerServicio(deps).obtenerVistaComiteOperacion(usuario, operacionId);
}

export async function subirPresentacionComite(
  usuario: UsuarioAcceso | null | undefined,
  operacionId: string,
  input: EntradaSubirPresentacion,
  deps?: DependenciasComite,
) {
  return obtenerServicio(deps).subirPresentacionComite(usuario, operacionId, input);
}

export async function listarPanelSesionesComite(
  usuario: UsuarioAcceso | null | undefined,
  fondoIdFiltro?: string | null,
  deps?: DependenciasComite,
) {
  return obtenerServicio(deps).listarPanelSesionesComite(usuario, fondoIdFiltro);
}

export async function crearSesionComite(
  usuario: UsuarioAcceso | null | undefined,
  input: EntradaCrearSesion,
  deps?: DependenciasComite,
) {
  return obtenerServicio(deps).crearSesionComite(usuario, input);
}

export async function agregarOperacionASesion(
  usuario: UsuarioAcceso | null | undefined,
  sesionId: string,
  operacionId: string,
  ipAddress?: string | null,
  deps?: DependenciasComite,
) {
  return obtenerServicio(deps).agregarOperacionASesion(usuario, sesionId, operacionId, ipAddress);
}

export async function confirmarQuorumSesion(
  usuario: UsuarioAcceso | null | undefined,
  sesionId: string,
  miembrosPresentesRaw: unknown,
  ipAddress?: string | null,
  deps?: DependenciasComite,
) {
  return obtenerServicio(deps).confirmarQuorumSesion(
    usuario,
    sesionId,
    miembrosPresentesRaw,
    ipAddress,
  );
}

export async function emitirVotoComite(
  usuario: UsuarioAcceso | null | undefined,
  operacionId: string,
  input: EntradaEmitirVoto,
  deps?: DependenciasComite,
) {
  return obtenerServicio(deps).emitirVotoComite(usuario, operacionId, input);
}

export async function pasarOperacionAFormalizacion(
  usuario: UsuarioAcceso | null | undefined,
  operacionId: string,
  ipAddress?: string | null,
  deps?: DependenciasComite,
) {
  return obtenerServicio(deps).pasarOperacionAFormalizacion(usuario, operacionId, ipAddress);
}

export async function descargarDocumentoComite(
  usuario: UsuarioAcceso | null | undefined,
  documentoId: string,
  ipAddress?: string | null,
  deps?: DependenciasComite,
) {
  return obtenerServicio(deps).descargarDocumentoComite(usuario, documentoId, ipAddress);
}

export async function descargarActaComite(
  usuario: UsuarioAcceso | null | undefined,
  actaId: string,
  ipAddress?: string | null,
  deps?: DependenciasComite,
) {
  return obtenerServicio(deps).descargarActaComite(usuario, actaId, ipAddress);
}
