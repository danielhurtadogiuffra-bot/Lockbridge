import { NextResponse } from "next/server";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { emitirVotoComite } from "@/server/comite";
import { obtenerIpSolicitudComite, responderErrorComite } from "@/server/comite/http";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ operacionId: string }> },
) {
  try {
    const usuario = await obtenerUsuarioActual();
    const { operacionId } = await context.params;
    const body = (await request.json().catch(() => ({}))) as {
      sesionId?: string;
      decision?: string;
      condicion?: string | null;
    };
    const vista = await emitirVotoComite(usuario, operacionId, {
      sesionId: body.sesionId,
      decision: body.decision ?? "",
      condicion: body.condicion ?? null,
      ipAddress: obtenerIpSolicitudComite(request),
    });
    return NextResponse.json(vista, { status: 200 });
  } catch (error) {
    return responderErrorComite(error);
  }
}
