import type { DecisionVotoComiteCodigo, ResultadoCalculoVotacion } from "./types";

export interface VotoResumenInput {
  usuarioId: string;
  usuarioNombre: string;
  decision: DecisionVotoComiteCodigo;
  condicion: string | null;
}

export interface ResultadoConteoVotacion {
  totalMiembros: number;
  umbralMayoria: number;
  votosEmitidos: number;
  votosAprobar: number;
  votosCondiciones: number;
  votosRechazar: number;
  votosAFavor: number;
  resultado: ResultadoCalculoVotacion;
  condicionesConsolidadas: string | null;
}

/**
 * Calcula la mayoría absoluta (más de la mitad): floor(n / 2) + 1.
 * Devuelve 0 cuando no hay miembros asignados.
 */
export function calcularMayoriaMinima(totalMiembros: number): number {
  const n = Math.trunc(totalMiembros);
  if (!Number.isFinite(n) || n <= 0) {
    return 0;
  }
  return Math.floor(n / 2) + 1;
}

/**
 * Verifica si la lista de miembros presentes alcanza el quórum requerido.
 * Elimina duplicados y considera únicamente IDs elegibles del fondo.
 */
export function validarQuorumConfirmado(
  miembrosElegiblesIds: readonly string[],
  miembrosPresentesIds: readonly string[],
  quorumRequerido?: number,
): {
  valido: boolean;
  requerido: number;
  presentesUnicos: string[];
} {
  const elegibles = new Set(miembrosElegiblesIds);
  const presentesUnicos = Array.from(
    new Set(miembrosPresentesIds.map((id) => id.trim()).filter((id) => elegibles.has(id))),
  );
  const minimoCalculado = calcularMayoriaMinima(elegibles.size);
  const requerido = quorumRequerido && quorumRequerido > 0 ? quorumRequerido : minimoCalculado;
  return {
    valido: elegibles.size > 0 && requerido > 0 && presentesUnicos.length >= requerido,
    requerido,
    presentesUnicos,
  };
}

/**
 * Evalúa los votos de una operación para la versión vigente de la presentación.
 * - Si los votos a favor (APROBAR + APROBAR_CON_CONDICIONES) alcanzan mayoría:
 *   - Si existe al menos un voto con condiciones, resultado = APROBADO_CON_CONDICIONES.
 *   - Caso contrario, resultado = APROBADO.
 * - Si RECHAZAR alcanza mayoría, resultado = RECHAZADO.
 * - Si todos los miembros votaron sin alcanzar mayoría, resultado = EMPATE.
 * - En otro caso, resultado = PENDIENTE.
 */
export function calcularResultadoVotacion(
  totalMiembros: number,
  votos: readonly VotoResumenInput[],
): ResultadoConteoVotacion {
  const total = Math.max(0, Math.trunc(totalMiembros));
  const umbralMayoria = calcularMayoriaMinima(total);

  let votosAprobar = 0;
  let votosCondiciones = 0;
  let votosRechazar = 0;
  const listaCondiciones: string[] = [];

  for (const voto of votos) {
    if (voto.decision === "APROBAR") {
      votosAprobar += 1;
    } else if (voto.decision === "APROBAR_CON_CONDICIONES") {
      votosCondiciones += 1;
      const texto = voto.condicion?.trim();
      if (texto) {
        listaCondiciones.push(`${voto.usuarioNombre}: ${texto}`);
      }
    } else if (voto.decision === "RECHAZAR") {
      votosRechazar += 1;
    }
  }

  const votosAFavor = votosAprobar + votosCondiciones;
  const votosEmitidos = votosAFavor + votosRechazar;

  let resultado: ResultadoCalculoVotacion;
  if (total === 0) {
    resultado = "SIN_MIEMBROS";
  } else if (votosAFavor >= umbralMayoria) {
    resultado = votosCondiciones > 0 ? "APROBADO_CON_CONDICIONES" : "APROBADO";
  } else if (votosRechazar >= umbralMayoria) {
    resultado = "RECHAZADO";
  } else if (votosEmitidos >= total) {
    resultado = "EMPATE";
  } else {
    resultado = "PENDIENTE";
  }

  const condicionesConsolidadas =
    resultado === "APROBADO_CON_CONDICIONES" && listaCondiciones.length > 0
      ? listaCondiciones.join("\n")
      : null;

  return {
    totalMiembros: total,
    umbralMayoria,
    votosEmitidos,
    votosAprobar,
    votosCondiciones,
    votosRechazar,
    votosAFavor,
    resultado,
    condicionesConsolidadas,
  };
}
