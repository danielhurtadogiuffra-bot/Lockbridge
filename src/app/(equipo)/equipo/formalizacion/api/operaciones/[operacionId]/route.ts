import { NextResponse } from "next/server";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { obtenerVistaFormalizacionOperacion } from "@/server/formalizacion";
import { responderErrorFormalizacion } from "@/server/formalizacion/http";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ operacionId: string }> },
) {
  try {
    const usuario = await obtenerUsuarioActual();
    const { operacionId } = await context.params;
    const vista = await obtenerVistaFormalizacionOperacion(usuario, operacionId);
    return NextResponse.json(vista, { status: 200 });
  } catch (error) {
    return responderErrorFormalizacion(error);
  }
}
