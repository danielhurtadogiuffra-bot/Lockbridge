import { NextResponse } from "next/server";
import { puede } from "@/lib/acceso";
import { obtenerUsuarioDesdeHeaders } from "@/server/auth/session";
import {
  obtenerBaseUrlRegistro,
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
        { error: "No tienes permisos para reenviar la verificación." },
        { status: 403 },
      );
    }

    const resultado = await servicioRegistro.reenviarVerificacionCorreo({
      email: usuario.email,
      baseUrl: obtenerBaseUrlRegistro(request),
      ipAddress: obtenerIpSolicitudRegistro(request),
    });

    return NextResponse.json(resultado, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return responderErrorRegistro(error);
  }
}
