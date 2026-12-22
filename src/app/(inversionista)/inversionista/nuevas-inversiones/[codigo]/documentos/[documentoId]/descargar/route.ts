import { obtenerUsuarioActual } from "@/server/auth/session";
import { descargarDocumentoCatalogo } from "@/server/catalogo";
import {
  obtenerIpSolicitudCatalogo,
  responderDescargaDocumentoCatalogo,
  responderErrorCatalogo,
} from "@/server/catalogo/http";

interface RouteContext {
  params: Promise<{ codigo: string; documentoId: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  try {
    const usuario = await obtenerUsuarioActual();
    const { codigo, documentoId } = await context.params;
    const resultado = await descargarDocumentoCatalogo(
      usuario,
      codigo,
      documentoId,
      obtenerIpSolicitudCatalogo(request),
    );
    return responderDescargaDocumentoCatalogo(resultado);
  } catch (error) {
    return responderErrorCatalogo(error);
  }
}
