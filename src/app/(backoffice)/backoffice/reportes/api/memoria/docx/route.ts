import { obtenerUsuarioDesdeHeaders } from "@/server/auth/session";
import {
  generarDescargaMemoriaDocx,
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

    const resultado = await generarDescargaMemoriaDocx(
      usuario,
      fondoId,
      anio,
      obtenerIpSolicitud(request),
    );

    return responderDescargaReporte(resultado);
  } catch (error) {
    return responderErrorReporte(error);
  }
}
