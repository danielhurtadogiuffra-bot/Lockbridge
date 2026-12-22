import { NextResponse } from "next/server";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { programarCitaNotaria } from "@/server/formalizacion";
import {
  obtenerIpSolicitudFormalizacion,
  responderErrorFormalizacion,
} from "@/server/formalizacion/http";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ operacionId: string }> },
) {
  try {
    const usuario = await obtenerUsuarioActual();
    const { operacionId } = await context.params;
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Envía los datos de la cita notarial en formato JSON." },
        { status: 400 },
      );
    }
    const vista = await programarCitaNotaria(usuario, operacionId, {
      notariaNombre: body.notariaNombre,
      citaNotariaFecha: body.citaNotariaFecha,
      citaNotariaFirmantes: body.citaNotariaFirmantes,
      citaNotariaNotas: body.citaNotariaNotas,
      ipAddress: obtenerIpSolicitudFormalizacion(request),
    });
    return NextResponse.json(vista, { status: 200 });
  } catch (error) {
    return responderErrorFormalizacion(error);
  }
}
