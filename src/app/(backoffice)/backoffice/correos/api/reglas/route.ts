import { NextResponse } from "next/server";
import { puede } from "@/lib/acceso";
import { validarActualizacionReglaInput } from "@/lib/correo";
import { obtenerUsuarioDesdeHeaders } from "@/server/auth/session";
import { obtenerIpSolicitudCorreo, responderErrorCorreo, servicioCorreo } from "@/server/correo";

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
        { error: "No tienes permisos para modificar reglas de correo." },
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

    const entrada = validarActualizacionReglaInput(body);
    const resultado = await servicioCorreo.actualizarEstadoRegla({
      actor: usuario,
      plantilla: entrada.plantilla,
      activa: entrada.activa,
      ipAddress: obtenerIpSolicitudCorreo(request),
    });

    return NextResponse.json(
      { ok: true, ...resultado },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return responderErrorCorreo(error);
  }
}
