import { Prisma } from "@prisma/client";
import {
  ESTADOS_ITEM_FORMALIZACION,
  ErrorFormalizacion,
  MONEDAS_FORMALIZACION,
  VIAS_FORMALIZACION,
  type EstadoItemFormalizacionCodigo,
  type MonedaFormalizacion,
  type ProgresoFormalizacion,
  type ViaFormalizacionCodigo,
} from "./types";

const CONJUNTO_ESTADOS = new Set<string>(ESTADOS_ITEM_FORMALIZACION);
const CONJUNTO_VIAS = new Set<string>(VIAS_FORMALIZACION);
const CONJUNTO_MONEDAS = new Set<string>(MONEDAS_FORMALIZACION);
const PATRON_DECIMAL = /^\d+(\.\d{1,2})?$/;
const PATRON_FECHA_SOLA = /^\d{4}-\d{2}-\d{2}$/;
const PATRON_DATETIME_LOCAL = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/;
const MONTO_MAXIMO = new Prisma.Decimal("9999999999999999.99");

export function esItemFormalizacionCompleto(item: {
  estado: EstadoItemFormalizacionCodigo;
  esOpcional: boolean;
}): boolean {
  if (item.estado === "FIRMADO") {
    return true;
  }
  return item.esOpcional && item.estado === "NO_APLICA";
}

export function calcularProgresoFormalizacion(
  items: readonly {
    nombre: string;
    estado: EstadoItemFormalizacionCodigo;
    esOpcional: boolean;
  }[],
): ProgresoFormalizacion {
  let completos = 0;
  let obligatoriosTotal = 0;
  let obligatoriosCompletos = 0;
  let opcionalesTotal = 0;
  let opcionalesCompletos = 0;
  let opcionalesNoAplica = 0;
  const faltantesNombres: string[] = [];

  for (const item of items) {
    const completo = esItemFormalizacionCompleto(item);
    if (completo) {
      completos += 1;
    } else {
      faltantesNombres.push(item.nombre);
    }

    if (item.esOpcional) {
      opcionalesTotal += 1;
      if (item.estado === "FIRMADO") {
        opcionalesCompletos += 1;
      } else if (item.estado === "NO_APLICA") {
        opcionalesNoAplica += 1;
      }
    } else {
      obligatoriosTotal += 1;
      if (item.estado === "FIRMADO") {
        obligatoriosCompletos += 1;
      }
    }
  }

  const total = items.length;
  const pendientes = total - completos;
  const todosCompletos = total > 0 && pendientes === 0;

  return {
    total,
    completos,
    obligatoriosTotal,
    obligatoriosCompletos,
    opcionalesTotal,
    opcionalesCompletos,
    opcionalesNoAplica,
    pendientes,
    todosCompletos,
    faltantesNombres,
  };
}

export function validarEstadoItemFormalizacion(
  valorRaw: unknown,
  esOpcional: boolean,
): EstadoItemFormalizacionCodigo {
  if (typeof valorRaw !== "string" || !CONJUNTO_ESTADOS.has(valorRaw)) {
    throw new ErrorFormalizacion(
      "Selecciona un estado de formalización válido.",
      "ESTADO_INVALIDO",
      400,
    );
  }
  const estado = valorRaw as EstadoItemFormalizacionCodigo;
  if (estado === "NO_APLICA" && !esOpcional) {
    throw new ErrorFormalizacion(
      "Solo los ítems opcionales pueden marcarse como No aplica.",
      "NO_APLICA_OBLIGATORIO",
      400,
    );
  }
  return estado;
}

export function validarViaFormalizacion(valorRaw: unknown): ViaFormalizacionCodigo {
  if (typeof valorRaw !== "string" || !CONJUNTO_VIAS.has(valorRaw)) {
    throw new ErrorFormalizacion(
      "Selecciona una vía de formalización válida.",
      "VIA_INVALIDA",
      400,
    );
  }
  return valorRaw as ViaFormalizacionCodigo;
}

