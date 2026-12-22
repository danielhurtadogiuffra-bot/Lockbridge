import {
  formatearFechaLegalSuscripcion,
  formatearMontoSuscripcion,
  formatearPorcentajeSuscripcion,
  nombreMonedaSuscripcion,
} from "./calculos";
import type {
  DatosPlantillaSuscripcion,
  DocumentoSuscripcionGenerado,
  MonedaSuscripcion,
  TipoRentaSuscripcion,
} from "./types";
import { construirNombreArchivoDocumento } from "./calculos";

const ETIQUETA_ORIGEN_FONDOS: Record<string, string> = {
  INGRESOS_TRABAJO: "Ingresos por trabajo dependiente o independiente",
  VENTA_INMUEBLE: "Venta de inmueble",
  HERENCIA: "Herencia o sucesión",
  AHORROS: "Ahorros acumulados",
  UTILIDADES_EMPRESA: "Utilidades o dividendos empresariales",
  OTRO: "Otro origen lícito declarado",
};

function describirMonedaLegal(moneda: MonedaSuscripcion): string {
  return moneda === "PEN"
    ? "soles (PEN), moneda de curso legal en la República del Perú"
    : "dólares de los Estados Unidos de América (USD)";
}

function clausulasPorTipoRenta(
  tipoRenta: TipoRentaSuscripcion,
  tasaObjetivoTexto: string,
  frecuenciaPagos: string | null,
  plazoMeses: number,
  moneda: MonedaSuscripcion,
): { encabezado: string; parrafos: string[] } {
  if (tipoRenta === "FIJA") {
    const frecuencia = frecuenciaPagos?.trim() || "según cronograma del reglamento del fondo";
    return {
      encabezado: "Cláusula tercera · Modalidad de renta fija y rentabilidad objetivo",
      parrafos: [
        `El Fondo opera bajo modalidad de renta fija en ${nombreMonedaSuscripcion(moneda)}, con una rentabilidad objetivo referencial de ${tasaObjetivoTexto} anual, sujeta a las condiciones económicas del fondo y a las garantías reales y fiduciarias constituidas a su favor.`,
        `Los abonos de rendimientos se programan con frecuencia ${frecuencia.toLowerCase()}, durante el plazo referencial de ${plazoMeses} meses, conforme al desempeño efectivo de las operaciones respaldadas por garantías.`,
        "Esta plantilla es un modelo referencial ficticio para entorno de desarrollo y pruebas. El partícipe reconoce que la rentabilidad objetivo es una estimación referencial sujeta al desempeño efectivo de las operaciones respaldadas por garantías.",
      ],
    };
  }

  return {
    encabezado: "Cláusula tercera · Modalidad de renta variable y esquema de resultados",
    parrafos: [
      `El Fondo opera bajo modalidad de renta variable en ${nombreMonedaSuscripcion(moneda)}, con una rentabilidad objetivo referencial de ${tasaObjetivoTexto} anual, dependiente del avance, cobranza y cierre de las operaciones y proyectos respaldados por garantías que integran el portafolio.`,
      `Las distribuciones y eventuales retornos de capital siguen el orden de prelación o cascada previsto en el Reglamento de Participación durante el plazo referencial de ${plazoMeses} meses.`,
      "Esta plantilla es un modelo referencial ficticio para entorno de desarrollo y pruebas. El partícipe reconoce que los resultados variables pueden diferir de la rentabilidad objetivo estimada.",
    ],
  };
}

