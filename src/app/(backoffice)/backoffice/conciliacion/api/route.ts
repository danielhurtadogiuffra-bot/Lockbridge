import { NextResponse } from "next/server";
import { puede } from "@/lib/acceso";
import type { EstadoConciliacionMovimiento } from "@/lib/conciliacion";
import { obtenerUsuarioDesdeHeaders } from "@/server/auth/session";
import {
  CABECERAS_PRIVADAS_CONCILIACION,
  responderErrorConciliacion,
  servicioConciliacion,
} from "@/server/conciliacion";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ESTADOS_VALIDOS = new Set<string>(["TODOS", "PENDIENTE", "CONCILIADO", "GASTO_BANCARIO"]);

export async function GET(request: Request) {
  try {
    const usuario = await obtenerUsuarioDesdeHeaders(request.headers);
    if (!usuario) {
      return NextResponse.json(
        { error: "Debes iniciar sesión para continuar." },
        { status: 401, headers: CABECERAS_PRIVADAS_CONCILIACION },
      );
    }
    if (
      !puede(usuario, "portal:backoffice") ||
      (usuario.rol !== "ADMIN" && usuario.rol !== "BACKOFFICE")
    ) {
      return NextResponse.json(
        { error: "No tienes permisos para acceder a conciliación bancaria." },
        { status: 403, headers: CABECERAS_PRIVADAS_CONCILIACION },
      );
    }

    const url = new URL(request.url);
    const fondoId = url.searchParams.get("fondoId")?.trim() || undefined;
    const cuentaId = url.searchParams.get("cuentaId")?.trim() || undefined;
    const estadoCrudo = url.searchParams.get("estado")?.trim().toUpperCase() || "TODOS";
    const estado = (ESTADOS_VALIDOS.has(estadoCrudo) ? estadoCrudo : "TODOS") as
      "TODOS" | EstadoConciliacionMovimiento;

    const panel = await servicioConciliacion.listarPanelConciliacion(usuario, {
      fondoId,
      cuentaId,
      estado,
    });

    return NextResponse.json(
      { ok: true, datos: panel },
      { status: 200, headers: CABECERAS_PRIVADAS_CONCILIACION },
    );
  } catch (error) {
    return responderErrorConciliacion(error);
  }
}
