import { Prisma } from "@prisma/client";
import {
  DIAS_ALERTA_ETAPA,
  NOMBRE_SIN_FONDO,
  type BloqueSolicitudCodigo,
  type EstadoItemSolicitudCodigo,
  type EtapaOperacionCodigo,
  type MonedaOriginacion,
} from "./types";

const MS_POR_DIA = 24 * 60 * 60 * 1000;
const CERO = new Prisma.Decimal(0);

export function calcularDiasEnEtapa(
  etapa: EtapaOperacionCodigo,
  etapaDesde: Date,
  ahora: Date = new Date(),
): { dias: number | null; alertaRetraso: boolean } {
  if (etapa === "DESEMBOLSADO") {
    return { dias: null, alertaRetraso: false };
  }
  const diferenciaMs = Math.max(0, ahora.getTime() - etapaDesde.getTime());
  const dias = Math.floor(diferenciaMs / MS_POR_DIA);
  return {
    dias,
    alertaRetraso: dias > DIAS_ALERTA_ETAPA,
  };
}

export function estadoOperacionDesdeEtapa(
  etapa: EtapaOperacionCodigo,
  estadoPrevio?: "EN_EVALUACION" | "EN_COMITE" | "VIGENTE" | "EN_VIGILANCIA" | "PAGADA",
): "EN_EVALUACION" | "EN_COMITE" | "VIGENTE" | "EN_VIGILANCIA" | "PAGADA" {
  switch (etapa) {
    case "PROSPECTO":
    case "INFORMACION":
    case "EVALUACION":
      return "EN_EVALUACION";
    case "COMITE":
    case "FORMALIZACION":
      return "EN_COMITE";
    case "DESEMBOLSADO":
      return estadoPrevio === "EN_VIGILANCIA" || estadoPrevio === "PAGADA"
        ? estadoPrevio
        : "VIGENTE";
  }
}

export function etapaDesdeEstadoOperacionInicial(
  estado: "EN_EVALUACION" | "EN_COMITE" | "VIGENTE" | "EN_VIGILANCIA" | "PAGADA",
): EtapaOperacionCodigo {
  switch (estado) {
    case "EN_EVALUACION":
      return "EVALUACION";
    case "EN_COMITE":
      return "COMITE";
    case "VIGENTE":
    case "EN_VIGILANCIA":
    case "PAGADA":
      return "DESEMBOLSADO";
  }
}

export interface ResumenMontosFondo {
  totalOperaciones: number;
  cantidadProspectos: number;
  cantidadEvaluacionYComite: number;
  cantidadFormalizacion: number;
  cantidadDesembolsado: number;
  desembolsado: Prisma.Decimal;
  enFormalizacion: Prisma.Decimal;
  enEvaluacionYComite: Prisma.Decimal;
  prospectos: Prisma.Decimal;
  totalRegistrado: Prisma.Decimal;
  monedaBase: MonedaOriginacion | null;
  multimoneda: boolean;
}

export function resumirOperacionesFondo(
  operaciones: readonly {
    etapa: EtapaOperacionCodigo;
    monto: Prisma.Decimal;
    moneda: MonedaOriginacion;
  }[],
  monedaFondo: MonedaOriginacion | null,
): ResumenMontosFondo {
  const monedas = new Set<MonedaOriginacion>(operaciones.map((o) => o.moneda));
  const multimoneda = monedaFondo === null && monedas.size > 1;
  const monedaBase = monedaFondo ?? operaciones[0]?.moneda ?? "USD";

  let desembolsado = CERO;
  let enFormalizacion = CERO;
  let enEvaluacionYComite = CERO;
  let prospectos = CERO;
  let cantidadProspectos = 0;
  let cantidadEvaluacionYComite = 0;
  let cantidadFormalizacion = 0;
  let cantidadDesembolsado = 0;

  for (const op of operaciones) {
    const sumaEnBase = !multimoneda && op.moneda === monedaBase;
    switch (op.etapa) {
      case "DESEMBOLSADO":
        cantidadDesembolsado += 1;
        if (sumaEnBase) desembolsado = desembolsado.add(op.monto);
        break;
      case "FORMALIZACION":
        cantidadFormalizacion += 1;
        if (sumaEnBase) enFormalizacion = enFormalizacion.add(op.monto);
        break;
      case "INFORMACION":
      case "EVALUACION":
      case "COMITE":
        cantidadEvaluacionYComite += 1;
        if (sumaEnBase) enEvaluacionYComite = enEvaluacionYComite.add(op.monto);
        break;
      case "PROSPECTO":
        cantidadProspectos += 1;
        if (sumaEnBase) prospectos = prospectos.add(op.monto);
        break;
    }
  }

  return {
    totalOperaciones: operaciones.length,
    cantidadProspectos,
    cantidadEvaluacionYComite,
    cantidadFormalizacion,
    cantidadDesembolsado,
    desembolsado,
    enFormalizacion,
    enEvaluacionYComite,
    prospectos,
    totalRegistrado: desembolsado.add(enFormalizacion).add(enEvaluacionYComite).add(prospectos),
    monedaBase: multimoneda ? null : monedaBase,
    multimoneda,
  };
}

