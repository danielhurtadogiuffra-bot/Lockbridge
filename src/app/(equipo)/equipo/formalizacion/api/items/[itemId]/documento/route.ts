import { NextResponse } from "next/server";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { subirDocumentoItemFormalizacion } from "@/server/formalizacion";
import {
  leerDocumentoItemMultipart,
  obtenerIpSolicitudFormalizacion,
  responderErrorFormalizacion,
} from "@/server/formalizacion/http";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ itemId: string }> }) {
  try {
    const usuario = await obtenerUsuarioActual();
    const { itemId } = await context.params;
    const formData = await request.formData();
    const archivo = await leerDocumentoItemMultipart(formData);
    const vista = await subirDocumentoItemFormalizacion(usuario, itemId, {
      ...archivo,
      ipAddress: obtenerIpSolicitudFormalizacion(request),
    });
    return NextResponse.json(vista, { status: 201 });
  } catch (error) {
    return responderErrorFormalizacion(error);
  }
}
