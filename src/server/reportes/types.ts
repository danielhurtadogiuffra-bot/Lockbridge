import type { AlmacenamientoArchivos } from "../../integrations/almacenamiento";
import type {
  BorradorMemoriaAnual,
  DatosBaseFondoAnio,
  DocumentoReferenciaInput,
  FilaValorCuotaReporte,
  FormatoSmvPendiente,
  MonedaCodigo,
  ReporteXlsxTipo,
} from "../../lib/reportes";

export type AccionAuditoriaReporte =
  "REPORTE_MEMORIA_DOCX_DESCARGADO" | "REPORTE_MEMORIA_PUBLICADO" | "REPORTE_XLSX_DESCARGADO";

export interface FondoResumenReporteDTO {
  id: string;
  codigo: string;
  nombre: string;
  moneda: MonedaCodigo;
}

export interface ResumenExportableDTO {
  tipo: ReporteXlsxTipo;
  titulo: string;
  descripcion: string;
  notaSeguridad: string;
  cantidadFilas: number;
  urlDescarga: string;
}

export interface MemoriaPublicadaDTO {
  id: string;
  codigoDocumento: string;
  nombre: string;
  nombreArchivo: string;
  version: number;
  esActual: boolean;
  visibleParaInversionistas: boolean;
  tamanoBytes: number;
  hashSha256: string;
  subidoPorCorreo: string;
  createdAtIso: string;
}

export interface VistaReportesFondoDTO {
  fondo: FondoResumenReporteDTO;
  anio: number;
  aniosDisponibles: number[];
  borradorMemoria: BorradorMemoriaAnual;
  exportables: ResumenExportableDTO[];
  valoresCuota: FilaValorCuotaReporte[];
  memoriasPublicadas: MemoriaPublicadaDTO[];
  formatosSmvPendientes: readonly FormatoSmvPendiente[];
  puedePublicar: boolean;
}

export interface ResultadoDescargaReporte {
  bytes: Buffer;
  nombreArchivo: string;
  mimeType: string;
  hashSha256: string;
}

export interface RegistroAuditoriaReporteInput {
  actorId: string | null;
  actorEmail: string | null;
  action: AccionAuditoriaReporte;
  entityType: "reporte" | "documento";
  entityId: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
}

export interface PublicarDocumentoMemoriaTxInput {
  fondoId: string;
  anio: number;
  codigoDocumento: string;
  nombre: string;
  nombreArchivo: string;
  mimeType: string;
  tamanoBytes: number;
  ruta: string;
  hashSha256: string;
  subidoPorId: string;
  subidoPorCorreo: string;
  ipAddress?: string | null;
}

export interface DocumentoMemoriaPersistido extends DocumentoReferenciaInput {
  tamanoBytes: number;
  hashSha256: string;
  subidoPorCorreo: string;
}

export interface RepositorioReportes {
  listarFondos(fondosIds?: readonly string[]): Promise<FondoResumenReporteDTO[]>;
  obtenerDatosBaseFondoAnio(fondoId: string, anio: number): Promise<DatosBaseFondoAnio | null>;
  publicarDocumentoMemoriaTx(
    input: PublicarDocumentoMemoriaTxInput,
  ): Promise<DocumentoMemoriaPersistido>;
  registrarAuditoria(input: RegistroAuditoriaReporteInput): Promise<void>;
}

export interface DependenciasReportes {
  repositorio: RepositorioReportes;
  almacenamiento: AlmacenamientoArchivos;
}
