import { obtenerAlmacenamientoArchivos } from "../../integrations/almacenamiento";
import type { UsuarioAcceso } from "../../lib/acceso";
import { RepositorioDocumentosPrisma } from "./repositorio-prisma";
import { crearServicioDocumentos } from "./servicio";
import type {
  DependenciasDocumentos,
  DocumentoPublicoDTO,
  EntradaReemplazarDocumento,
  EntradaSubirDocumento,
  FiltrosAuditoria,
  FondoBasicoDTO,
  ResultadoAuditoriaDTO,
  ResultadoDescargaDocumento,
  ResultadoListaInversionistaDTO,
} from "./types";

export * from "./types";
export {
  ACEPTAR_ARCHIVOS_INPUT,
  MIME_POR_EXTENSION,
  TAMANO_MAXIMO_BYTES,
  TIPOS_MIME_PERMITIDOS,
  calcularSha256,
  construirContentDisposition,
  esTipoDocumento,
  normalizarCodigoDocumento,
  parsearFechaFiltro,
  sanitizarNombreArchivo,
  validarArchivoDocumento,
  validarNombreDocumento,
} from "./validacion";
export { crearServicioDocumentos, type ServicioDocumentos } from "./servicio";

function obtenerServicioPorDefecto(deps?: DependenciasDocumentos) {
  if (deps) {
    return crearServicioDocumentos(deps);
  }
  return crearServicioDocumentos({
    repositorio: new RepositorioDocumentosPrisma(),
    almacenamiento: obtenerAlmacenamientoArchivos(),
  });
}

export async function subirDocumento(
  usuario: UsuarioAcceso | null | undefined,
  input: EntradaSubirDocumento,
  deps?: DependenciasDocumentos,
): Promise<DocumentoPublicoDTO> {
  return obtenerServicioPorDefecto(deps).subirDocumento(usuario, input);
}

export async function reemplazarDocumento(
  usuario: UsuarioAcceso | null | undefined,
  documentoId: string,
  input: EntradaReemplazarDocumento,
  deps?: DependenciasDocumentos,
): Promise<DocumentoPublicoDTO> {
  return obtenerServicioPorDefecto(deps).reemplazarDocumento(usuario, documentoId, input);
}

export async function cambiarVisibilidadDocumento(
  usuario: UsuarioAcceso | null | undefined,
  documentoId: string,
  visible: boolean,
  ipAddress?: string | null,
  deps?: DependenciasDocumentos,
): Promise<DocumentoPublicoDTO> {
  return obtenerServicioPorDefecto(deps).cambiarVisibilidadDocumento(
    usuario,
    documentoId,
    visible,
    ipAddress,
  );
}

export async function descargarDocumento(
  usuario: UsuarioAcceso | null | undefined,
  documentoId: string,
  fondosSuscritosIds?: readonly string[],
  ipAddress?: string | null,
  deps?: DependenciasDocumentos,
): Promise<ResultadoDescargaDocumento> {
  return obtenerServicioPorDefecto(deps).descargarDocumento(
    usuario,
    documentoId,
    fondosSuscritosIds,
    ipAddress,
  );
}

export async function listarFondosBackoffice(
  usuario: UsuarioAcceso | null | undefined,
  deps?: DependenciasDocumentos,
): Promise<FondoBasicoDTO[]> {
  return obtenerServicioPorDefecto(deps).listarFondosBackoffice(usuario);
}

export async function listarDocumentosBackoffice(
  usuario: UsuarioAcceso | null | undefined,
  fondoId?: string,
  deps?: DependenciasDocumentos,
): Promise<DocumentoPublicoDTO[]> {
  return obtenerServicioPorDefecto(deps).listarDocumentosBackoffice(usuario, fondoId);
}

export async function listarDocumentosInversionista(
  usuario: UsuarioAcceso | null | undefined,
  deps?: DependenciasDocumentos,
): Promise<ResultadoListaInversionistaDTO> {
  return obtenerServicioPorDefecto(deps).listarDocumentosInversionista(usuario);
}

export async function listarRegistrosAuditoria(
  usuario: UsuarioAcceso | null | undefined,
  filtros: FiltrosAuditoria = {},
  deps?: DependenciasDocumentos,
): Promise<ResultadoAuditoriaDTO> {
  return obtenerServicioPorDefecto(deps).listarRegistrosAuditoria(usuario, filtros);
}
