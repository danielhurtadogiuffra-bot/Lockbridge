import { NextResponse } from "next/server";
import { puede } from "@/lib/acceso";
import { obtenerUsuarioDesdeHeaders } from "@/server/auth/session";
import {
  CABECERAS_PRIVADAS_SUSCRIPCION,
  obtenerIpSolicitudSuscripcion,
  responderErrorSuscripcion,
  servicioSuscripcion,
} from "@/server/suscripcion";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const usuario = await obtenerUsuarioDesdeHeaders(request.headers);
    if (!usuario) {
      return NextResponse.json(
        { error: "Debes iniciar sesión para continuar." },
        { status: 401, headers: CABECERAS_PRIVADAS_SUSCRIPCION },
      );
    }
    if (!puede(usuario, "portal:inversionista")) {
      return NextResponse.json(
        { error: "No tienes permisos para acceder a esta sección." },
        { status: 403, headers: CABECERAS_PRIVADAS_SUSCRIPCION },
      );
    }

    const resumen = await servicioSuscripcion.obtenerResumenPortalSuscripcion(usuario);
    return NextResponse.json(
      { ok: true, datos: resumen },
      { status: 200, headers: CABECERAS_PRIVADAS_SUSCRIPCION },
    );
  } catch (error) {
    return responderErrorSuscripcion(error);
  }
}

export async function POST(request: Request) {
  try {
    const usuario = await obtenerUsuarioDesdeHeaders(request.headers);
    if (!usuario) {
      return NextResponse.json(
        { error: "Debes iniciar sesión para continuar." },
        { status: 401, headers: CABECERAS_PRIVADAS_SUSCRIPCION },
      );
    }
    if (!puede(usuario, "portal:inversionista")) {
      return NextResponse.json(
        { error: "No tienes permisos para crear solicitudes de suscripción." },
        { status: 403, headers: CABECERAS_PRIVADAS_SUSCRIPCION },
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Envía los datos de suscripción en formato JSON válido." },
        { status: 400, headers: CABECERAS_PRIVADAS_SUSCRIPCION },
      );
    }

    const payload = (body ?? {}) as Record<string, unknown>;
    const detalle = await servicioSuscripcion.crearSolicitudSuscripcion(usuario, {
      fondoCodigo: typeof payload.fondoCodigo === "string" ? payload.fondoCodigo : "",
      monto: payload.monto,
      moneda: typeof payload.moneda === "string" ? payload.moneda : null,
      ipAddress: obtenerIpSolicitudSuscripcion(request),
    });

    return NextResponse.json(
      { ok: true, datos: detalle },
      { status: 201, headers: CABECERAS_PRIVADAS_SUSCRIPCION },
    );
  } catch (error) {
    return responderErrorSuscripcion(error);
  }
}