export interface OperacionParaBandeja {
  id: string;
  nombre: string;
  fondoId: string | null;
  fondoNombre: string | null;
  etapa: EtapaOperacionCodigo;
  etapaDesde: Date;
  proximaAccion: string | null;
  responsableNombre: string | null;
  items: readonly {
    id: string;
    bloque: BloqueSolicitudCodigo;
    item: string;
    estado: EstadoItemSolicitudCodigo;
    solicitadoEn: Date;
    entregadoEn: Date | null;
    revisor: string;
  }[];
}

export interface ElementoBandejaRevision {
  id: string;
  fechaReferencia: Date;
  fondoId: string | null;
  fondoNombre: string;
  operacionId: string;
  operacionNombre: string;
  detalle: string;
  asignadoA: string;
  accionEtiqueta: string;
  pestanaDestino: "resumen" | "informacion" | "evaluacion";
  prioridad: "alta" | "media";
}

/**
 * Construye la bandeja de revisión con todos los ítems pendientes de los fondos
 * visibles, ordenada por antigüedad (los más antiguos primero).
 */
export function construirBandejaRevision(
  operaciones: readonly OperacionParaBandeja[],
): ElementoBandejaRevision[] {
  const elementos: ElementoBandejaRevision[] = [];

  for (const op of operaciones) {
    if (op.etapa === "DESEMBOLSADO" || op.etapa === "FORMALIZACION") {
      continue;
    }

    const fondoNombre = op.fondoNombre ?? NOMBRE_SIN_FONDO;
    const responsable = op.responsableNombre ?? "Equipo de inversiones";

    for (const item of op.items) {
      if (item.estado === "ENTREGADO") {
        elementos.push({
          id: `item-${item.id}`,
          fechaReferencia: item.entregadoEn ?? item.solicitadoEn,
          fondoId: op.fondoId,
          fondoNombre,
          operacionId: op.id,
          operacionNombre: op.nombre,
          detalle: `Revisar documento subido: ${item.item}`,
          asignadoA: item.revisor,
          accionEtiqueta: "Revisar",
          pestanaDestino: "informacion",
          prioridad: "alta",
        });
      } else if (item.estado === "OBSERVADO") {
        elementos.push({
          id: `obs-${item.id}`,
          fechaReferencia: item.entregadoEn ?? item.solicitadoEn,
          fondoId: op.fondoId,
          fondoNombre,
          operacionId: op.id,
          operacionNombre: op.nombre,
          detalle: `Ítem observado pendiente de subsanar: ${item.item}`,
          asignadoA: item.revisor,
          accionEtiqueta: "Ver observación",
          pestanaDestino: "informacion",
          prioridad: "alta",
        });
      }
    }

    const tieneEntregadosOObservados = op.items.some(
      (item) => item.estado === "ENTREGADO" || item.estado === "OBSERVADO",
    );

    if (op.etapa === "EVALUACION") {
      elementos.push({
        id: `eval-${op.id}`,
        fechaReferencia: op.etapaDesde,
        fondoId: op.fondoId,
        fondoNombre,
        operacionId: op.id,
        operacionNombre: op.nombre,
        detalle: op.proximaAccion ?? "Completar evaluación y enviar a comité",
        asignadoA: responsable,
        accionEtiqueta: "Evaluar",
        pestanaDestino: "evaluacion",
        prioridad: "media",
      });
    } else if (op.etapa === "PROSPECTO") {
      elementos.push({
        id: `pros-${op.id}`,
        fechaReferencia: op.etapaDesde,
        fondoId: op.fondoId,
        fondoNombre,
        operacionId: op.id,
        operacionNombre: op.nombre,
        detalle: op.proximaAccion ?? "Completar datos del prospecto y solicitud de información",
        asignadoA: responsable,
        accionEtiqueta: "Ver",
        pestanaDestino: "resumen",
        prioridad: "media",
      });
    } else if (op.etapa === "INFORMACION" && !tieneEntregadosOObservados) {
      const pendientes = op.items.filter((i) => i.estado === "PENDIENTE").length;
      if (pendientes > 0) {
        elementos.push({
          id: `info-${op.id}`,
          fechaReferencia: op.etapaDesde,
          fondoId: op.fondoId,
          fondoNombre,
          operacionId: op.id,
          operacionNombre: op.nombre,
          detalle: `Faltan ${pendientes} ítem${pendientes === 1 ? "" : "s"} por cargar en la solicitud de información`,
          asignadoA: responsable,
          accionEtiqueta: "Ver checklist",
          pestanaDestino: "informacion",
          prioridad: "media",
        });
      }
    }
  }

  return elementos.sort((a, b) => a.fechaReferencia.getTime() - b.fechaReferencia.getTime());
}
