import type { Prisma } from "@prisma/client";
import type {
  AlertaDiferenciaConciliacion,
  CandidatoAbonoSugerencia,
  CandidatoAporteSugerencia,
  CandidatoCuotaSugerencia,
  CandidatoSolicitudSugerencia,
  CategoriaGastoBancario,
  MovimientoParaSugerencia,
  NivelConfianzaConciliacion,
  ResultadoSugerenciasMapa,
  SugerenciaConciliacion,
} from "./types";

const MS_POR_DIA = 24 * 60 * 60 * 1000;

const PRIORIDAD_CONFIANZA: Record<NivelConfianzaConciliacion, number> = {
  ALTA: 0,
  MEDIA: 1,
  BAJA: 2,
};

const PRIORIDAD_TIPO: Record<SugerenciaConciliacion["tipo"], number> = {
  GASTO_BANCARIO: 0,
  SOLICITUD_SUSCRIPCION: 1,
  APORTE: 2,
  CUOTA_PROYECTO: 3,
  ABONO: 4,
};

const PALABRAS_GENERICAS = new Set([
  "SAC",
  "SAA",
  "SRL",
  "EIRL",
  "PERU",
  "LIMA",
  "FONDO",
  "INVERSION",
  "INVERSIONES",
  "INMOBILIARIA",
  "INMOBILIARIO",
  "CAPITAL",
  "GRUPO",
  "CORP",
  "EMPRESA",
  "DEL",
  "LAS",
  "LOS",
  "POR",
  "CON",
  "PARA",
  "PAGO",
  "ABONO",
  "TRANSF",
  "TRANSFERENCIA",
  "INTERBANCARIA",
  "OPERACION",
  "BANCO",
  "CUENTA",
  "CORRIENTE",
]);

function normalizarTexto(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
}

function compactarAlfanumerico(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

function diferenciaDiasUtc(a: Date, b: Date): number {
  const utcA = Date.UTC(a.getUTCFullYear(), a.getUTCMonth(), a.getUTCDate());
  const utcB = Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), b.getUTCDate());
  return Math.round(Math.abs(utcA - utcB) / MS_POR_DIA);
}

function detectarCategoriaGastoBancario(
  descripcionNormalizada: string,
): { categoria: CategoriaGastoBancario; motivo: string } | null {
  if (/(?:^| )ITF(?: |$)/.test(descripcionNormalizada)) {
    return {
      categoria: "ITF",
      motivo: "Cargo bancario identificado por glosa ITF.",
    };
  }
  if (
    descripcionNormalizada.includes("MANT CTA") ||
    descripcionNormalizada.includes("MANTENIMIENTO")
  ) {
    return {
      categoria: "MANTENIMIENTO_CUENTA",
      motivo: "Cargo bancario identificado por mantenimiento de cuenta.",
    };
  }
  if (descripcionNormalizada.includes("COMISION")) {
    return {
      categoria: "COMISION_BANCARIA",
      motivo: "Cargo bancario identificado por glosa de comisión.",
    };
  }
  if (descripcionNormalizada.includes("PORTES")) {
    return {
      categoria: "PORTES",
      motivo: "Cargo bancario identificado por glosa de portes.",
    };
  }
  return null;
}

function contienePistaTitular(textoNormalizado: string, nombre: string): boolean {
  const tokens = normalizarTexto(nombre)
    .split(" ")
    .filter((token) => token.length >= 4 && !PALABRAS_GENERICAS.has(token));
  if (tokens.length === 0) {
    return false;
  }
  return tokens.some((token) => textoNormalizado.includes(token));
}

function contieneReferencia(textoCompacto: string, referencia: string | null | undefined): boolean {
  if (!referencia) return false;
  const ref = compactarAlfanumerico(referencia);
  if (ref.length < 4) return false;
  return textoCompacto.includes(ref);
}

function montosIgualesExactos(a: Prisma.Decimal, b: Prisma.Decimal): boolean {
  return a.toDecimalPlaces(2).eq(b.toDecimalPlaces(2));
}

export interface EntradaGenerarSugerencias {
  movimientos: readonly MovimientoParaSugerencia[];
  aportes: readonly CandidatoAporteSugerencia[];
  solicitudes: readonly CandidatoSolicitudSugerencia[];
  abonos: readonly CandidatoAbonoSugerencia[];
  cuotas: readonly CandidatoCuotaSugerencia[];
}

