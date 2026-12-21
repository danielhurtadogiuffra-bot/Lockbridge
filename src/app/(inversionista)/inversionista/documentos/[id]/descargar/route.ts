import { obtenerUsuarioActual } from "@/server/auth/session";
import { descargarDocumento } from "@/server/documentos";
import {
  obtenerIpSolicitud,
  responderDescargaArchivo,
  responderErrorDocumento,
} from "@/server/documentos/http";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  try {
    const usuario = await obtenerUsuarioActual();
    const { id } = await context.params;

    const resultado = await descargarDocumento(usuario, id, undefined, obtenerIpSolicitud(request));

    return responderDescargaArchivo(resultado);
  } catch (error) {
    return responderErrorDocumento(error);
  }
}
