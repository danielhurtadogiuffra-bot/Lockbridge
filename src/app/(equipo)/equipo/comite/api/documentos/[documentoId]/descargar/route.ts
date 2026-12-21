import { obtenerUsuarioActual } from "@/server/auth/session";
import { descargarDocumentoComite } from "@/server/comite";
import { obtenerIpSolicitudComite, responderErrorComite } from "@/server/comite/http";
import { responderDescargaArchivo } from "@/server/documentos/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ documentoId: string }> }) {
  try {
    const usuario = await obtenerUsuarioActual();
    const { documentoId } = await context.params;
    const resultado = await descargarDocumentoComite(
      usuario,
      documentoId,
      obtenerIpSolicitudComite(request),
    );
    // Siempre sirve con Content-Disposition: attachment y X-Content-Type-Options: nosniff,
    // y añade Content-Security-Policy: sandbox cuando el archivo es HTML.
    return responderDescargaArchivo(resultado);
  } catch (error) {
    return responderErrorComite(error);
  }
}
