import { NextResponse } from "next/server";
import { requiereSegundoFactor } from "@/lib/acceso";
import { obtenerUsuarioDesdeHeaders } from "@/server/auth/session";
import { obtenerIpSolicitud, responderErrorUsuario, servicioUsuarios } from "@/server/usuarios";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{
    usuarioId: string;
  }>;
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const usuario = await obtenerUsuarioDesdeHeaders(request.headers);
    if (!usuario) {
      return NextResponse.json({ error: "Debes iniciar sesión para continuar." }, { status: 401 });
    }
    if (
      usuario.rol !== "ADMIN" ||
      usuario.requiereCambioClave ||
      (requiereSegundoFactor(usuario.rol) && !usuario.twoFactorEnabled)
    ) {
      return NextResponse.json(
        { error: "Solo un administrador puede vincular partícipes." },
        { status: 403 },
      );
    }

    const { usuarioId } = await context.params;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "El cuerpo de la solicitud debe ser JSON válido." },
        { status: 400 },
      );
    }

    const datos = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
    const participeId =
      typeof datos.participeId === "string" && datos.participeId.trim()
        ? datos.participeId.trim()
        : null;

    const resultado = await servicioUsuarios.vincularParticipeAUsuario({
      actor: usuario,
      usuarioId,
      participeId,
      ipAddress: obtenerIpSolicitud(request),
    });

    return NextResponse.json(
      { ok: true, ...resultado },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return responderErrorUsuario(error);
  }
}
