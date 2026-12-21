import { NextResponse } from "next/server";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { cambiarVisibilidadDocumento } from "@/server/documentos";
import { obtenerIpSolicitud, responderErrorDocumento } from "@/server/documentos/http";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const usuario = await obtenerUsuarioActual();
    const { id } = await context.params;

    const cuerpo = (await request.json().catch(() => null)) as { visible?: unknown } | null;
    if (!cuerpo || typeof cuerpo.visible !== "boolean") {
      return NextResponse.json(
        { error: "Indica un valor booleano válido para la visibilidad." },
        { status: 400 },
      );
    }

    const actualizado = await cambiarVisibilidadDocumento(
      usuario,
      id,
      cuerpo.visible,
      obtenerIpSolicitud(request),
    );

    return NextResponse.json({
      documento: {
        ...actualizado,
        createdAt: actualizado.createdAt.toISOString(),
      },
    });
  } catch (error) {
    return responderErrorDocumento(error);
  }
}
