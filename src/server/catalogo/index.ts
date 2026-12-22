import { obtenerAlmacenamientoArchivos } from "../../integrations/almacenamiento";
import type { UsuarioAcceso } from "../../lib/acceso";
import type { EntradaGuardarFichaPublica } from "../../lib/catalogo";
import { RepositorioCatalogoPrisma } from "./repositorio-prisma";
import { crearServicioCatalogo, type ServicioCatalogo } from "./servicio";
import type {
  CatalogoInversionistaDTO,
  DependenciasCatalogo,
  FichaInversionistaResultadoDTO,
  FichaPublicaBackofficeDTO,
  ResultadoDescargaDocumentoCatalogo,
} from "./types";

export * from "./types";
export { crearServicioCatalogo, type ServicioCatalogo } from "./servicio";
export { RepositorioCatalogoPrisma } from "./repositorio-prisma";

function obtenerServicioPorDefecto(deps?: DependenciasCatalogo): ServicioCatalogo {
  if (deps) {
    return crearServicioCatalogo(deps);
  }
  return crearServicioCatalogo({
    repositorio: new RepositorioCatalogoPrisma(),
    almacenamiento: obtenerAlmacenamientoArchivos(),
  });
}

export async function listarCatalogoInversionista(
  usuario: UsuarioAcceso | null | undefined,
  deps?: DependenciasCatalogo,
): Promise<CatalogoInversionistaDTO> {
  return obtenerServicioPorDefecto(deps).listarCatalogoInversionista(usuario);
}

export async function obtenerFichaInversionista(
  usuario: UsuarioAcceso | null | undefined,
  codigo: string,
  deps?: DependenciasCatalogo,
): Promise<FichaInversionistaResultadoDTO> {
  return obtenerServicioPorDefecto(deps).obtenerFichaInversionista(usuario, codigo);
}

export async function descargarDocumentoCatalogo(
  usuario: UsuarioAcceso | null | undefined,
  codigoFondo: string,
  documentoId: string,
  ipAddress?: string | null,
  deps?: DependenciasCatalogo,
): Promise<ResultadoDescargaDocumentoCatalogo> {
  return obtenerServicioPorDefecto(deps).descargarDocumentoCatalogo(
    usuario,
    codigoFondo,
    documentoId,
    ipAddress,
  );
}

export async function obtenerFichaPublicaBackoffice(
  usuario: UsuarioAcceso | null | undefined,
  fondoId: string,
  deps?: DependenciasCatalogo,
): Promise<FichaPublicaBackofficeDTO> {
  return obtenerServicioPorDefecto(deps).obtenerFichaPublicaBackoffice(usuario, fondoId);
}

export async function guardarFichaPublicaFondo(
  usuario: UsuarioAcceso | null | undefined,
  fondoId: string,
  entrada: EntradaGuardarFichaPublica,
  ipAddress?: string | null,
  deps?: DependenciasCatalogo,
): Promise<FichaPublicaBackofficeDTO> {
  return obtenerServicioPorDefecto(deps).guardarFichaPublicaFondo(
    usuario,
    fondoId,
    entrada,
    ipAddress,
  );
}
