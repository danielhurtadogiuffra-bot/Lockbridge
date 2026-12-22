import { NextResponse } from "next/server";
import { puede } from "@/lib/acceso";
import { obtenerUsuarioDesdeHeaders } from "@/server/auth/session";
import {
  CABECERAS_PRIVADAS_CUMPLIMIENTO,
  obtenerIpSolicitudCumplimiento,
  responderErrorCumplimiento,
  servicioCumplimiento,
} from "@/server/cumplimiento";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ revisionId: string }> }) {
  try {
    const usuario = await obtenerUsuarioDesdeHeaders(request.headers);
    if (!usuario) {
      return NextResponse.json(
        { error: "Debes iniciar sesión para continuar." },
        { status: 401, headers: CABECERAS_PRIVADAS_CUMPLIMIENTO },
      );
    }
    if (
      !puede(usuario, "portal:backoffice") ||
      (usuario.rol !== "ADMIN" && usuario.rol !== "BACKOFFICE")
    ) {
      return NextResponse.json(
        { error: "No tienes permisos para decidir expedientes de cumplimiento." },
        { status: 403, headers: CABECERAS_PRIVADAS_CUMPLIMIENTO },
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "El cuerpo de la solicitud debe ser JSON válido." },
        { status: 400, headers: CABECERAS_PRIVADAS_CUMPLIMIENTO },
      );
    }

    const { revisionId } = await context.params;
    const datos = await servicioCumplimiento.decidirRevision({
      actor: usuario,
      revisionId,
      payload: body,
      ipAddress: obtenerIpSolicitudCumplimiento(request),
    });

    return NextResponse.json(
      { ok: true, datos },
      { status: 200, headers: CABECERAS_PRIVADAS_CUMPLIMIENTO },
    );
  } catch (error) {
    return responderErrorCumplimiento(error);
  }
}