interface PropuestaPuntuada {
  movimientoId: string;
  claveCandidato: string;
  sugerencia: SugerenciaConciliacion;
  puntuacionReferencia: number;
  fechaMovimientoMs: number;
}

/**
 * Motor puro de sugerencias de conciliación bancaria.
 * Solo propone coincidencias por monto exacto, moneda, fondo y referencia/titular;
 * nunca auto-confirma ni ajusta montos. Aplica asignación 1 a 1 priorizando confianza
 * y cercanía de fecha para no proponer el mismo candidato a dos movimientos.
 */
export function generarSugerenciasConciliacion(
  entrada: EntradaGenerarSugerencias,
): ResultadoSugerenciasMapa {
  const sugerencias = new Map<string, SugerenciaConciliacion>();
  const diferencias = new Map<string, AlertaDiferenciaConciliacion>();
  const propuestas: PropuestaPuntuada[] = [];

  for (const mov of entrada.movimientos) {
    if (mov.estadoConciliacion !== "PENDIENTE") {
      continue;
    }

    const textoCombinado = `${mov.descripcion} ${mov.referenciaBanco ?? ""}`.trim();
    const textoNorm = normalizarTexto(textoCombinado);
    const textoCompacto = compactarAlfanumerico(textoCombinado);
    const esCargo = mov.monto.isNegative();
    const esIngreso = mov.monto.isPositive();
    const montoAbs = mov.monto.abs();

    // 1. Gastos bancarios (no compiten 1-a-1 contra otros candidatos).
    if (esCargo) {
      const gasto = detectarCategoriaGastoBancario(textoNorm);
      if (gasto) {
        sugerencias.set(mov.id, {
          tipo: "GASTO_BANCARIO",
          entidadId: null,
          categoriaGasto: gasto.categoria,
          etiqueta: `Gasto bancario · ${gasto.categoria === "ITF" ? "ITF" : gasto.categoria === "MANTENIMIENTO_CUENTA" ? "Mantenimiento" : gasto.categoria === "PORTES" ? "Portes" : "Comisión"}`,
          motivo: gasto.motivo,
          confianza: "ALTA",
          diferenciaDias: 0,
        });
        continue;
      }
    }

    // 2. Ingresos: Solicitudes de suscripción, Aportes y Cuotas de proyecto.
    if (esIngreso) {
      for (const sol of entrada.solicitudes) {
        if (sol.fondoId !== mov.fondoId) continue;

        const coincideRef = contieneReferencia(textoCompacto, sol.codigoReferenciaAporte);
        if (sol.moneda !== mov.moneda) {
          if (coincideRef) {
            diferencias.set(mov.id, {
              referencia: sol.codigoReferenciaAporte,
              detalle: `La referencia ${sol.codigoReferenciaAporte} está en ${sol.moneda}, distinta a la moneda del movimiento (${mov.moneda}). Requiere revisión manual.`,
            });
          }
          continue;
        }

        const montoExacto = montosIgualesExactos(mov.monto, sol.monto);
        if (!montoExacto) {
          if (coincideRef) {
            diferencias.set(mov.id, {
              referencia: sol.codigoReferenciaAporte,
              detalle: `La referencia ${sol.codigoReferenciaAporte} espera ${sol.moneda} ${sol.monto.toFixed(2)}, distinto al monto del movimiento (${mov.moneda} ${mov.monto.toFixed(2)}). Requiere revisión manual.`,
            });
          }
          continue;
        }

        const dias = diferenciaDiasUtc(mov.fecha, sol.fecha);
        const coincideTitular = contienePistaTitular(textoNorm, sol.titularNombre);
        const coincideCuenta =
          sol.cuentaDestinoFondoId === null || sol.cuentaDestinoFondoId === mov.cuentaId;

        if (coincideRef) {
          propuestas.push({
            movimientoId: mov.id,
            claveCandidato: `SOLICITUD_SUSCRIPCION:${sol.id}`,
            puntuacionReferencia: coincideCuenta ? 0 : 1,
            fechaMovimientoMs: mov.fecha.getTime(),
            sugerencia: {
              tipo: "SOLICITUD_SUSCRIPCION",
              entidadId: sol.id,
              etiqueta: `Suscripción · ${sol.titularNombre} · ${sol.codigoReferenciaAporte}`,
              motivo: `Coinciden referencia ${sol.codigoReferenciaAporte}, moneda ${sol.moneda} y monto exacto${coincideCuenta ? " en la cuenta destino" : ""}.`,
              confianza: "ALTA",
              diferenciaDias: dias,
            },
          });
        } else if (dias <= 5) {
          propuestas.push({
            movimientoId: mov.id,
            claveCandidato: `SOLICITUD_SUSCRIPCION:${sol.id}`,
            puntuacionReferencia: coincideTitular ? 1 : 2,
            fechaMovimientoMs: mov.fecha.getTime(),
            sugerencia: {
              tipo: "SOLICITUD_SUSCRIPCION",
              entidadId: sol.id,
              etiqueta: `Suscripción · ${sol.titularNombre} · ${sol.codigoReferenciaAporte}`,
              motivo: coincideTitular
                ? `Coinciden monto exacto, moneda ${sol.moneda}, titular y fecha (${dias} d).`
                : `Coinciden monto exacto y moneda ${sol.moneda} dentro de ±5 días (${dias} d).`,
              confianza: coincideTitular ? "ALTA" : "MEDIA",
              diferenciaDias: dias,
            },
          });
        } else if (dias <= 15) {
          propuestas.push({
            movimientoId: mov.id,
            claveCandidato: `SOLICITUD_SUSCRIPCION:${sol.id}`,
            puntuacionReferencia: 3,
            fechaMovimientoMs: mov.fecha.getTime(),
            sugerencia: {
              tipo: "SOLICITUD_SUSCRIPCION",
              entidadId: sol.id,
              etiqueta: `Suscripción · ${sol.titularNombre} · ${sol.codigoReferenciaAporte}`,
              motivo: `Coinciden monto exacto y moneda ${sol.moneda} dentro de ±15 días (${dias} d).`,
              confianza: "BAJA",
              diferenciaDias: dias,
            },
          });
        }
      }

      for (const aporte of entrada.aportes) {
        if (aporte.fondoId !== mov.fondoId || aporte.moneda !== mov.moneda) continue;
        if (!montosIgualesExactos(mov.monto, aporte.monto)) continue;

        const dias = diferenciaDiasUtc(mov.fecha, aporte.fecha);
        const coincideTitular = contienePistaTitular(textoNorm, aporte.titularNombre);
        const coincideCodigo = contieneReferencia(textoCompacto, aporte.suscripcionCodigoCorto);

        if (coincideCodigo) {
          propuestas.push({
            movimientoId: mov.id,
            claveCandidato: `APORTE:${aporte.id}`,
            puntuacionReferencia: 0,
            fechaMovimientoMs: mov.fecha.getTime(),
            sugerencia: {
              tipo: "APORTE",
              entidadId: aporte.id,
              etiqueta: `Aporte · ${aporte.titularNombre} (${aporte.documentoEnmascarado})`,
              motivo: `Coinciden referencia de suscripción, monto exacto y moneda ${aporte.moneda}.`,
              confianza: "ALTA",
              diferenciaDias: dias,
            },
          });
        } else if (dias <= 5) {
          propuestas.push({
            movimientoId: mov.id,
            claveCandidato: `APORTE:${aporte.id}`,
            puntuacionReferencia: coincideTitular ? 1 : 2,
            fechaMovimientoMs: mov.fecha.getTime(),
            sugerencia: {
              tipo: "APORTE",
              entidadId: aporte.id,
              etiqueta: `Aporte · ${aporte.titularNombre} (${aporte.documentoEnmascarado})`,
              motivo: coincideTitular
                ? `Coinciden monto exacto, moneda ${aporte.moneda}, titular y fecha (${dias} d).`
                : `Coinciden monto exacto y moneda ${aporte.moneda} dentro de ±5 días (${dias} d).`,
              confianza: coincideTitular ? "ALTA" : "MEDIA",
              diferenciaDias: dias,
            },
          });
        } else if (dias <= 15) {
          propuestas.push({
            movimientoId: mov.id,
            claveCandidato: `APORTE:${aporte.id}`,
            puntuacionReferencia: 3,
            fechaMovimientoMs: mov.fecha.getTime(),
            sugerencia: {
              tipo: "APORTE",
              entidadId: aporte.id,
              etiqueta: `Aporte · ${aporte.titularNombre} (${aporte.documentoEnmascarado})`,
              motivo: `Coinciden monto exacto y moneda ${aporte.moneda} dentro de ±15 días (${dias} d).`,
              confianza: "BAJA",
              diferenciaDias: dias,
            },
          });
        }
      }

      for (const cuota of entrada.cuotas) {
        if (cuota.fondoId !== mov.fondoId) continue;

        const coincideRefCuota = contieneReferencia(textoCompacto, cuota.referenciaPago);
        const coincideRuc =
          cuota.originadorRuc !== null &&
          cuota.originadorRuc.replace(/\D/g, "").length >= 11 &&
          textoCompacto.includes(cuota.originadorRuc.replace(/\D/g, ""));
        const coincideOriginador =
          cuota.originadorRazonSocial !== null &&
          contienePistaTitular(textoNorm, cuota.originadorRazonSocial);
        const coincideNombreOp = contienePistaTitular(textoNorm, cuota.operacionNombre);
        const coincideTextoCuota =
          coincideRefCuota || coincideRuc || coincideOriginador || coincideNombreOp;

        if (cuota.moneda !== mov.moneda) {
          if (coincideRefCuota) {
            diferencias.set(mov.id, {
              referencia: `${cuota.operacionNombre} · cuota ${cuota.numeroCuota}`,
              detalle: `La referencia corresponde a ${cuota.operacionNombre} (cuota ${cuota.numeroCuota}) en ${cuota.moneda}, distinta a la moneda del movimiento (${mov.moneda}).`,
            });
          }
          continue;
        }

        if (!montosIgualesExactos(mov.monto, cuota.montoEsperado)) {
          if (coincideRefCuota) {
            diferencias.set(mov.id, {
              referencia: `${cuota.operacionNombre} · cuota ${cuota.numeroCuota}`,
              detalle: `La cuota ${cuota.numeroCuota} de ${cuota.operacionNombre} espera ${cuota.moneda} ${cuota.montoEsperado.toFixed(2)}, distinto al movimiento (${mov.moneda} ${mov.monto.toFixed(2)}).`,
            });
          }
          continue;
        }

        const dias = diferenciaDiasUtc(mov.fecha, cuota.fechaVencimiento);
        if (coincideTextoCuota) {
          propuestas.push({
            movimientoId: mov.id,
            claveCandidato: `CUOTA_PROYECTO:${cuota.id}`,
            puntuacionReferencia: coincideRefCuota || coincideRuc ? 0 : 1,
            fechaMovimientoMs: mov.fecha.getTime(),
            sugerencia: {
              tipo: "CUOTA_PROYECTO",
              entidadId: cuota.id,
              etiqueta: `Cuota ${cuota.numeroCuota} · ${cuota.operacionNombre}`,
              motivo: `Coinciden originador o referencia, moneda ${cuota.moneda} y monto exacto (${dias} d respecto al vencimiento).`,
              confianza: "ALTA",
              diferenciaDias: dias,
            },
          });
        } else if (dias <= 7) {
          propuestas.push({
            movimientoId: mov.id,
            claveCandidato: `CUOTA_PROYECTO:${cuota.id}`,
            puntuacionReferencia: 2,
            fechaMovimientoMs: mov.fecha.getTime(),
            sugerencia: {
              tipo: "CUOTA_PROYECTO",
              entidadId: cuota.id,
              etiqueta: `Cuota ${cuota.numeroCuota} · ${cuota.operacionNombre}`,
              motivo: `Coinciden monto exacto y moneda ${cuota.moneda} dentro de ±7 días del vencimiento (${dias} d).`,
              confianza: "MEDIA",
              diferenciaDias: dias,
            },
          });
        } else if (dias <= 20) {
          propuestas.push({
            movimientoId: mov.id,
            claveCandidato: `CUOTA_PROYECTO:${cuota.id}`,
            puntuacionReferencia: 3,
            fechaMovimientoMs: mov.fecha.getTime(),
            sugerencia: {
              tipo: "CUOTA_PROYECTO",
              entidadId: cuota.id,
              etiqueta: `Cuota ${cuota.numeroCuota} · ${cuota.operacionNombre}`,
              motivo: `Coinciden monto exacto y moneda ${cuota.moneda} dentro de ±20 días del vencimiento (${dias} d).`,
              confianza: "BAJA",
              diferenciaDias: dias,
            },
          });
        }
      }
    }

    // 3. Salidas no bancarias: Abonos a partícipes (solo vínculo auditado; no cambia Abono.estado).
    if (esCargo) {
      for (const abono of entrada.abonos) {
        if (abono.fondoId !== mov.fondoId || abono.moneda !== mov.moneda) continue;
        if (!montosIgualesExactos(montoAbs, abono.monto)) continue;

        const dias = diferenciaDiasUtc(mov.fecha, abono.fechaReferencia);
        const coincideTitular = contienePistaTitular(textoNorm, abono.titularNombre);
        const coincideCodigo = contieneReferencia(textoCompacto, abono.suscripcionCodigoCorto);
        const tipoEtiqueta =
          abono.tipo === "INTERES" ? "interés" : abono.tipo === "CAPITAL" ? "capital" : "dividendo";

        if (dias <= 5) {
          propuestas.push({
            movimientoId: mov.id,
            claveCandidato: `ABONO:${abono.id}`,
            puntuacionReferencia: coincideCodigo ? 0 : coincideTitular ? 1 : 2,
            fechaMovimientoMs: mov.fecha.getTime(),
            sugerencia: {
              tipo: "ABONO",
              entidadId: abono.id,
              etiqueta: `Abono (${tipoEtiqueta}) · ${abono.titularNombre} (${abono.documentoEnmascarado})`,
              motivo:
                coincideCodigo || coincideTitular
                  ? `Coinciden monto exacto, moneda ${abono.moneda}, titular o referencia y fecha (${dias} d).`
                  : `Coinciden monto exacto y moneda ${abono.moneda} dentro de ±5 días (${dias} d).`,
              confianza: coincideCodigo || coincideTitular ? "ALTA" : "MEDIA",
              diferenciaDias: dias,
            },
          });
        } else if (dias <= 15) {
          propuestas.push({
            movimientoId: mov.id,
            claveCandidato: `ABONO:${abono.id}`,
            puntuacionReferencia: 3,
            fechaMovimientoMs: mov.fecha.getTime(),
            sugerencia: {
              tipo: "ABONO",
              entidadId: abono.id,
              etiqueta: `Abono (${tipoEtiqueta}) · ${abono.titularNombre} (${abono.documentoEnmascarado})`,
              motivo: `Coinciden monto exacto y moneda ${abono.moneda} dentro de ±15 días (${dias} d).`,
              confianza: "BAJA",
              diferenciaDias: dias,
            },
          });
        }
      }
    }
  }

  // Asignación 1 a 1 greedy priorizando confianza, calidad de referencia y menor desfase de días.
  propuestas.sort((a, b) => {
    const confDiff =
      PRIORIDAD_CONFIANZA[a.sugerencia.confianza] - PRIORIDAD_CONFIANZA[b.sugerencia.confianza];
    if (confDiff !== 0) return confDiff;

    if (a.puntuacionReferencia !== b.puntuacionReferencia) {
      return a.puntuacionReferencia - b.puntuacionReferencia;
    }

    const diasA = a.sugerencia.diferenciaDias ?? 9999;
    const diasB = b.sugerencia.diferenciaDias ?? 9999;
    if (diasA !== diasB) return diasA - diasB;

    const tipoDiff = PRIORIDAD_TIPO[a.sugerencia.tipo] - PRIORIDAD_TIPO[b.sugerencia.tipo];
    if (tipoDiff !== 0) return tipoDiff;

    return a.fechaMovimientoMs - b.fechaMovimientoMs;
  });

  const candidatosUsados = new Set<string>();
  for (const propuesta of propuestas) {
    if (sugerencias.has(propuesta.movimientoId)) continue;
    if (candidatosUsados.has(propuesta.claveCandidato)) continue;
    sugerencias.set(propuesta.movimientoId, propuesta.sugerencia);
    candidatosUsados.add(propuesta.claveCandidato);
    // Si encontró coincidencia exacta asignable, descartamos cualquier diferencia menor.
    diferencias.delete(propuesta.movimientoId);
  }

  return { sugerencias, diferencias };
}