export function validarMonedaDesembolso(valorRaw: unknown): MonedaFormalizacion {
  if (typeof valorRaw !== "string" || !CONJUNTO_MONEDAS.has(valorRaw)) {
    throw new ErrorFormalizacion(
      "Selecciona una moneda válida (PEN o USD).",
      "MONEDA_INVALIDA",
      400,
    );
  }
  return valorRaw as MonedaFormalizacion;
}

export function validarTextoFormalizacion(
  valorRaw: unknown,
  etiqueta: string,
  opciones: { min?: number; max: number; requerido?: boolean },
): string | null {
  if (valorRaw === null || valorRaw === undefined) {
    if (opciones.requerido) {
      throw new ErrorFormalizacion(`Completa el campo ${etiqueta}.`, "CAMPO_REQUERIDO", 400);
    }
    return null;
  }
  if (typeof valorRaw !== "string") {
    throw new ErrorFormalizacion(`El campo ${etiqueta} debe ser texto.`, "CAMPO_INVALIDO", 400);
  }
  const limpio = valorRaw.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, "").trim();
  if (!limpio) {
    if (opciones.requerido) {
      throw new ErrorFormalizacion(`Completa el campo ${etiqueta}.`, "CAMPO_REQUERIDO", 400);
    }
    return null;
  }
  const min = opciones.min ?? 1;
  if (limpio.length < min) {
    throw new ErrorFormalizacion(
      `El campo ${etiqueta} debe tener al menos ${min} caracteres.`,
      "CAMPO_CORTO",
      400,
    );
  }
  if (limpio.length > opciones.max) {
    throw new ErrorFormalizacion(
      `El campo ${etiqueta} no puede superar los ${opciones.max} caracteres.`,
      "CAMPO_LARGO",
      400,
    );
  }
  return limpio;
}

export function validarFechaFormalizacion(valorRaw: unknown, etiqueta: string): Date {
  if (valorRaw instanceof Date) {
    if (Number.isNaN(valorRaw.getTime())) {
      throw new ErrorFormalizacion(`Ingresa una ${etiqueta} válida.`, "FECHA_INVALIDA", 400);
    }
    return valorRaw;
  }
  if (typeof valorRaw !== "string" || !valorRaw.trim()) {
    throw new ErrorFormalizacion(`Ingresa una ${etiqueta} válida.`, "FECHA_INVALIDA", 400);
  }
  const limpio = valorRaw.trim();
  let fecha: Date;
  if (PATRON_FECHA_SOLA.test(limpio)) {
    fecha = new Date(`${limpio}T12:00:00.000-05:00`);
  } else if (PATRON_DATETIME_LOCAL.test(limpio)) {
    fecha = new Date(`${limpio}-05:00`);
  } else {
    fecha = new Date(limpio);
  }
  if (Number.isNaN(fecha.getTime())) {
    throw new ErrorFormalizacion(`Ingresa una ${etiqueta} válida.`, "FECHA_INVALIDA", 400);
  }
  return fecha;
}

