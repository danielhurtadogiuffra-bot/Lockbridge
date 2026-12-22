import { NextResponse } from "next/server";
import { obtenerUsuarioDesdeHeaders } from "@/server/auth/session";
import { obtenerIpSolicitud, responderErrorAbonos, servicioAbonos } from "@/server/abonos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ participeId: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const usuario = await obtenerUsuarioDesdeHeaders(request.headers);
    const { participeId } = await context.params;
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
    const actualizado = await servicioAbonos.actualizarCuentaParticipe(
      usuario,
      participeId,
      {
        bancoAbono: datos.bancoAbono,
        tipoCuentaAbono: datos.tipoCuentaAbono,
        monedaCuentaAbono: datos.monedaCuentaAbono,
        numeroCuentaAbono: datos.numeroCuentaAbono,
      },
      obtenerIpSolicitud(request),
    );

    return NextResponse.json(
      {
        participe: {
          id: actualizado.id,
          nombre: actualizado.nombre,
          documentoEnmascarado: actualizado.documentoEnmascarado,
          correo: actualizado.correo,
          bancoAbono: actualizado.bancoAbono,
          tipoCuentaAbono: actualizado.tipoCuentaAbono,
          monedaCuentaAbono: actualizado.monedaCuentaAbono,
          cuentaEnmascarada: actualizado.cuentaEnmascarada,
          fondosIds: actualizado.fondosIds,
          tieneAbonosProgramados: actualizado.tieneAbonosProgramados,
        },
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return responderErrorAbonos(error);
  }
}
