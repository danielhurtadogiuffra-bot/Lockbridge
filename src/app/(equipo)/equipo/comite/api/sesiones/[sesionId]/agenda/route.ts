import { NextResponse } from "next/server";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { agregarOperacionASesion } from "@/server/comite";
import { obtenerIpSolicitudComite, responderErrorComite } from "@/server/comite/http";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ sesionId: string }> }) {
  try {
    const usuario = await obtenerUsuarioActual();
    const { sesionId } = await context.params;
    const body = (await request.json().catch(() => ({}))) as {
      operacionId?: string;
    };
    const sesion = await agregarOperacionASesion(
      usuario,
      sesionId,
      body.operacionId ?? "",
      obtenerIpSolicitudComite(request),
    );
    return NextResponse.json(sesion, { status: 200 });
  } catch (error) {
    return responderErrorComite(error);
  }
}