export function validarMontoDesembolsoDecimal(valorRaw: unknown): Prisma.Decimal {
  if (valorRaw instanceof Prisma.Decimal) {
    if (!valorRaw.isFinite() || valorRaw.lte(0) || valorRaw.gt(MONTO_MAXIMO)) {
      throw new ErrorFormalizacion(
        "El monto del desembolso debe ser mayor a cero.",
        "MONTO_INVALIDO",
        400,
      );
    }
    if (valorRaw.decimalPlaces() > 2) {
      throw new ErrorFormalizacion(
        "El monto del desembolso admite hasta 2 decimales.",
        "MONTO_INVALIDO",
        400,
      );
    }
    return valorRaw.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
  }

  const texto =
    typeof valorRaw === "string"
      ? valorRaw.trim().replace(/,/g, "")
      : typeof valorRaw === "number" && Number.isFinite(valorRaw)
        ? String(valorRaw)
        : "";

  if (!texto || !PATRON_DECIMAL.test(texto)) {
    throw new ErrorFormalizacion(
      "Ingresa un monto de desembolso válido mayor a cero (hasta 2 decimales).",
      "MONTO_INVALIDO",
      400,
    );
  }

  const decimal = new Prisma.Decimal(texto);
  if (!decimal.isFinite() || decimal.lte(0) || decimal.gt(MONTO_MAXIMO)) {
    throw new ErrorFormalizacion(
      "El monto del desembolso debe ser mayor a cero y estar dentro del rango permitido.",
      "MONTO_INVALIDO",
      400,
    );
  }

  return decimal.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

export function validarCoherenciaCuentaYMoneda(params: {
  fondoId: string;
  monedaOperacion: MonedaFormalizacion;
  monedaDesembolso: MonedaFormalizacion;
  cuentaFondo: {
    id: string;
    fondoId: string;
    moneda: MonedaFormalizacion;
  } | null;
}): void {
  if (!params.cuentaFondo) {
    throw new ErrorFormalizacion(
      "La cuenta bancaria del fondo seleccionada no existe.",
      "CUENTA_NO_ENCONTRADA",
      404,
    );
  }
  if (params.cuentaFondo.fondoId !== params.fondoId) {
    throw new ErrorFormalizacion(
      "La cuenta bancaria seleccionada no pertenece al fondo de esta operación.",
      "CUENTA_OTRO_FONDO",
      400,
    );
  }
  if (params.monedaDesembolso !== params.monedaOperacion) {
    throw new ErrorFormalizacion(
      `La moneda del desembolso debe coincidir con la moneda de la operación (${params.monedaOperacion}).`,
      "MONEDA_OPERACION_DISTINTA",
      400,
    );
  }
  if (params.cuentaFondo.moneda !== params.monedaDesembolso) {
    throw new ErrorFormalizacion(
      `La cuenta bancaria seleccionada está en ${params.cuentaFondo.moneda} y debe coincidir con la moneda del desembolso (${params.monedaDesembolso}).`,
      "MONEDA_CUENTA_DISTINTA",
      400,
    );
  }
}

export function evaluarEstadoFormalizacionOperacion(params: {
  fondoId: string | null;
  etapa: string;
  desembolsado: boolean;
  tieneActaAprobatoria: boolean;
}): { habilitadaParaEditar: boolean; motivoSoloLectura: string | null } {
  if (params.desembolsado || params.etapa === "DESEMBOLSADO") {
    return {
      habilitadaParaEditar: false,
      motivoSoloLectura: "La operación ya fue desembolsada y se encuentra en supervisión.",
    };
  }
  if (!params.fondoId) {
    return {
      habilitadaParaEditar: false,
      motivoSoloLectura: "Asigna un fondo destino antes de iniciar la formalización.",
    };
  }
  if (params.etapa !== "FORMALIZACION" && !params.tieneActaAprobatoria) {
    return {
      habilitadaParaEditar: false,
      motivoSoloLectura:
        "La operación aún no pasa a etapa Formalización ni cuenta con un acta aprobatoria del comité.",
    };
  }
  return {
    habilitadaParaEditar: true,
    motivoSoloLectura: null,
  };
}

export function coincidePlantillaChecklist(
  itemsActuales: readonly {
    orden: number;
    nombre: string;
    esOpcional: boolean;
    estado: EstadoItemFormalizacionCodigo;
    documentoId: string | null;
  }[],
  plantilla: readonly { orden: number; nombre: string; esOpcional: boolean }[],
): { coincide: boolean; tieneAvance: boolean } {
  const tieneAvance = itemsActuales.some(
    (item) => item.estado === "FIRMADO" || item.estado === "EN_FIRMA" || item.documentoId !== null,
  );
  if (itemsActuales.length !== plantilla.length) {
    return { coincide: false, tieneAvance };
  }
  const ordenados = [...itemsActuales].sort((a, b) => a.orden - b.orden);
  const coincide = plantilla.every(
    (tpl, idx) =>
      ordenados[idx]?.nombre === tpl.nombre && ordenados[idx]?.esOpcional === tpl.esOpcional,
  );
  return { coincide, tieneAvance };
}
