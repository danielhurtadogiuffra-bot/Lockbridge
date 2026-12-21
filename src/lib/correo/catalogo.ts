import type {
  DefinicionPlantillaCorreo,
  MapaDatosPlantilla,
  PlantillaCorreoCodigo,
  PreferenciasCorreoDTO,
} from "./types";

export const PREFERENCIAS_CORREO_POR_DEFECTO: PreferenciasCorreoDTO = {
  oneSheetMensual: true,
  avisoProximoAbono: true,
  invitacionEntrar: true,
  sesionSeguimiento: true,
  nuevasOportunidades: false,
};

export const CATALOGO_PLANTILLAS: readonly DefinicionPlantillaCorreo[] = [
  {
    codigo: "ONE_SHEET_MENSUAL",
    titulo: "One Sheet mensual",
    frecuencia: "Día 5 de cada mes",
    descripcion: "Resumen mensual de tu inversión con acceso directo al reporte en el portal.",
    obligatoria: false,
    campoPreferencia: "oneSheetMensual",
    tieneCifrasRendimiento: true,
    etiquetaBoton: "Ver mi inversión",
    rutaDestino: "/inversionista/one-sheet",
  },
  {
    codigo: "AVISO_PROXIMO_ABONO",
    titulo: "Aviso de próximo abono",
    frecuencia: "3 días antes de cada abono",
    descripcion: "Fecha programada, concepto y cuenta de destino registrada para tu próximo abono.",
    obligatoria: false,
    campoPreferencia: "avisoProximoAbono",
    tieneCifrasRendimiento: false,
    etiquetaBoton: "Ver mi cartera",
    rutaDestino: "/inversionista",
  },
  {
    codigo: "CONFIRMACION_ABONO",
    titulo: "Confirmación de abono",
    frecuencia: "Cuando se confirma el pago",
    descripcion: "Aviso del abono registrado y enlace para revisar la constancia en el portal.",
    obligatoria: true,
    campoPreferencia: null,
    tieneCifrasRendimiento: false,
    etiquetaBoton: "Ver constancia en el portal",
    rutaDestino: "/inversionista",
  },
  {
    codigo: "INVITACION_ENTRAR",
    titulo: "Invitación a entrar",
    frecuencia: "60 días sin ingresar al portal",
    descripcion: "Recordatorio sobrio para revisar la evolución de tu cartera y documentos.",
    obligatoria: false,
    campoPreferencia: "invitacionEntrar",
    tieneCifrasRendimiento: true,
    etiquetaBoton: "Ingresar a Mi cartera",
    rutaDestino: "/inversionista",
  },
  {
    codigo: "HECHO_RELEVANTE",
    titulo: "Hecho relevante",
    frecuencia: "Cuando se publica un hecho relevante",
    descripcion: "Comunicación informativa sobre el fondo o proyecto con acceso al documento.",
    obligatoria: true,
    campoPreferencia: null,
    tieneCifrasRendimiento: false,
    etiquetaBoton: "Ver detalle en el portal",
    rutaDestino: "/inversionista/documentos",
  },
  {
    codigo: "SESION_SEGUIMIENTO",
    titulo: "Sesión de seguimiento",
    frecuencia: "10 días antes de cada sesión",
    descripcion: "Invitación con fecha, agenda breve y acceso a la información de la sesión.",
    obligatoria: false,
    campoPreferencia: "sesionSeguimiento",
    tieneCifrasRendimiento: false,
    etiquetaBoton: "Ver sesión en el portal",
    rutaDestino: "/inversionista/documentos",
  },
  {
    codigo: "ACTUALIZAR_DATOS",
    titulo: "Actualizar datos",
    frecuencia: "30 días antes de vencer la ficha",
    descripcion: "Recordatorio anual PLAFT con enlace directo a Mis datos.",
    obligatoria: true,
    campoPreferencia: null,
    tieneCifrasRendimiento: false,
    etiquetaBoton: "Actualizar mis datos",
    rutaDestino: "/inversionista/mis-datos",
  },
  {
    codigo: "INVITACION_USUARIO",
    titulo: "Invitación de usuario",
    frecuencia: "Al invitar a un usuario en Backoffice",
    descripcion: "Enlace de activación de un solo uso con vigencia de 72 horas.",
    obligatoria: true,
    campoPreferencia: null,
    tieneCifrasRendimiento: false,
    etiquetaBoton: "Activar mi cuenta",
    rutaDestino: "/activar",
  },
];

const MAPA_PLANTILLAS = new Map<PlantillaCorreoCodigo, DefinicionPlantillaCorreo>(
  CATALOGO_PLANTILLAS.map((item) => [item.codigo, item]),
);

