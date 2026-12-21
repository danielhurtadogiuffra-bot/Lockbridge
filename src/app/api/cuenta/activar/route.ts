import { NextResponse } from "next/server";
import { portalPrincipalPorRol } from "@/lib/acceso";
import { obtenerIpSolicitud, responderErrorUsuario, servicioUsuarios } from "@/server/usuarios";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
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
    const token = typeof datos.token === "string" ? datos.token : "";
    const password = typeof datos.password === "string" ? datos.password : "";

    const resultado = await servicioUsuarios.activarInvitacion({
      token,
      password,
      ipAddress: obtenerIpSolicitud(request),
    });

    return NextResponse.json(
      {
        ok: true,
        ...resultado,
        destinoPrincipal: portalPrincipalPorRol(resultado.rol),
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return responderErrorUsuario(error);
  }
}
