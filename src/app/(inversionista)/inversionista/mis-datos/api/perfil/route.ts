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

export async function PUT(request: Request) {
  try {
    const usuario = await obtenerUsuarioDesdeHeaders(request.headers);
    if (!usuario) {
      return NextResponse.json({ error: "Debes iniciar sesión para continuar." }, { status: 401 });
    }
    if (!puede(usuario, "portal:inversionista")) {
      return NextResponse.json(
        { error: "No tienes permisos para actualizar este perfil." },
        { status: 403 },
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "El cuerpo de la solicitud debe ser JSON válido." },
        { status: 400 },
      );
    }

    const datos = await servicioRegistro.guardarPerfilInversionista({
      actor: usuario,
      payload: body,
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
