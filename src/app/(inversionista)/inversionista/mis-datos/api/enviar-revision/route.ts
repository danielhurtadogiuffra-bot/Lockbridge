import { NextResponse } from "next/server";
import { puede } from "@/lib/acceso";
import { obtenerUsuarioDesdeHeaders } from "@/server/auth/session";
import {
  obtenerIpSolicitudRegistro,
  responderErrorRegistro,
  servicioRegistro,
} from "@/server/registro";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const usuario = await obtenerUsuarioDesdeHeaders(request.headers);
    if (!usuario) {
      return NextResponse.json({ error: "Debes iniciar sesión para continuar." }, { status: 401 });
    }
    if (!puede(usuario, "portal:inversionista")) {
      return NextResponse.json(
        { error: "No tienes permisos para enviar el alta a revisión." },
        { status: 403 },
      );
    }

    const datos = await servicioRegistro.enviarAltaARevision({
      actor: usuario,
      ipAddress: obtenerIpSolicitudRegistro(request),
    });

    return NextResponse.json(
      { ok: true, datos },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return responderErrorRegistro(error);
  }
}
