import { NextResponse } from "next/server";
import { portalPrincipalPorRol, requiereSegundoFactor } from "@/lib/acceso";
import { obtenerUsuarioDesdeHeaders } from "@/server/auth/session";
import { obtenerIpSolicitud, responderErrorUsuario, servicioUsuarios } from "@/server/usuarios";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const usuario = await obtenerUsuarioDesdeHeaders(request.headers);
    if (!usuario) {
      return NextResponse.json(
        { error: "Debes iniciar sesión para cambiar tu contraseña." },
        { status: 401, headers: { "Cache-Control": "no-store" } },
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

    const datos = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
    const claveActual = typeof datos.claveActual === "string" ? datos.claveActual : "";
    const claveNueva = typeof datos.claveNueva === "string" ? datos.claveNueva : "";

    await servicioUsuarios.cambiarClaveTemporal({
      usuarioId: usuario.id,
      claveActual,
      claveNueva,
      ipAddress: obtenerIpSolicitud(request),
    });

    return NextResponse.json(
      {
        ok: true,
        requiereConfigurar2fa: requiereSegundoFactor(usuario.rol) && !usuario.twoFactorEnabled,
        destinoPrincipal: portalPrincipalPorRol(usuario.rol),
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return responderErrorUsuario(error);
  }
}