function construirContratoSuscripcion(
  datos: DatosPlantillaSuscripcion,
): DocumentoSuscripcionGenerado {
  const fechaLegal = formatearFechaLegalSuscripcion(datos.fecha);
  const montoTexto = formatearMontoSuscripcion(datos.monto, datos.fondoMoneda);
  const tasaTexto = formatearPorcentajeSuscripcion(datos.fondoTasaObjetivoPct, 1);
  const tipoContratoEtiqueta = datos.fondoTipoRenta === "FIJA" ? "renta fija" : "renta variable";

  return {
    tipo: "CONTRATO_SUSCRIPCION",
    titulo: `Contrato de suscripción de cuotas (${tipoContratoEtiqueta} · ${datos.fondoMoneda})`,
    subtitulo: `${datos.fondoNombre} (${datos.fondoCodigo}) · Ref. ${datos.codigoReferenciaAporte}`,
    codigoDocumento: `CTR-${datos.fondoCodigo}-${datos.fondoTipoRenta}-${datos.fondoMoneda}`,
    nombreArchivo: construirNombreArchivoDocumento(
      "CONTRATO_SUSCRIPCION",
      datos.fondoCodigo,
      datos.codigoReferenciaAporte,
    ),
    mimeType: "application/pdf",
    fechaTextoLegal: fechaLegal,
    secciones: [
      {
        encabezado: "Comparecencia (modelo ficticio de desarrollo)",
        parrafos: [
          `Conste por el presente documento, emitido en Lima el ${fechaLegal}, la solicitud de suscripción de cuotas de participación entre Lockbridge Capital SAC, en su calidad de sociedad administradora del ${datos.fondoNombre} (código ${datos.fondoCodigo}), y ${datos.firmanteNombre}, identificado con ${datos.firmanteDocumentoEnmascarado}, correo ${datos.firmanteCorreo}, con domicilio en ${datos.firmanteDireccion || "Lima, Perú"}.`,
          datos.firmanteTipoPersona === "JURIDICA"
            ? "El suscriptor actúa en calidad de persona jurídica con alta previamente aprobada por cumplimiento."
            : "El suscriptor actúa por derecho propio como persona natural con alta previamente aprobada por cumplimiento.",
        ],
      },
      {
        encabezado: "Cláusula primera · Objeto y monto suscrito",
        parrafos: [
          `Por medio del presente contrato, usted solicita suscribir cuotas de participación del ${datos.fondoNombre} por el monto de ${montoTexto}, expresado en ${describirMonedaLegal(datos.fondoMoneda)}.`,
          "El número definitivo de cuotas de participación se determinará con el valor cuota vigente en la fecha en que backoffice confirme la recepción efectiva del aporte en la cuenta bancaria del fondo.",
        ],
      },
      {
        encabezado: "Cláusula segunda · Aporte directo a cuenta del fondo",
        parrafos: [
          `Usted realizará la transferencia directamente a la cuenta bancaria del fondo en ${datos.cuentaBanco} (${datos.cuentaNumeroEnmascarado}), en moneda ${datos.fondoMoneda}, indicando el código de referencia ${datos.codigoReferenciaAporte}.`,
          "La plataforma tecnológica de Lockbridge Capital SAC nunca recibe, retiene ni custodia dinero. Las cuotas de participación se emiten únicamente tras la verificación del abono bancario por parte de backoffice.",
        ],
      },
      clausulasPorTipoRenta(
        datos.fondoTipoRenta,
        tasaTexto,
        datos.frecuenciaPagos,
        datos.fondoPlazoMeses,
        datos.fondoMoneda,
      ),
      {
        encabezado: "Cláusula cuarta · Seguimiento e información al partícipe",
        parrafos: [
          "Lockbridge Capital SAC pondrá a su disposición el One Sheet mensual, el valor cuota actualizado, el cronograma referencial de pagos y la documentación vigente del fondo a través del portal del inversionista.",
          "Los encuentros informativos con los partícipes se realizan mediante sesiones de seguimiento periódicas convocadas por la administradora.",
        ],
      },
      {
        encabezado: "Cláusula quinta · Régimen de firma y ley aplicable",
        parrafos: [
          "Este documento constituye una plantilla ficticia redactada exclusivamente para validación funcional de la plataforma. En producción se empleará el contrato revisado por asesoría legal y la firma electrónica del proveedor habilitado.",
          `Cualquier comunicación vinculada a esta suscripción se regirá por las leyes de la República del Perú y se enviará al correo registrado ${datos.firmanteCorreo}.`,
        ],
      },
    ],
  };
}

