import type { Prisma } from "@prisma/client";

export type ProveedorIdentidadTipo = "SIMULADO" | "DIDIT" | "VERIDAS" | "AUTENTIKAR" | "SOVOS";

export type ResultadoIdentidad = "PENDIENTE" | "VERIFICADA" | "OBSERVADA" | "RECHAZADA";

export interface ArchivoEvidenciaEntrada {
  nombreArchivo: string;
  mimeType: string;
  contenido: Buffer;
}

export interface EntradaVerificacionIdentidad {
  solicitudId: string;
  usuarioId: string;
  tipoDocumento: "DNI" | "CE" | "RUC";
  numeroDocumento: string;
  nombres: string;
  apellidos: string;
  dniAnverso: ArchivoEvidenciaEntrada;
  dniReverso: ArchivoEvidenciaEntrada;
  selfiePruebaVida: ArchivoEvidenciaEntrada;
}

export interface ResultadoVerificacionIdentidad {
  proveedor: ProveedorIdentidadTipo;
  referenciaExterna: string;
  resultado: ResultadoIdentidad;
  puntajeCoincidencia: Prisma.Decimal | null;
  documentoVigente: boolean | null;
  fechaValidacion: Date;
  detalleInterno: Record<string, unknown>;
}

export interface ProveedorIdentidad {
  readonly tipo: ProveedorIdentidadTipo;
  verificarIdentidad(
    entrada: EntradaVerificacionIdentidad,
  ): Promise<ResultadoVerificacionIdentidad>;
}

export class ErrorProveedorIdentidad extends Error {
  readonly proveedor: string;
  readonly codigo: "PROVEEDOR_NO_CONFIGURADO" | "PROVEEDOR_INVALIDO" | "ERROR_VERIFICACION";

  constructor(
    mensaje: string,
    proveedor: string,
    codigo: "PROVEEDOR_NO_CONFIGURADO" | "PROVEEDOR_INVALIDO" | "ERROR_VERIFICACION",
  ) {
    super(mensaje);
    this.name = "ErrorProveedorIdentidad";
    this.proveedor = proveedor;
    this.codigo = codigo;
  }
}

const MAPA_PROVEEDORES: Record<string, ProveedorIdentidadTipo> = {
  simulado: "SIMULADO",
  didit: "DIDIT",
  veridas: "VERIDAS",
  autentikar: "AUTENTIKAR",
  sovos: "SOVOS",
};

export function resolverTipoProveedorIdentidad(
  env: Readonly<Record<string, string | undefined>> = process.env,
): ProveedorIdentidadTipo {
  const crudo = env.IDENTIDAD_PROVEEDOR?.trim().toLowerCase();
  if (!crudo) {
    return "SIMULADO";
  }

  const resuelto = MAPA_PROVEEDORES[crudo];
  if (!resuelto) {
    throw new ErrorProveedorIdentidad(
      `Proveedor de identidad no reconocido en IDENTIDAD_PROVEEDOR: ${crudo}. Valores válidos: simulado, didit, veridas, autentikar, sovos.`,
      crudo,
      "PROVEEDOR_INVALIDO",
    );
  }
  return resuelto;
}
