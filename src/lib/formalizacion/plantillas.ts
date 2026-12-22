import type { PlantillaItemFormalizacion, TipoOperacionFormalizacionCodigo } from "./types";

const ITEMS_PRESTAMO: readonly PlantillaItemFormalizacion[] = [
  {
    orden: 1,
    nombre: "Term sheet",
    firmantes: "Ambas partes",
    via: "FIRMA_ELECTRONICA",
    esOpcional: false,
  },
  {
    orden: 2,
    nombre: "Contrato de mutuo",
    firmantes: "Lockbridge, empresa",
    via: "NOTARIAL",
    esOpcional: false,
  },
  {
    orden: 3,
    nombre: "Pagaré y acuerdo de llenado",
    firmantes: "Empresa, aval",
    via: "NOTARIAL",
    esOpcional: false,
  },
  {
    orden: 4,
    nombre: "Constitución de hipoteca o garantía mobiliaria",
    firmantes: "Empresa",
    via: "NOTARIAL_SUNARP",
    esOpcional: false,
  },
  {
    orden: 5,
    nombre: "Fideicomiso de flujos (si aplica)",
    firmantes: "Empresa, fiduciaria, Lockbridge",
    via: "FIRMA_ELECTRONICA",
    esOpcional: true,
  },
  {
    orden: 6,
    nombre: "Póliza de seguro endosada al fondo",
    firmantes: "Empresa",
    via: "CARGA_PLATAFORMA",
    esOpcional: false,
  },
  {
    orden: 7,
    nombre: "Vigencias de poder de firmantes",
    firmantes: "Legal",
    via: "CARGA_PLATAFORMA",
    esOpcional: false,
  },
];

const ITEMS_COMUNES_TITULIZACION: readonly PlantillaItemFormalizacion[] = [
  {
    orden: 1,
    nombre: "Acto constitutivo del fideicomiso de titulización",
    firmantes: "Originador, sociedad titulizadora",
    via: "NOTARIAL",
    esOpcional: false,
  },
  {
    orden: 2,
    nombre: "Acta de aprobación del programa por el originador",
    firmantes: "Directorio del originador",
    via: "FIRMA_ELECTRONICA",
    esOpcional: false,
  },
  {
    orden: 3,
    nombre: "Transferencia de activos o flujos al patrimonio fideicometido",
    firmantes: "Originador, titulizadora",
    via: "NOTARIAL_SUNARP",
    esOpcional: false,
  },
  {
    orden: 4,
    nombre: "Contrato de servicios con la sociedad titulizadora",
    firmantes: "Lockbridge, titulizadora",
    via: "FIRMA_ELECTRONICA",
    esOpcional: false,
  },
  {
    orden: 5,
    nombre: "Expediente PLAFT del originador ante la titulizadora",
    firmantes: "Originador",
    via: "CARGA_PLATAFORMA",
    esOpcional: false,
  },
  {
    orden: 6,
    nombre: "Inscripción RUC del patrimonio y apertura de cuenta recaudadora",
    firmantes: "Titulizadora",
    via: "SUNAT_BANCO",
    esOpcional: false,
  },
];

const ITEMS_TITULIZACION_VARIABLE_CASCADA: readonly PlantillaItemFormalizacion[] = [
  ...ITEMS_COMUNES_TITULIZACION,
  {
    orden: 7,
    nombre: "Reglamento de la cascada de pagos",
    firmantes: "Titulizadora, Lockbridge",
    via: "FIRMA_ELECTRONICA",
    esOpcional: false,
  },
  {
    orden: 8,
    nombre: "Emisión de certificados de participación",
    firmantes: "Titulizadora",
    via: "REGISTRO_TITULIZADORA",
    esOpcional: false,
  },
];

const ITEMS_TITULIZACION_VARIABLE_PURA: readonly PlantillaItemFormalizacion[] = [
  ...ITEMS_COMUNES_TITULIZACION,
  {
    orden: 7,
    nombre: "Política de distribución de utilidad a prorrata",
    firmantes: "Titulizadora, Lockbridge",
    via: "FIRMA_ELECTRONICA",
    esOpcional: false,
  },
  {
    orden: 8,
    nombre: "Emisión de certificados de participación",
    firmantes: "Titulizadora",
    via: "REGISTRO_TITULIZADORA",
    esOpcional: false,
  },
];

const ITEMS_TITULIZACION_FIJA: readonly PlantillaItemFormalizacion[] = [
  ...ITEMS_COMUNES_TITULIZACION,
  {
    orden: 7,
    nombre: "Contrato de emisión y prospecto del bono",
    firmantes: "Titulizadora, originador",
    via: "FIRMA_ELECTRONICA",
    esOpcional: false,
  },
  {
    orden: 8,
    nombre: "Cronograma de cupones y amortización",
    firmantes: "Lockbridge",
    via: "PLATAFORMA",
    esOpcional: false,
  },
  {
    orden: 9,
    nombre: "Resguardos financieros (covenants) y garantías",
    firmantes: "Originador",
    via: "NOTARIAL",
    esOpcional: false,
  },
  {
    orden: 10,
    nombre: "Emisión y registro de los bonos",
    firmantes: "Titulizadora",
    via: "REGISTRO_TITULIZADORA",
    esOpcional: false,
  },
];

export const PLANTILLAS_FORMALIZACION: Record<
  TipoOperacionFormalizacionCodigo,
  readonly PlantillaItemFormalizacion[]
> = {
  PRESTAMO: ITEMS_PRESTAMO,
  TITULIZACION_VARIABLE_CASCADA: ITEMS_TITULIZACION_VARIABLE_CASCADA,
  TITULIZACION_VARIABLE_PURA: ITEMS_TITULIZACION_VARIABLE_PURA,
  TITULIZACION_FIJA: ITEMS_TITULIZACION_FIJA,
};

/**
 * Devuelve una copia de la plantilla de checklist de formalización según el tipo de operación.
 */
export function obtenerPlantillaFormalizacion(
  tipo: TipoOperacionFormalizacionCodigo,
): PlantillaItemFormalizacion[] {
  return PLANTILLAS_FORMALIZACION[tipo].map((item) => ({ ...item }));
}
