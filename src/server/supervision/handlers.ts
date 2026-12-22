import { NextResponse } from "next/server";
import { obtenerUsuarioActual } from "../auth/session";
import { responderDescargaArchivo } from "../documentos/http";
import {
  leerArchivoReporteOpcional,
  obtenerIpSolicitudSupervision,
  responderErrorSupervision,
} from "./http";
import {
  actualizarGarantia,
  actualizarUmbralesLtv,
  crearComentarioSupervision,
  crearCuotaProyecto,
  crearGarantia,
  descargarDocumentoReporte,
  marcarAlertaAtendida,
  obtenerPanelSupervision,
  obtenerVistaProyectoSupervision,
  registrarPagoCuota,
  revisarReporteOriginador,
  sincronizarAlertasFondo,
  subirReporteOriginador,
} from "./index";

async function leerJson(request: Request): Promise<Record<string, unknown>> {
  const cuerpo = await request.json();
  if (!cuerpo || typeof cuerpo !== "object" || Array.isArray(cuerpo)) {
    return {};
  }
  return cuerpo as Record<string, unknown>;
}

export async function handleGetPanelSupervision(request: Request): Promise<NextResponse> {
  try {
    const usuario = await obtenerUsuarioActual();
    const { searchParams } = new URL(request.url);
    const panel = await obtenerPanelSupervision(usuario, {
      vista: searchParams.get("vista"),
      fondoId: searchParams.get("fondo"),
      operacionId: searchParams.get("operacion"),
    });
    return NextResponse.json(panel);
  } catch (error) {
    return responderErrorSupervision(error);
  }
}

export async function handlePatchUmbralesLtv(
  request: Request,
  fondoId: string,
): Promise<NextResponse> {
  try {
    const usuario = await obtenerUsuarioActual();
    const body = await leerJson(request);
    const configuracion = await actualizarUmbralesLtv(usuario, fondoId, {
      ltvAlertaPct: body.ltvAlertaPct,
      ltvTopePct: body.ltvTopePct,
      ipAddress: obtenerIpSolicitudSupervision(request),
    });
    return NextResponse.json({ configuracion });
  } catch (error) {
    return responderErrorSupervision(error);
  }
}

export async function handlePostSincronizarAlertasFondo(
  request: Request,
  fondoId: string,
): Promise<NextResponse> {
  try {
    const usuario = await obtenerUsuarioActual();
    const resultado = await sincronizarAlertasFondo(
      usuario,
      fondoId,
      obtenerIpSolicitudSupervision(request),
    );
    return NextResponse.json(resultado);
  } catch (error) {
    return responderErrorSupervision(error);
  }
}

export async function handleGetProyectoSupervision(operacionId: string): Promise<NextResponse> {
  try {
    const usuario = await obtenerUsuarioActual();
    const vista = await obtenerVistaProyectoSupervision(usuario, operacionId);
    return NextResponse.json({ vista });
  } catch (error) {
    return responderErrorSupervision(error);
  }
}

export async function handlePostCrearCuota(
  request: Request,
  operacionId: string,
): Promise<NextResponse> {
  try {
    const usuario = await obtenerUsuarioActual();
    const body = await leerJson(request);
    const vista = await crearCuotaProyecto(usuario, operacionId, {
      numero: body.numero,
      fechaVencimiento: body.fechaVencimiento,
      capital: body.capital,
      interes: body.interes,
      moneda: body.moneda,
      ipAddress: obtenerIpSolicitudSupervision(request),
    });
    return NextResponse.json({ vista }, { status: 201 });
  } catch (error) {
    return responderErrorSupervision(error);
  }
}

export async function handlePostPagoCuota(
  request: Request,
  cuotaId: string,
): Promise<NextResponse> {
  try {
    const usuario = await obtenerUsuarioActual();
    const body = await leerJson(request);
    const vista = await registrarPagoCuota(usuario, cuotaId, {
      pagadoEn: body.pagadoEn,
      montoPagado: body.montoPagado,
      referenciaPago: body.referenciaPago,
      ipAddress: obtenerIpSolicitudSupervision(request),
    });
    return NextResponse.json({ vista });
  } catch (error) {
    return responderErrorSupervision(error);
  }
}

export async function handlePostCrearGarantia(
  request: Request,
  operacionId: string,
): Promise<NextResponse> {
  try {
    const usuario = await obtenerUsuarioActual();
    const body = await leerJson(request);
    const vista = await crearGarantia(usuario, operacionId, {
      tipo: body.tipo,
      titulo: body.titulo,
      detalle: body.detalle,
      moneda: body.moneda,
      valorDeclarado: body.valorDeclarado,
      tasacionVigente: body.tasacionVigente,
      fechaTasacion: body.fechaTasacion,
      venceTasacionEn: body.venceTasacionEn,
      vencePolizaORenuevaEn: body.vencePolizaORenuevaEn,
      estado: body.estado,
      computaEnLtv: body.computaEnLtv,
      ipAddress: obtenerIpSolicitudSupervision(request),
    });
    return NextResponse.json({ vista }, { status: 201 });
  } catch (error) {
    return responderErrorSupervision(error);
  }
}

