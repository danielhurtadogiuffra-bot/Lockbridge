import { obtenerUsuarioActual } from "@/server/auth/session";
import { descargarActaComite } from "@/server/comite";
import { obtenerIpSolicitudComite, responderErrorComite } from "@/server/comite/http";
import { responderDescargaArchivo } from "@/server/documentos/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ actaId: string }> }) {
  try {
    const usuario = await obtenerUsuarioActual();
    const { actaId } = await context.params;
    const resultado = await descargarActaComite(usuario, actaId, obtenerIpSolicitudComite(request));
    return responderDescargaArchivo(resultado);
  } catch (error) {
    return responderErrorComite(error);
  }
}
