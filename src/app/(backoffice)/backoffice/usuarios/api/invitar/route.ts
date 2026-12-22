import { NextResponse } from "next/server";
import { debeConfigurarSegundoFactor } from "@/lib/acceso";
import { obtenerUsuarioDesdeHeaders } from "@/server/auth/session";
import {
  obtenerIpSolicitud,
  resolverBaseUrlSolicitud,
  responderErrorUsuario,
  servicioUsuarios,
} from "@/server/usuarios";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const usuario = await obtenerUsuarioDesdeHeaders(request.headers);
    if (!usuario) {
      return NextResponse.json({ error: "Debes iniciar sesión para continuar." }, { status: 401 });
    }
    if (
      usuario.rol !== "ADMIN" ||
      usuario.requiereCambioClave ||
      debeConfigurarSegundoFactor(usuario)
    ) {
      return NextResponse.json(
        { error: "Solo un administrador puede invitar usuarios." },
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

    const datos = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
    const resultado = await servicioUsuarios.invitarUsuario({
      actor: usuario,
      email: typeof datos.email === "string" ? datos.email : "",
      nombre: typeof datos.nombre === "string" ? datos.nombre : "",
      rol: (typeof datos.rol === "string" ? datos.rol : "") as never,
      fondosIds: Array.isArray(datos.fondosIds)
        ? datos.fondosIds.filter((item): item is string => typeof item === "string")
        : [],
      participeId: typeof datos.participeId === "string" ? datos.participeId : null,
      originadorId: typeof datos.originadorId === "string" ? datos.originadorId : null,
      baseUrl: resolverBaseUrlSolicitud(request),
      ipAddress: obtenerIpSolicitud(request),
    });

    return NextResponse.json(resultado, {
      status: 201,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return responderErrorUsuario(error);
  }
}
