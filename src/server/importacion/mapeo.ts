/**
 * Configuración única de mapeo de columnas para la importación del tracker de cuotas desde Excel (.xlsx).
 *
 * Cuando llegue el Excel real de backoffice, solo edita este archivo para ajustar:
 * - `hojaPreferida`: nombre exacto de la pestaña si el archivo tiene varias (null = primera hoja).
 * - `filaEncabezados`: número de fila (base 1) donde están los títulos de columna.
 * - `alias`: variantes aceptadas para cada encabezado (la comparación ignora tildes, mayúsculas,
 *   guiones bajos, guiones y espacios repetidos).
 *
 * Columnas esperadas por fila (una fila representa un aporte de un partícipe a un fondo en una fecha):
 * 1. `codigoFondo` (requerida): código único del fondo registrado en la plataforma. Ej: `FND-AND-01`.
 * 2. `correoParticipe` (requerida): correo electrónico identificador del partícipe (clave natural de upsert).
 *    Ej: `inversionista@ejemplo.pe`.
 * 3. `nombreParticipe` (requerida): nombre completo o razón social del partícipe.
 * 4. `tipoPersona` (requerida): `NATURAL` (o `PN`, `Persona natural`) / `JURIDICA` (o `PJ`, `Persona jurídica`).
 * 5. `documentoEnmascarado` (requerida): documento en formato enmascarado. Nunca subir DNIs o RUCs reales sin autorización.
 *    Ej: `DNI ····4821` o `RUC 20······142`.
 * 6. `fecha` (requerida): fecha del aporte y del valor cuota. Acepta celda de fecha Excel, `YYYY-MM-DD` o `DD/MM/YYYY`.
 * 7. `moneda` (requerida): código de moneda explícito (`PEN` o `USD`). Debe coincidir con la moneda del fondo.
 * 8. `montoAporte` (requerida): monto numérico positivo del aporte (precisión Decimal, hasta 2 decimales).
 * 9. `valorCuota` (requerida): valor cuota numérico positivo vigente en esa fecha (precisión Decimal, hasta 8 decimales).
 * 10. `cuotasEmitidas` (opcional): número de cuotas emitidas. Si se omite o queda vacía, se calcula como
 *     `montoAporte / valorCuota` redondeado a 8 decimales (`ROUND_HALF_UP`). Si se informa, se valida coherencia.
 */

import type { CampoImportacion, DefinicionColumnaMapeo } from "./types";

export const CONFIG_LECTURA_EXCEL = {
  /** Nombre de hoja a leer. Si es `null`, se usa la primera hoja disponible del libro. */
  hojaPreferida: null as string | null,
  /** Fila (1-indexed) donde se ubican los encabezados de columna. */
  filaEncabezados: 1,
  /** Tamaño máximo permitido para el archivo Excel en bytes (10 MB). */
  tamanoMaximoBytes: 10 * 1024 * 1024,
  /** Cantidad máxima de filas de datos permitidas por importación. */
  maximoFilasDatos: 10_000,
} as const;

