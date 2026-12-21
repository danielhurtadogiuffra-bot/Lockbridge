import { NextResponse } from "next/server";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { revisarItemSolicitud } from "@/server/originacion";
import { obtenerIpSolicitud, responderErrorOriginacion } from "@/server/originacion/http";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ itemId: string }> }) {
  try {
    const usuario = await obtenerUsuarioActual();
    const { itemId } = await context.params;
    const body = await request.json();
    const item = await revisarItemSolicitud(usuario, itemId, body, obtenerIpSolicitud(request));
    return NextResponse.json(item, { status: 200 });
  } catch (error) {
    return responderErrorOriginacion(error);
  }
}