export async function handlePatchGarantia(
  request: Request,
  garantiaId: string,
): Promise<NextResponse> {
  try {
    const usuario = await obtenerUsuarioActual();
    const body = await leerJson(request);
    const vista = await actualizarGarantia(usuario, garantiaId, {
      tipo: body.tipo,
      titulo: body.titulo,
      detalle: body.detalle,
      moneda: body.moneda,
      valorDeclarado: body.valorDeclarado,
      tasacionVigente: body.tasacionVigente,
      fechaTasacion: body.fechaTasacion,
      venceTasacionEn: body.venceTasacionEn,
      vencePolizaORenuevaEn: body.vencePolizaORenuevaEn,
      estado: body.estado,
      computaEnLtv: body.computaEnLtv,
      ipAddress: obtenerIpSolicitudSupervision(request),
    });
    return NextResponse.json({ vista });
  } catch (error) {
    return responderErrorSupervision(error);
  }
}

export async function handlePostSubirReporte(
  request: Request,
  operacionId: string,
): Promise<NextResponse> {
  try {
    const usuario = await obtenerUsuarioActual();
    const formData = await request.formData();
    const archivo = await leerArchivoReporteOpcional(formData);
    const estadoCrudo = formData.get("estadoRevision");
    const subidoPorCrudo = formData.get("subidoPorNombre");

    const vista = await subirReporteOriginador(usuario, operacionId, {
      periodo: formData.get("periodo"),
      nombre: formData.get("nombre"),
      subidoPorNombre: typeof subidoPorCrudo === "string" ? subidoPorCrudo : undefined,
      estadoRevision: typeof estadoCrudo === "string" && estadoCrudo ? estadoCrudo : undefined,
      archivo,
      ipAddress: obtenerIpSolicitudSupervision(request),
    });
    return NextResponse.json({ vista }, { status: 201 });
  } catch (error) {
    return responderErrorSupervision(error);
  }
}

export async function handlePatchRevisarReporte(
  request: Request,
  reporteId: string,
): Promise<NextResponse> {
  try {
    const usuario = await obtenerUsuarioActual();
    const body = await leerJson(request);
    const vista = await revisarReporteOriginador(usuario, reporteId, {
      estadoRevision: body.estadoRevision,
      observacionRevision: body.observacionRevision,
      ipAddress: obtenerIpSolicitudSupervision(request),
    });
    return NextResponse.json({ vista });
  } catch (error) {
    return responderErrorSupervision(error);
  }
}

export async function handleGetDescargarDocumentoReporte(
  request: Request,
  documentoId: string,
): Promise<NextResponse> {
  try {
    const usuario = await obtenerUsuarioActual();
    const archivo = await descargarDocumentoReporte(
      usuario,
      documentoId,
      obtenerIpSolicitudSupervision(request),
    );
    return responderDescargaArchivo(archivo);
  } catch (error) {
    return responderErrorSupervision(error);
  }
}

export async function handlePostCrearComentario(
  request: Request,
  operacionId: string,
): Promise<NextResponse> {
  try {
    const usuario = await obtenerUsuarioActual();
    const body = await leerJson(request);
    const vista = await crearComentarioSupervision(usuario, operacionId, {
      mes: body.mes,
      texto: body.texto,
      avanceObraPct: body.avanceObraPct,
      unidadesVendidasPct: body.unidadesVendidasPct,
      cobranzaVentasPct: body.cobranzaVentasPct,
      esHechoRelevantePublicable: body.esHechoRelevantePublicable,
      tituloHechoRelevante: body.tituloHechoRelevante,
      ipAddress: obtenerIpSolicitudSupervision(request),
    });
    return NextResponse.json({ vista }, { status: 201 });
  } catch (error) {
    return responderErrorSupervision(error);
  }
}

export async function handlePostMarcarAlertaAtendida(request: Request): Promise<NextResponse> {
  try {
    const usuario = await obtenerUsuarioActual();
    const body = await leerJson(request);
    const alerta = await marcarAlertaAtendida(usuario, {
      alertaId: typeof body.alertaId === "string" ? body.alertaId : null,
      operacionId: typeof body.operacionId === "string" ? body.operacionId : null,
      claveUnica: typeof body.claveUnica === "string" ? body.claveUnica : null,
      ipAddress: obtenerIpSolicitudSupervision(request),
    });
    return NextResponse.json({ alerta });
  } catch (error) {
    return responderErrorSupervision(error);
  }
}
