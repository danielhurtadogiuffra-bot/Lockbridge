import { obtenerUsuarioDesdeHeaders } from "@/server/auth/session";
import {
  obtenerIpSolicitud,
  responderArchivoCorrida,
  responderErrorAbonos,
  servicioAbonos,
} from "@/server/abonos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ corridaId: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  try {
    const usuario = await obtenerUsuarioDesdeHeaders(request.headers);
    const { corridaId } = await context.params;
    const resultado = await servicioAbonos.descargarArchivoCorrida(
      usuario,
      corridaId,
      obtenerIpSolicitud(request),
    );
    return responderArchivoCorrida(resultado);
  } catch (error) {
    return responderErrorAbonos(error);
  }
}
