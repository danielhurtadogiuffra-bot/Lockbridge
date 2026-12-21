import { NextResponse } from "next/server";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { crearOperacion } from "@/server/originacion";
import { obtenerIpSolicitud, responderErrorOriginacion } from "@/server/originacion/http";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const usuario = await obtenerUsuarioActual();
    const body = await request.json();
    const creada = await crearOperacion(usuario, body, obtenerIpSolicitud(request));
    return NextResponse.json(creada, { status: 201 });
  } catch (error) {
    return responderErrorOriginacion(error);
  }
}