export const MAPEO_COLUMNAS: readonly DefinicionColumnaMapeo[] = [
  {
    campo: "codigoFondo",
    etiqueta: "Código Fondo",
    requerido: true,
    descripcion: "Código único del fondo registrado en la plataforma.",
    ejemplo: "FND-AND-01",
    alias: [
      "codigo_fondo",
      "codigo fondo",
      "cod_fondo",
      "cod fondo",
      "codigo del fondo",
      "fondo",
      "id_fondo",
    ],
  },
  {
    campo: "correoParticipe",
    etiqueta: "Correo Partícipe",
    requerido: true,
    descripcion: "Correo electrónico identificador del partícipe.",
    ejemplo: "inversionista@ejemplo.pe",
    alias: [
      "correo_participe",
      "correo participe",
      "correo",
      "email_participe",
      "email participe",
      "email",
      "correo electronico",
      "mail",
    ],
  },
  {
    campo: "nombreParticipe",
    etiqueta: "Nombre Partícipe",
    requerido: true,
    descripcion: "Nombre completo o razón social del partícipe.",
    ejemplo: "Diego Morales Salas",
    alias: [
      "nombre_participe",
      "nombre participe",
      "participe",
      "inversionista",
      "nombre",
      "nombre_completo",
      "nombre completo",
      "razon_social",
      "razon social",
      "nombre o razon social",
    ],
  },
  {
    campo: "tipoPersona",
    etiqueta: "Tipo Persona",
    requerido: true,
    descripcion: "Clasificación del partícipe: NATURAL o JURIDICA.",
    ejemplo: "NATURAL",
    alias: ["tipo_persona", "tipo persona", "tipo de persona", "persona", "tipo"],
  },
  {
    campo: "documentoEnmascarado",
    etiqueta: "Documento Enmascarado",
    requerido: true,
    descripcion: "Identificación enmascarada del partícipe (DNI o RUC).",
    ejemplo: "DNI ····4821",
    alias: [
      "documento_enmascarado",
      "documento enmascarado",
      "documento",
      "doc",
      "dni_ruc",
      "dni/ruc",
      "nro_documento",
      "nro documento",
      "numero documento",
    ],
  },
  {
    campo: "fecha",
    etiqueta: "Fecha",
    requerido: true,
    descripcion: "Fecha del aporte y del valor cuota (YYYY-MM-DD, DD/MM/YYYY o fecha Excel).",
    ejemplo: "2026-12-15",
    alias: [
      "fecha",
      "fecha_aporte",
      "fecha aporte",
      "fecha_operacion",
      "fecha operacion",
      "fecha_valor",
      "fecha valor",
      "fecha suscripcion",
    ],
  },
  {
    campo: "moneda",
    etiqueta: "Moneda",
    requerido: true,
    descripcion: "Moneda explícita del aporte: PEN o USD. Debe coincidir con la del fondo.",
    ejemplo: "PEN",
    alias: ["moneda", "divisa", "mon"],
  },
  {
    campo: "montoAporte",
    etiqueta: "Monto Aporte",
    requerido: true,
    descripcion: "Importe numérico positivo del aporte (Decimal, 2 decimales).",
    ejemplo: "25000.00",
    alias: [
      "monto_aporte",
      "monto aporte",
      "monto",
      "aporte",
      "importe",
      "monto_invertido",
      "monto invertido",
      "importe aporte",
    ],
  },
  {
    campo: "valorCuota",
    etiqueta: "Valor Cuota",
    requerido: true,
    descripcion: "Valor cuota numérico positivo en la fecha del aporte (Decimal, 8 decimales).",
    ejemplo: "113.85000000",
    alias: [
      "valor_cuota",
      "valor cuota",
      "vc",
      "precio_cuota",
      "precio cuota",
      "cuota_valor",
      "valor de cuota",
    ],
  },
  {
    campo: "cuotasEmitidas",
    etiqueta: "Cuotas Emitidas",
    requerido: false,
    descripcion:
      "Opcional. Si queda vacía se calcula como montoAporte / valorCuota a 8 decimales (ROUND_HALF_UP).",
    ejemplo: "219.58717611",
    alias: [
      "cuotas_emitidas",
      "cuotas emitidas",
      "cuotas",
      "nro_cuotas",
      "nro cuotas",
      "cantidad_cuotas",
      "cantidad cuotas",
      "numero cuotas",
    ],
  },
];

export const COLUMNAS_REQUERIDAS: readonly CampoImportacion[] = MAPEO_COLUMNAS.filter(
  (columna) => columna.requerido,
).map((columna) => columna.campo);

export const ETIQUETA_CAMPO: Record<CampoImportacion, string> = MAPEO_COLUMNAS.reduce(
  (acc, columna) => {
    acc[columna.campo] = columna.etiqueta;
    return acc;
  },
  {} as Record<CampoImportacion, string>,
);

/**
 * Normaliza un encabezado para compararlo de forma tolerante contra los alias configurados.
 */
export function normalizarEncabezado(valor: string): string {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[_\-/.]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const INDICE_ALIAS = new Map<string, CampoImportacion>();
for (const definicion of MAPEO_COLUMNAS) {
  INDICE_ALIAS.set(normalizarEncabezado(definicion.campo), definicion.campo);
  INDICE_ALIAS.set(normalizarEncabezado(definicion.etiqueta), definicion.campo);
  for (const alias of definicion.alias) {
    INDICE_ALIAS.set(normalizarEncabezado(alias), definicion.campo);
  }
}

export function resolverCampoPorEncabezado(encabezado: string): CampoImportacion | null {
  const normalizado = normalizarEncabezado(encabezado);
  if (!normalizado) {
    return null;
  }
  return INDICE_ALIAS.get(normalizado) ?? null;
}
