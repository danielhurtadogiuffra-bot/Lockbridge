import { NextResponse } from "next/server";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { registrarDesembolso } from "@/server/formalizacion";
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
        { error: "Envía los datos del desembolso en formato JSON." },
        { status: 400 },
      );
    }
    const vista = await registrarDesembolso(usuario, operacionId, {
      cuentaFondoId: body.cuentaFondoId,
      fecha: body.fecha,
      monto: body.monto,
      moneda: body.moneda,
      referenciaBancaria: body.referenciaBancaria,
      notas: body.notas,
      ipAddress: obtenerIpSolicitudFormalizacion(request),
    });
    return NextResponse.json(vista, { status: 201 });
  } catch (error) {
    return responderErrorFormalizacion(error);
  }
}
