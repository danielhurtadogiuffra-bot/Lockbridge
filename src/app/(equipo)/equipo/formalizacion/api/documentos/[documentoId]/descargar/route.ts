import { obtenerUsuarioActual } from "@/server/auth/session";
import { responderDescargaArchivo } from "@/server/documentos/http";
import { descargarDocumentoFormalizacion } from "@/server/formalizacion";
import {
  obtenerIpSolicitudFormalizacion,
  responderErrorFormalizacion,
} from "@/server/formalizacion/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ documentoId: string }> }) {
  try {
    const usuario = await obtenerUsuarioActual();
    const { documentoId } = await context.params;
    const archivo = await descargarDocumentoFormalizacion(
      usuario,
      documentoId,
      obtenerIpSolicitudFormalizacion(request),
    );
    return responderDescargaArchivo(archivo);
  } catch (error) {
    return responderErrorFormalizacion(error);
  }
}
