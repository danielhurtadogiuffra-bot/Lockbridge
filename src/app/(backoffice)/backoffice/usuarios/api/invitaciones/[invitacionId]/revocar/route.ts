import { NextResponse } from "next/server";
import { requiereSegundoFactor } from "@/lib/acceso";
import { obtenerUsuarioDesdeHeaders } from "@/server/auth/session";
import { obtenerIpSolicitud, responderErrorUsuario, servicioUsuarios } from "@/server/usuarios";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{
    invitacionId: string;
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
        { error: "Solo un administrador puede revocar invitaciones." },
        { status: 403 },
      );
    }

    const { invitacionId } = await context.params;

    await servicioUsuarios.revocarInvitacion({
      actor: usuario,
      invitacionId,
      ipAddress: obtenerIpSolicitud(request),
    });

    return NextResponse.json(
      { ok: true, invitacionId },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return responderErrorUsuario(error);
  }
}
