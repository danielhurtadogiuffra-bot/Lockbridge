import { NextResponse } from "next/server";
import { puede } from "@/lib/acceso";
import { validarEnvioPruebaInput } from "@/lib/correo";
import { obtenerUsuarioDesdeHeaders } from "@/server/auth/session";
import {
  obtenerIpSolicitudCorreo,
  resolverUrlBaseCorreo,
  responderErrorCorreo,
  servicioCorreo,
} from "@/server/correo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const usuario = await obtenerUsuarioDesdeHeaders(request.headers);
    if (!usuario) {
      return NextResponse.json({ error: "Debes iniciar sesión para continuar." }, { status: 401 });
    }
    if (!puede(usuario, "portal:backoffice")) {
      return NextResponse.json(
        { error: "No tienes permisos para enviar correos de prueba." },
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

    const entrada = validarEnvioPruebaInput(body);
    const resultado = await servicioCorreo.enviarCorreoPrueba({
      actor: usuario,
      plantilla: entrada.plantilla,
      destinatario: entrada.destinatario,
      urlBase: resolverUrlBaseCorreo(request),
      ipAddress: obtenerIpSolicitudCorreo(request),
    });

    return NextResponse.json(resultado, {
      status: resultado.estado === "ENVIADO" ? 201 : 502,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return responderErrorCorreo(error);
  }
}