function construirDeclaracionJurada(
  datos: DatosPlantillaSuscripcion,
): DocumentoSuscripcionGenerado {
  const fechaLegal = formatearFechaLegalSuscripcion(datos.fecha);
  const montoTexto = formatearMontoSuscripcion(datos.monto, datos.fondoMoneda);
  const origenTexto =
    (datos.firmanteOrigenFondos && ETIQUETA_ORIGEN_FONDOS[datos.firmanteOrigenFondos]) ||
    "Origen lícito declarado en la ficha de registro de cliente";

  return {
    tipo: "DECLARACION_JURADA_PARTICIPE",
    titulo: "Declaración jurada de partícipe",
    subtitulo: `${datos.fondoNombre} (${datos.fondoCodigo}) · Ref. ${datos.codigoReferenciaAporte}`,
    codigoDocumento: `DJ-${datos.fondoCodigo}-${datos.fondoMoneda}`,
    nombreArchivo: construirNombreArchivoDocumento(
      "DECLARACION_JURADA_PARTICIPE",
      datos.fondoCodigo,
      datos.codigoReferenciaAporte,
    ),
    mimeType: "application/pdf",
    fechaTextoLegal: fechaLegal,
    secciones: [
      {
        encabezado: "Declaración de identidad y veracidad",
        parrafos: [
          `Yo, ${datos.firmanteNombre}, identificado con ${datos.firmanteDocumentoEnmascarado}, declaro bajo juramento que los datos proporcionados en mi ficha de registro de cliente y en esta solicitud de suscripción por ${montoTexto} en el ${datos.fondoNombre} son verdaderos, completos y vigentes al ${fechaLegal}.`,
        ],
      },
      {
        encabezado: "Origen lícito de los fondos y condición PEP",
        parrafos: [
          `Declaro que el origen de los fondos destinados a este aporte proviene de actividades lícitas, específicamente: ${origenTexto}.`,
          datos.firmanteEsPep
            ? "Condición PEP declarada: Sí. Mantengo vigente el detalle informado durante mi proceso de debida diligencia ante el equipo de cumplimiento."
            : "Condición PEP declarada: No. Me comprometo a informar oportunamente cualquier cambio en dicha condición.",
          "Autorizo las verificaciones de debida diligencia y prevención de lavado de activos que correspondan según la normativa peruana vigente.",
        ],
      },
      {
        encabezado: "Comprensión de riesgos y protección de datos",
        parrafos: [
          "Declaro comprender que la rentabilidad objetivo informada no constituye una promesa de resultado, que las inversiones se encuentran respaldadas por garantías según la estructura de cada operación y que la plataforma no custodia fondos.",
          "Ratifico mi consentimiento para el tratamiento de mis datos personales conforme a la Ley 29733 y la política de privacidad aplicable a la administración del fondo.",
        ],
      },
    ],
  };
}

function construirConstanciaReglamento(
  datos: DatosPlantillaSuscripcion,
): DocumentoSuscripcionGenerado {
  const fechaLegal = formatearFechaLegalSuscripcion(datos.fecha);
  const montoTexto = formatearMontoSuscripcion(datos.monto, datos.fondoMoneda);
  const modalidadTexto = datos.fondoTipoRenta === "FIJA" ? "renta fija" : "renta variable";

  return {
    tipo: "CONSTANCIA_REGLAMENTO",
    titulo: "Constancia de recepción del reglamento",
    subtitulo: `${datos.fondoNombre} (${datos.fondoCodigo}) · Ref. ${datos.codigoReferenciaAporte}`,
    codigoDocumento: `REG-${datos.fondoCodigo}-${datos.fondoMoneda}`,
    nombreArchivo: construirNombreArchivoDocumento(
      "CONSTANCIA_REGLAMENTO",
      datos.fondoCodigo,
      datos.codigoReferenciaAporte,
    ),
    mimeType: "application/pdf",
    fechaTextoLegal: fechaLegal,
    secciones: [
      {
        encabezado: "Recepción y lectura del reglamento de participación",
        parrafos: [
          `Por medio de la presente constancia, emitida el ${fechaLegal}, ${datos.firmanteNombre} (${datos.firmanteDocumentoEnmascarado}) deja constancia de haber recibido y revisado el Reglamento de Participación y la información esencial del ${datos.fondoNombre} (${datos.fondoCodigo}).`,
          `La presente suscripción corresponde a un aporte solicitado de ${montoTexto} en modalidad de ${modalidadTexto}, con plazo referencial de ${datos.fondoPlazoMeses} meses y moneda ${datos.fondoMoneda}.`,
        ],
      },
      {
        encabezado: "Canales de seguimiento y custodia bancaria",
        parrafos: [
          `El suscriptor reconoce que los aportes se realizan únicamente hacia la cuenta bancaria del fondo (${datos.cuentaBanco} · ${datos.cuentaNumeroEnmascarado}) con la referencia ${datos.codigoReferenciaAporte}.`,
          "El suscriptor recibirá reportes periódicos (One Sheet mensual), actualizaciones de valor cuota y convocatorias a sesiones de seguimiento mediante los canales habilitados en el portal del inversionista.",
        ],
      },
      {
        encabezado: "Nota de entorno",
        parrafos: [
          "Documento generado mediante plantilla ficticia para fines de desarrollo y pruebas automatizadas de Lockbridge Capital SAC. El número de documento del firmante aparece enmascarado en la copia visible y en los registros de auditoría.",
        ],
      },
    ],
  };
}

export function generarDocumentosSuscripcion(
  datos: DatosPlantillaSuscripcion,
): DocumentoSuscripcionGenerado[] {
  return [
    construirContratoSuscripcion(datos),
    construirDeclaracionJurada(datos),
    construirConstanciaReglamento(datos),
  ];
}
