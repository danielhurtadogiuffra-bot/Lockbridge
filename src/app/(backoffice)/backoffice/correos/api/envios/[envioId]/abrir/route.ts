import { NextResponse } from "next/server";
import { puede } from "@/lib/acceso";
import { obtenerUsuarioDesdeHeaders } from "@/server/auth/session";
import { obtenerIpSolicitudCorreo, responderErrorCorreo, servicioCorreo } from "@/server/correo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{
    envioId: string;
  }>;
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const usuario = await obtenerUsuarioDesdeHeaders(request.headers);
    if (!usuario) {
      return NextResponse.json({ error: "Debes iniciar sesión para continuar." }, { status: 401 });
    }
    if (!puede(usuario, "portal:backoffice")) {
      return NextResponse.json(
        { error: "No tienes permisos para actualizar envíos simulados." },
        { status: 403 },
      );
    }

    const { envioId } = await context.params;
    const envio = await servicioCorreo.marcarEnvioAbiertoSimulado({
      actor: usuario,
      envioId,
      ipAddress: obtenerIpSolicitudCorreo(request),
    });

    return NextResponse.json(
      { ok: true, envio },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return responderErrorCorreo(error);
  }
}
