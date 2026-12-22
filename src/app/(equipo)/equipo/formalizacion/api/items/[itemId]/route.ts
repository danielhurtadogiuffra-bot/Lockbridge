import { NextResponse } from "next/server";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { actualizarItemFormalizacion } from "@/server/formalizacion";
import {
  obtenerIpSolicitudFormalizacion,
  responderErrorFormalizacion,
} from "@/server/formalizacion/http";

export const dynamic = "force-dynamic";

export async function PATCH(request: Request, context: { params: Promise<{ itemId: string }> }) {
  try {
    const usuario = await obtenerUsuarioActual();
    const { itemId } = await context.params;
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Envía los datos del ítem en formato JSON." },
        { status: 400 },
      );
    }
    const vista = await actualizarItemFormalizacion(usuario, itemId, {
      estado: body.estado,
      via: body.via,
      firmantes: body.firmantes,
      notas: body.notas,
      ipAddress: obtenerIpSolicitudFormalizacion(request),
    });
    return NextResponse.json(vista, { status: 200 });
  } catch (error) {
    return responderErrorFormalizacion(error);
  }
}
