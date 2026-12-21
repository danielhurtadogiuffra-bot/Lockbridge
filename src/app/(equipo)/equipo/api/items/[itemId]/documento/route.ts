import { NextResponse } from "next/server";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { subirDocumentoItemSolicitud } from "@/server/originacion";
import {
  leerArchivoMultipart,
  obtenerIpSolicitud,
  responderErrorOriginacion,
} from "@/server/originacion/http";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ itemId: string }> }) {
  try {
    const usuario = await obtenerUsuarioActual();
    const { itemId } = await context.params;
    const formData = await request.formData();
    const archivo = await leerArchivoMultipart(formData);
    const item = await subirDocumentoItemSolicitud(
      usuario,
      itemId,
      archivo,
      obtenerIpSolicitud(request),
    );
    return NextResponse.json(item, { status: 200 });
  } catch (error) {
    return responderErrorOriginacion(error);
  }
}
