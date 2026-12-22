import { NextResponse } from "next/server";
import { puede } from "@/lib/acceso";
import type { DecisionCumplimiento } from "@/lib/cumplimiento";
import { obtenerUsuarioDesdeHeaders } from "@/server/auth/session";
import {
  CABECERAS_PRIVADAS_CUMPLIMIENTO,
  responderErrorCumplimiento,
  servicioCumplimiento,
} from "@/server/cumplimiento";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DECISIONES_VALIDAS = new Set<string>(["PENDIENTE", "OBSERVADO", "APROBADO", "RECHAZADO"]);

export async function GET(request: Request) {
  try {
    const usuario = await obtenerUsuarioDesdeHeaders(request.headers);
    if (!usuario) {
      return NextResponse.json(
        { error: "Debes iniciar sesión para continuar." },
        { status: 401, headers: CABECERAS_PRIVADAS_CUMPLIMIENTO },
      );
    }
    if (
      !puede(usuario, "portal:backoffice") ||
      (usuario.rol !== "ADMIN" && usuario.rol !== "BACKOFFICE")
    ) {
      return NextResponse.json(
        { error: "No tienes permisos para consultar la bandeja de cumplimiento." },
        { status: 403, headers: CABECERAS_PRIVADAS_CUMPLIMIENTO },
      );
    }

    const url = new URL(request.url);
    const rawDecision = url.searchParams.get("decision")?.trim().toUpperCase();
    const decision =
      rawDecision && DECISIONES_VALIDAS.has(rawDecision)
        ? (rawDecision as DecisionCumplimiento)
        : undefined;

    const datos = await servicioCumplimiento.listarBandeja({
      actor: usuario,
      decision,
    });

    return NextResponse.json(
      { ok: true, datos },
      { status: 200, headers: CABECERAS_PRIVADAS_CUMPLIMIENTO },
    );
  } catch (error) {
    return responderErrorCumplimiento(error);
  }
}
