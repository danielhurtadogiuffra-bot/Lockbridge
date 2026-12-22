import crypto from "node:crypto";
import { Prisma } from "@prisma/client";
import type {
  EntradaVerificacionIdentidad,
  ProveedorIdentidad,
  ResultadoIdentidad,
  ResultadoVerificacionIdentidad,
} from "./types";

function detectarEscenarioSimulado(entrada: EntradaVerificacionIdentidad): ResultadoIdentidad {
  const nombres = [
    entrada.dniAnverso.nombreArchivo,
    entrada.dniReverso.nombreArchivo,
    entrada.selfiePruebaVida.nombreArchivo,
  ]
    .join(" ")
    .toLowerCase();

  if (nombres.includes("rechazada") || nombres.includes("rechazo")) {
    return "RECHAZADA";
  }
  if (nombres.includes("observada") || nombres.includes("observar")) {
    return "OBSERVADA";
  }
  return "VERIFICADA";
}

/**
 * Adaptador simulado para desarrollo local y pruebas automatizadas.
 * No realiza llamadas HTTP externas ni almacena datos reales ni biométricos.
 */
export class ProveedorIdentidadSimulado implements ProveedorIdentidad {
  readonly tipo = "SIMULADO" as const;

  async verificarIdentidad(
    entrada: EntradaVerificacionIdentidad,
  ): Promise<ResultadoVerificacionIdentidad> {
    const escenario = detectarEscenarioSimulado(entrada);
    const fechaValidacion = new Date();
    const sufijo = crypto
      .createHash("sha256")
      .update(`${entrada.solicitudId}:${entrada.usuarioId}`)
      .digest("hex")
      .slice(0, 10)
      .toUpperCase();

    if (escenario === "RECHAZADA") {
      return {
        proveedor: this.tipo,
        referenciaExterna: `SIM-RENIEC-${sufijo}`,
        resultado: "RECHAZADA",
        puntajeCoincidencia: new Prisma.Decimal("42.10"),
        documentoVigente: false,
        fechaValidacion,
        detalleInterno: {
          modo: "SIMULADO",
          escenario: "RECHAZADA",
          pruebaVida: "NO_CONCLUYENTE",
          reniecSimulado: true,
          nota: "Escenario controlado del adaptador simulado sin llamadas externas.",
        },
      };
    }

    if (escenario === "OBSERVADA") {
      return {
        proveedor: this.tipo,
        referenciaExterna: `SIM-RENIEC-${sufijo}`,
        resultado: "OBSERVADA",
        puntajeCoincidencia: new Prisma.Decimal("76.40"),
        documentoVigente: true,
        fechaValidacion,
        detalleInterno: {
          modo: "SIMULADO",
          escenario: "OBSERVADA",
          pruebaVida: "REVISAR",
          reniecSimulado: true,
          nota: "Escenario controlado del adaptador simulado sin llamadas externas.",
        },
      };
    }

    return {
      proveedor: this.tipo,
      referenciaExterna: `SIM-RENIEC-${sufijo}`,
      resultado: "VERIFICADA",
      puntajeCoincidencia: new Prisma.Decimal("98.60"),
      documentoVigente: true,
      fechaValidacion,
      detalleInterno: {
        modo: "SIMULADO",
        escenario: "VERIFICADA",
        pruebaVida: "APROBADA",
        reniecSimulado: true,
        nota: "Escenario controlado del adaptador simulado sin llamadas externas.",
      },
    };
  }
}
