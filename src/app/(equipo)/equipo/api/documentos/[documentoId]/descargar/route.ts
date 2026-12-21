import { obtenerUsuarioActual } from "@/server/auth/session";
import { responderDescargaArchivo } from "@/server/documentos/http";
import { descargarDocumentoOperacion } from "@/server/originacion";
import { obtenerIpSolicitud, responderErrorOriginacion } from "@/server/originacion/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ documentoId: string }> }) {
  try {
    const usuario = await obtenerUsuarioActual();
    const { documentoId } = await context.params;
    const resultado = await descargarDocumentoOperacion(
      usuario,
      documentoId,
      obtenerIpSolicitud(request),
    );
    return responderDescargaArchivo(resultado);
  } catch (error) {
    return responderErrorOriginacion(error);
  }
}
