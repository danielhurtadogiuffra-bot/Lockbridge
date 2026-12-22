import { NextResponse } from "next/server";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { crearSesionComite, listarPanelSesionesComite } from "@/server/comite";
import { obtenerIpSolicitudComite, responderErrorComite } from "@/server/comite/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const usuario = await obtenerUsuarioActual();
    const { searchParams } = new URL(request.url);
    const fondoId = searchParams.get("fondo");
    const panel = await listarPanelSesionesComite(usuario, fondoId);
    return NextResponse.json(panel, { status: 200 });
  } catch (error) {
    return responderErrorComite(error);
  }
}

export async function POST(request: Request) {
  try {
    const usuario = await obtenerUsuarioActual();
    const body = (await request.json().catch(() => ({}))) as {
      fondoId?: string;
      titulo?: string;
      fechaProgramada?: string;
      lugarOEnlace?: string | null;
      operacionesIds?: string[];
    };
    const sesion = await crearSesionComite(usuario, {
      fondoId: body.fondoId ?? "",
      titulo: body.titulo ?? "",
      fechaProgramada: body.fechaProgramada ?? "",
      lugarOEnlace: body.lugarOEnlace ?? null,
      operacionesIds: Array.isArray(body.operacionesIds) ? body.operacionesIds : [],
      ipAddress: obtenerIpSolicitudComite(request),
    });
    return NextResponse.json(sesion, { status: 201 });
  } catch (error) {
    return responderErrorComite(error);
  }
}
