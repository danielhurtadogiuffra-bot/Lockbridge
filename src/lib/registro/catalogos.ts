import type {
  EstadoAlta,
  MonedaCuenta,
  OrigenFondos,
  PerfilResultado,
  RespuestasPerfilInversionista,
  TipoCuentaBancaria,
  TipoDocumentoCliente,
} from "./types";

export interface OpcionCatalogo<T extends string = string> {
  readonly valor: T;
  readonly etiqueta: string;
}

export const OPCIONES_TIPO_DOCUMENTO: readonly OpcionCatalogo<TipoDocumentoCliente>[] = [
  { valor: "DNI", etiqueta: "DNI" },
  { valor: "CE", etiqueta: "Carné de extranjería" },
  { valor: "RUC", etiqueta: "RUC (persona jurídica)" },
];

export const OPCIONES_ORIGEN_FONDOS: readonly OpcionCatalogo<OrigenFondos>[] = [
  { valor: "INGRESOS_TRABAJO", etiqueta: "Ingresos por trabajo" },
  { valor: "AHORROS", etiqueta: "Ahorros" },
  { valor: "VENTA_INMUEBLE", etiqueta: "Venta de inmueble" },
  { valor: "UTILIDADES_EMPRESA", etiqueta: "Utilidades de empresa" },
  { valor: "HERENCIA", etiqueta: "Herencia" },
  { valor: "OTRO", etiqueta: "Otro origen lícito" },
];

export const OPCIONES_TIPO_CUENTA: readonly OpcionCatalogo<TipoCuentaBancaria>[] = [
  { valor: "AHORROS", etiqueta: "Ahorros" },
  { valor: "CORRIENTE", etiqueta: "Corriente" },
];

export const OPCIONES_MONEDA_CUENTA: readonly OpcionCatalogo<MonedaCuenta>[] = [
  { valor: "PEN", etiqueta: "Soles (PEN)" },
  { valor: "USD", etiqueta: "Dólares (USD)" },
];

export const BANCOS_PERU: readonly string[] = [
  "BCP",
  "Interbank",
  "BBVA",
  "Scotiabank",
  "BanBif",
  "Banco Pichincha",
  "Mibanco",
];

export const ETIQUETA_ESTADO_ALTA: Record<EstadoAlta, string> = {
  CORREO_PENDIENTE: "Correo pendiente de verificación",
  EN_COMPLETADO: "En completado",
  PENDIENTE_VERIFICACION: "Pendiente de verificación",
  APROBADO: "Alta aprobada",
  OBSERVADO: "Con observaciones",
  RECHAZADO: "Alta rechazada",
};

export const ETIQUETA_PERFIL_RESULTADO: Record<PerfilResultado, string> = {
  CONSERVADOR: "Conservador",
  MODERADO: "Moderado",
  DINAMICO: "Dinámico",
};

export interface OpcionPreguntaPerfil {
  readonly valor: string;
  readonly etiqueta: string;
  readonly puntaje: number;
}

export interface DefinicionPreguntaPerfil {
  readonly campo: keyof RespuestasPerfilInversionista;
  readonly pregunta: string;
  readonly ayuda?: string;
  readonly opciones: readonly OpcionPreguntaPerfil[];
}

export const PREGUNTAS_PERFIL_INVERSIONISTA: readonly DefinicionPreguntaPerfil[] = [
  {
    campo: "experiencia",
    pregunta: "¿Has invertido antes en fondos, acciones o bonos?",
    opciones: [
      { valor: "NINGUNA", etiqueta: "No, es mi primera experiencia", puntaje: 1 },
      { valor: "MENOS_3_ANIOS", etiqueta: "Sí, menos de 3 años", puntaje: 2 },
      { valor: "MAS_3_ANIOS", etiqueta: "Sí, más de 3 años", puntaje: 3 },
    ],
  },
  {
    campo: "reaccionCaida",
    pregunta: "Si el valor de una inversión retrocede 15 % en un año, ¿qué harías?",
    opciones: [
      { valor: "RESCATO", etiqueta: "Rescataría lo disponible", puntaje: 1 },
      { valor: "ESPERO", etiqueta: "Esperaría unos meses", puntaje: 2 },
      { valor: "MANTENGO", etiqueta: "Mantengo hasta el vencimiento", puntaje: 3 },
    ],
  },
  {
    campo: "proporcionPatrimonio",
    pregunta: "¿Qué parte de tu patrimonio destinarías a este tipo de inversión?",
    opciones: [
      { valor: "MAS_50", etiqueta: "Más de 50 %", puntaje: 1 },
      { valor: "ENTRE_20_50", etiqueta: "Entre 20 % y 50 %", puntaje: 2 },
      { valor: "MENOS_20", etiqueta: "Menos de 20 %", puntaje: 3 },
    ],
  },
  {
    campo: "horizonte",
    pregunta: "¿Cuál es tu horizonte de permanencia habitual?",
    ayuda: "Los fondos cerrados devuelven el capital al vencimiento según el reglamento.",
    opciones: [
      { valor: "CORTO", etiqueta: "Menos de 18 meses", puntaje: 1 },
      { valor: "MEDIO", etiqueta: "Entre 18 y 36 meses", puntaje: 2 },
      { valor: "LARGO", etiqueta: "Más de 36 meses", puntaje: 3 },
    ],
  },
  {
    campo: "objetivo",
    pregunta: "¿Cuál es tu prioridad principal al invertir?",
    opciones: [
      {
        valor: "ESTABILIDAD",
        etiqueta: "Estabilidad y flujos periódicos",
        puntaje: 1,
      },
      {
        valor: "EQUILIBRIO",
        etiqueta: "Equilibrio entre flujos y crecimiento",
        puntaje: 2,
      },
      {
        valor: "CRECIMIENTO",
        etiqueta: "Mayor rentabilidad objetivo",
        puntaje: 3,
      },
    ],
  },
];

export const RESPUESTAS_PERFIL_INICIALES: RespuestasPerfilInversionista = {
  experiencia: "MENOS_3_ANIOS",
  reaccionCaida: "ESPERO",
  proporcionPatrimonio: "ENTRE_20_50",
  horizonte: "MEDIO",
  objetivo: "EQUILIBRIO",
};

export const VIGENCIA_FICHA_MESES = 12;
export const DIAS_AVISO_VENCIMIENTO_FICHA = 30;
