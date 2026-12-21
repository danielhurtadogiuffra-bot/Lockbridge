import { NextResponse } from "next/server";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { subirPresentacionComite } from "@/server/comite";
import {
  leerPresentacionMultipart,
  obtenerIpSolicitudComite,
  responderErrorComite,
} from "@/server/comite/http";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ operacionId: string }> },
) {
  try {
    const usuario = await obtenerUsuarioActual();
    const { operacionId } = await context.params;
    const formData = await request.formData();
    const archivo = await leerPresentacionMultipart(formData);
    const vista = await subirPresentacionComite(usuario, operacionId, {
      ...archivo,
      ipAddress: obtenerIpSolicitudComite(request),
    });
    return NextResponse.json(vista, { status: 201 });
  } catch (error) {
    return responderErrorComite(error);
  }
}
