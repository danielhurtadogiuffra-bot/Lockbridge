import type { UsuarioAcceso } from "../../lib/acceso";
import { descargarDocumento, reemplazarDocumento, subirDocumento } from "../documentos";
import { RepositorioOriginacionPrisma } from "./repositorio-prisma";
import { crearServicioOriginacion, type ServicioOriginacion } from "./servicio";
import type {
  ArchivoSubidaInput,
  DependenciasOriginacion,
  EntradaActualizarResumen,
  EntradaCrearOperacion,
  EntradaCrearOriginador,
  EntradaGuardarEvaluacion,
  EntradaRevisarItem,
} from "./types";

export * from "./types";
export { crearServicioOriginacion, type ServicioOriginacion };

function obtenerServicio(deps?: DependenciasOriginacion): ServicioOriginacion {
  if (deps) {
    return crearServicioOriginacion(deps);
  }
  return crearServicioOriginacion({
    repositorio: new RepositorioOriginacionPrisma(),
    documentos: {
      subirDocumento,
      reemplazarDocumento,
      descargarDocumento,
    },
  });
}

export async function listarContextoEquipo(
  usuario: UsuarioAcceso | null | undefined,
  deps?: DependenciasOriginacion,
) {
  return obtenerServicio(deps).listarContextoEquipo(usuario);
}

export async function obtenerResumenFondoOriginacion(
  usuario: UsuarioAcceso | null | undefined,
  fondoParam?: string | null,
  deps?: DependenciasOriginacion,
) {
  return obtenerServicio(deps).obtenerResumenFondoOriginacion(usuario, fondoParam);
}

export async function listarBandejaOriginacion(
  usuario: UsuarioAcceso | null | undefined,
  deps?: DependenciasOriginacion,
) {
  return obtenerServicio(deps).listarBandejaOriginacion(usuario);
}

export async function obtenerFichaOperacion(
  usuario: UsuarioAcceso | null | undefined,
  operacionId: string,
  deps?: DependenciasOriginacion,
) {
  return obtenerServicio(deps).obtenerFichaOperacion(usuario, operacionId);
}

export async function crearOriginador(
  usuario: UsuarioAcceso | null | undefined,
  input: EntradaCrearOriginador,
  ipAddress?: string | null,
  deps?: DependenciasOriginacion,
) {
  return obtenerServicio(deps).crearOriginador(usuario, input, ipAddress);
}

export async function crearOperacion(
  usuario: UsuarioAcceso | null | undefined,
  input: EntradaCrearOperacion,
  ipAddress?: string | null,
  deps?: DependenciasOriginacion,
) {
  return obtenerServicio(deps).crearOperacion(usuario, input, ipAddress);
}

export async function actualizarResumenOperacion(
  usuario: UsuarioAcceso | null | undefined,
  operacionId: string,
  input: EntradaActualizarResumen,
  ipAddress?: string | null,
  deps?: DependenciasOriginacion,
) {
  return obtenerServicio(deps).actualizarResumenOperacion(usuario, operacionId, input, ipAddress);
}

export async function subirDocumentoItemSolicitud(
  usuario: UsuarioAcceso | null | undefined,
  itemId: string,
  archivo: ArchivoSubidaInput,
  ipAddress?: string | null,
  deps?: DependenciasOriginacion,
) {
  return obtenerServicio(deps).subirDocumentoItemSolicitud(usuario, itemId, archivo, ipAddress);
}

export async function revisarItemSolicitud(
  usuario: UsuarioAcceso | null | undefined,
  itemId: string,
  input: EntradaRevisarItem,
  ipAddress?: string | null,
  deps?: DependenciasOriginacion,
) {
  return obtenerServicio(deps).revisarItemSolicitud(usuario, itemId, input, ipAddress);
}

export async function guardarEvaluacionOperacion(
  usuario: UsuarioAcceso | null | undefined,
  operacionId: string,
  input: EntradaGuardarEvaluacion,
  ipAddress?: string | null,
  deps?: DependenciasOriginacion,
) {
  return obtenerServicio(deps).guardarEvaluacionOperacion(usuario, operacionId, input, ipAddress);
}

export async function subirArchivoEvaluacion(
  usuario: UsuarioAcceso | null | undefined,
  operacionId: string,
  categoria: unknown,
  archivo: ArchivoSubidaInput,
  ipAddress?: string | null,
  deps?: DependenciasOriginacion,
) {
  return obtenerServicio(deps).subirArchivoEvaluacion(
    usuario,
    operacionId,
    categoria,
    archivo,
    ipAddress,
  );
}

export async function enviarOperacionAComite(
  usuario: UsuarioAcceso | null | undefined,
  operacionId: string,
  ipAddress?: string | null,
  deps?: DependenciasOriginacion,
) {
  return obtenerServicio(deps).enviarOperacionAComite(usuario, operacionId, ipAddress);
}

export async function descargarDocumentoOperacion(
  usuario: UsuarioAcceso | null | undefined,
  documentoId: string,
  ipAddress?: string | null,
  deps?: DependenciasOriginacion,
) {
  return obtenerServicio(deps).descargarDocumentoOperacion(usuario, documentoId, ipAddress);
}
