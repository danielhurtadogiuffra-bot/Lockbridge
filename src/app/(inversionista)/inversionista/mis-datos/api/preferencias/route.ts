import { NextResponse } from "next/server";
import { puede } from "@/lib/acceso";
import { obtenerUsuarioDesdeHeaders } from "@/server/auth/session";
import { obtenerIpSolicitudCorreo, responderErrorCorreo, servicioCorreo } from "@/server/correo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const usuario = await obtenerUsuarioDesdeHeaders(request.headers);
    if (!usuario) {
      return NextResponse.json({ error: "Debes iniciar sesión para continuar." }, { status: 401 });
    }
    if (!puede(usuario, "portal:inversionista")) {
      return NextResponse.json(
        { error: "No tienes permisos para consultar preferencias de correo." },
        { status: 403 },
      );
    }

    const datos = await servicioCorreo.obtenerPreferenciasParticipePorUsuario(usuario.id);
    if (!datos) {
      return NextResponse.json(
        { error: "Tu usuario aún no está vinculado a una ficha de partícipe." },
        { status: 404 },
      );
    }

    return NextResponse.json(datos, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return responderErrorCorreo(error);
  }
}

export async function PUT(request: Request) {
  try {
    const usuario = await obtenerUsuarioDesdeHeaders(request.headers);
    if (!usuario) {
      return NextResponse.json({ error: "Debes iniciar sesión para continuar." }, { status: 401 });
    }
    if (!puede(usuario, "portal:inversionista")) {
      return NextResponse.json(
        { error: "No tienes permisos para actualizar preferencias de correo." },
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

    const preferencias = await servicioCorreo.guardarPreferenciasParticipe({
      actor: usuario,
      preferencias: body,
      ipAddress: obtenerIpSolicitudCorreo(request),
    });

    return NextResponse.json(
      { ok: true, preferencias },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return responderErrorCorreo(error);
  }
}
