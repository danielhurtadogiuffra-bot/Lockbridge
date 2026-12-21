export type PlantillaCorreoCodigo =
  | "ONE_SHEET_MENSUAL"
  | "AVISO_PROXIMO_ABONO"
  | "CONFIRMACION_ABONO"
  | "INVITACION_ENTRAR"
  | "HECHO_RELEVANTE"
  | "SESION_SEGUIMIENTO"
  | "ACTUALIZAR_DATOS"
  | "INVITACION_USUARIO";

export type ProveedorCorreoCodigo = "SIMULADO" | "RESEND";
export type EstadoEnvioCorreoCodigo = "ENVIADO" | "FALLIDO" | "OMITIDO";

export type CampoPreferenciaCorreo =
  | "oneSheetMensual"
  | "avisoProximoAbono"
  | "invitacionEntrar"
  | "sesionSeguimiento"
  | "nuevasOportunidades";

export interface PreferenciasCorreoDTO {
  oneSheetMensual: boolean;
  avisoProximoAbono: boolean;
  invitacionEntrar: boolean;
  sesionSeguimiento: boolean;
  nuevasOportunidades: boolean;
}

export interface DefinicionPlantillaCorreo {
  codigo: PlantillaCorreoCodigo;
  titulo: string;
  frecuencia: string;
  descripcion: string;
  obligatoria: boolean;
  campoPreferencia: CampoPreferenciaCorreo | null;
  tieneCifrasRendimiento: boolean;
  etiquetaBoton: string;
  rutaDestino: string;
}

export interface DatosOneSheetMensual {
  nombre: string;
  fondoNombre: string;
  mesLabel: string;
  valorInversionTexto?: string;
  variacionTexto?: string;
  resumenMes: string;
  proximoAbonoFecha?: string;
  rutaPortal?: string;
}

export interface DatosAvisoProximoAbono {
  nombre: string;
  fondoNombre: string;
  fechaProgramada: string;
  tipoAbonoLabel: string;
  montoTexto?: string;
  cuentaEnmascarada?: string;
  rutaPortal?: string;
}

export interface DatosConfirmacionAbono {
  nombre: string;
  fondoNombre: string;
  fechaPagada: string;
  tipoAbonoLabel: string;
  montoTexto?: string;
  rutaPortal?: string;
}

export interface DatosInvitacionEntrar {
  nombre: string;
  diasSinIngresar: number;
  resumenCartera?: string;
  variacionTexto?: string;
  rutaPortal?: string;
}

export interface DatosHechoRelevante {
  nombre: string;
  fondoNombre: string;
  tituloHecho: string;
  resumen: string;
  fechaPublicacion: string;
  rutaPortal?: string;
}

export interface DatosSesionSeguimiento {
  nombre: string;
  fondoNombre: string;
  fechaHoraTexto: string;
  modalidad: string;
  agendaResumen: string;
  rutaPortal?: string;
}

export interface DatosActualizarDatos {
  nombre: string;
  fechaVencimiento: string;
  rutaPortal?: string;
}

export interface DatosInvitacionUsuario {
  nombre: string;
  rolLabel: string;
  enlaceActivacion: string;
  expiraEnTexto: string;
}

export interface MapaDatosPlantilla {
  ONE_SHEET_MENSUAL: DatosOneSheetMensual;
  AVISO_PROXIMO_ABONO: DatosAvisoProximoAbono;
  CONFIRMACION_ABONO: DatosConfirmacionAbono;
  INVITACION_ENTRAR: DatosInvitacionEntrar;
  HECHO_RELEVANTE: DatosHechoRelevante;
  SESION_SEGUIMIENTO: DatosSesionSeguimiento;
  ACTUALIZAR_DATOS: DatosActualizarDatos;
  INVITACION_USUARIO: DatosInvitacionUsuario;
}

export interface CorreoRenderizado {
  asunto: string;
  html: string;
  texto: string;
}

export interface EnvioCorreoDTO {
  id: string;
  plantilla: PlantillaCorreoCodigo;
  plantillaTitulo: string;
  destinatario: string;
  asunto: string;
  proveedor: ProveedorCorreoCodigo;
  estado: EstadoEnvioCorreoCodigo;
  esPrueba: boolean;
  errorDetalle: string | null;
  enviadoEn: string | null;
  abiertoEn: string | null;
  createdAt: string;
  tieneHtml: boolean;
}

export interface ResumenPlantillaCorreoDTO {
  codigo: PlantillaCorreoCodigo;
  titulo: string;
  frecuencia: string;
  descripcion: string;
  obligatoria: boolean;
  activa: boolean;
  ultimoEnvioEn: string | null;
  enviados: number;
  abiertos: number;
  tasaAperturaPct: number | null;
}

export interface PanelCorreosRespuesta {
  proveedorActivo: ProveedorCorreoCodigo;
  remitente: string;
  plantillas: ResumenPlantillaCorreoDTO[];
  enviosRecientes: EnvioCorreoDTO[];
  totalEnviados: number;
  totalAbiertos: number;
  tasaAperturaGlobalPct: number | null;
}
