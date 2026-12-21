import { NextResponse } from "next/server";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { subirArchivoEvaluacion } from "@/server/originacion";
import {
  leerArchivoMultipart,
  obtenerIpSolicitud,
  responderErrorOriginacion,
} from "@/server/originacion/http";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ operacionId: string }> },
) {
  try {
    const usuario = await obtenerUsuarioActual();
    const { operacionId } = await context.params;
    const formData = await request.formData();
    const categoria = formData.get("categoria");
    const archivo = await leerArchivoMultipart(formData);
    const creado = await subirArchivoEvaluacion(
      usuario,
      operacionId,
      categoria,
      archivo,
      obtenerIpSolicitud(request),
    );
    return NextResponse.json(creado, { status: 201 });
  } catch (error) {
    return responderErrorOriginacion(error);
  }
}
