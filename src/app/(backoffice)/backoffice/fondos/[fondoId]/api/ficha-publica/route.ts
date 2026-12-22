import { NextResponse } from "next/server";
import type {
  EntradaGuardarFichaPublica,
  MonedaCatalogo,
  PreguntaFrecuenteItem,
} from "@/lib/catalogo";
import { obtenerUsuarioActual } from "@/server/auth/session";
import { guardarFichaPublicaFondo, obtenerFichaPublicaBackoffice } from "@/server/catalogo";
import { obtenerIpSolicitudCatalogo, responderErrorCatalogo } from "@/server/catalogo/http";

interface RouteContext {
  params: Promise<{ fondoId: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const usuario = await obtenerUsuarioActual();
    const { fondoId } = await context.params;
    const ficha = await obtenerFichaPublicaBackoffice(usuario, fondoId);
    return NextResponse.json({ ficha }, { status: 200 });
  } catch (error) {
    return responderErrorCatalogo(error);
  }
}

export async function PUT(request: Request, context: RouteContext) {
  try {
    const usuario = await obtenerUsuarioActual();
    const { fondoId } = await context.params;
    const cuerpo = (await request.json().catch(() => null)) as Record<string, unknown> | null;

    if (!cuerpo || typeof cuerpo !== "object") {
      return NextResponse.json(
        { error: "Envía un objeto JSON válido para guardar la ficha pública." },
        { status: 400 },
      );
    }

    const entrada: EntradaGuardarFichaPublica = {
      publicado: Boolean(cuerpo.publicado),
      resumenCorto: typeof cuerpo.resumenCorto === "string" ? cuerpo.resumenCorto : null,
      tesis: typeof cuerpo.tesis === "string" ? cuerpo.tesis : "",
      estructura: typeof cuerpo.estructura === "string" ? cuerpo.estructura : "",
      preguntasFrecuentes: Array.isArray(cuerpo.preguntasFrecuentes)
        ? (cuerpo.preguntasFrecuentes as PreguntaFrecuenteItem[])
        : [],
      montoMinimo:
        typeof cuerpo.montoMinimo === "string" || typeof cuerpo.montoMinimo === "number"
          ? cuerpo.montoMinimo
          : "",
      moneda: (cuerpo.moneda === "USD"
        ? "USD"
        : cuerpo.moneda === "PEN"
          ? "PEN"
          : cuerpo.moneda) as MonedaCatalogo,
      rentabilidadObjetivoPct:
        typeof cuerpo.rentabilidadObjetivoPct === "string" ||
        typeof cuerpo.rentabilidadObjetivoPct === "number"
          ? cuerpo.rentabilidadObjetivoPct
          : "",
      plazoMeses: Number(cuerpo.plazoMeses),
      trackRecordResumen:
        typeof cuerpo.trackRecordResumen === "string" ? cuerpo.trackRecordResumen : null,
      frecuenciaPagos: typeof cuerpo.frecuenciaPagos === "string" ? cuerpo.frecuenciaPagos : null,
    };

    const ficha = await guardarFichaPublicaFondo(
      usuario,
      fondoId,
      entrada,
      obtenerIpSolicitudCatalogo(request),
    );
    return NextResponse.json({ ficha }, { status: 200 });
  } catch (error) {
    return responderErrorCatalogo(error);
  }
}