export const CODIGOS_PLANTILLA = CATALOGO_PLANTILLAS.map((item) => item.codigo);

export function esPlantillaCorreo(valor: unknown): valor is PlantillaCorreoCodigo {
  return typeof valor === "string" && MAPA_PLANTILLAS.has(valor as PlantillaCorreoCodigo);
}

export function obtenerDefinicionPlantilla(
  codigo: PlantillaCorreoCodigo,
): DefinicionPlantillaCorreo {
  const definicion = MAPA_PLANTILLAS.get(codigo);
  if (!definicion) {
    throw new Error(`Plantilla de correo no reconocida: ${codigo}`);
  }
  return definicion;
}

export function esPlantillaObligatoria(codigo: PlantillaCorreoCodigo): boolean {
  return obtenerDefinicionPlantilla(codigo).obligatoria;
}

export function permiteEnviarSegunPreferencia(
  codigo: PlantillaCorreoCodigo,
  preferencias: PreferenciasCorreoDTO | null | undefined,
): boolean {
  const definicion = obtenerDefinicionPlantilla(codigo);
  if (definicion.obligatoria || !definicion.campoPreferencia) {
    return true;
  }
  const efectivas = preferencias ?? PREFERENCIAS_CORREO_POR_DEFECTO;
  return efectivas[definicion.campoPreferencia];
}

export function obtenerDatosEjemploPlantilla<K extends PlantillaCorreoCodigo>(
  codigo: K,
  urlBase: string,
): MapaDatosPlantilla[K] {
  const base = urlBase.replace(/\/+$/, "");
  const ejemplos: MapaDatosPlantilla = {
    ONE_SHEET_MENSUAL: {
      nombre: "Ana",
      fondoNombre: "Fondo Andino Renta Fija I",
      mesLabel: "noviembre de 2026",
      valorInversionTexto: "US$ 66,120",
      variacionTexto: "+10.2 % desde que invertiste",
      resumenMes:
        "El reporte mensual del fondo reúne el avance de las operaciones vigentes, el cumplimiento de cronogramas y el valor cuota al cierre del mes.",
      proximoAbonoFecha: "31 dic 2026",
      rutaPortal: "/inversionista/one-sheet",
    },
    AVISO_PROXIMO_ABONO: {
      nombre: "Ana",
      fondoNombre: "Fondo Andino Renta Fija I",
      fechaProgramada: "31 dic 2026",
      tipoAbonoLabel: "Interés",
      montoTexto: "US$ 1,240",
      cuentaEnmascarada: "BCP · ****4821",
      rutaPortal: "/inversionista",
    },
    CONFIRMACION_ABONO: {
      nombre: "Ana",
      fondoNombre: "Fondo Andino Renta Fija I",
      fechaPagada: "30 nov 2026",
      tipoAbonoLabel: "Interés",
      montoTexto: "US$ 1,240",
      rutaPortal: "/inversionista",
    },
    INVITACION_ENTRAR: {
      nombre: "Ana",
      diasSinIngresar: 60,
      resumenCartera:
        "Tu cartera cuenta con información actualizada de valor cuota, documentos publicados y próximos abonos programados.",
      variacionTexto: "+10.2 % acumulado",
      rutaPortal: "/inversionista",
    },
    HECHO_RELEVANTE: {
      nombre: "Ana",
      fondoNombre: "Fondo Andino Renta Fija I",
      tituloHecho: "Aprobación de licencia municipal de obra",
      resumen:
        "El originador informó la aprobación de la licencia correspondiente. El documento completo y las acciones de seguimiento están disponibles en el portal.",
      fechaPublicacion: "08 oct 2026",
      rutaPortal: "/inversionista/documentos",
    },
    SESION_SEGUIMIENTO: {
      nombre: "Ana",
      fondoNombre: "Fondo Andino Renta Fija I",
      fechaHoraTexto: "15 ene 2027, 6:00 p. m. (hora de Lima)",
      modalidad: "Virtual",
      agendaResumen:
        "Avance de las operaciones vigentes, estado de garantías y espacio de consultas.",
      rutaPortal: "/inversionista/documentos",
    },
    ACTUALIZAR_DATOS: {
      nombre: "Ana",
      fechaVencimiento: "15 mar 2027",
      rutaPortal: "/inversionista/mis-datos",
    },
    INVITACION_USUARIO: {
      nombre: "Mateo Salgado",
      rolLabel: "Inversionista",
      enlaceActivacion: `${base}/activar?token=ejemplo-vista-previa`,
      expiraEnTexto: "24 dic 2026, 18:00 (hora de Lima)",
    },
  };
  return ejemplos[codigo];
}
