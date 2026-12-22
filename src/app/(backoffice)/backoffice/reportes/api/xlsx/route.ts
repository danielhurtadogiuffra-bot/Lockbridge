import { obtenerUsuarioDesdeHeaders } from "@/server/auth/session";
import {
  generarDescargaXlsx,
  obtenerIpSolicitud,
  responderDescargaReporte,
  responderErrorReporte,
} from "@/server/reportes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const usuario = await obtenerUsuarioDesdeHeaders(request.headers);
    const { searchParams } = new URL(request.url);
    const fondoId = searchParams.get("fondoId") ?? "";
    const anio = searchParams.get("anio");
    const tipo = searchParams.get("tipo");

    const resultado = await generarDescargaXlsx(
      usuario,
      fondoId,
      anio,
      tipo,
      obtenerIpSolicitud(request),
    );

    return responderDescargaReporte(resultado);
  } catch (error) {
    return responderErrorReporte(error);
  }
}
