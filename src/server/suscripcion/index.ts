import { obtenerProveedorFirma } from "../../integrations/firma";
import { crearAlmacenamientoSuscripciones } from "./almacenamiento";
import { crearRepositorioSuscripcionPrisma } from "./repositorio-prisma";
import { crearServicioSuscripcion } from "./servicio";

export {
  calcularHashSha256Suscripcion,
  construirClaveDocumentoSuscripcion,
  crearAlmacenamientoSuscripciones,
  resolverDirectorioSuscripciones,
  type AlmacenamientoDocumentosSuscripcion,
} from "./almacenamiento";
export {
  CABECERAS_PRIVADAS_SUSCRIPCION,
  obtenerIpSolicitudSuscripcion,
  responderErrorSuscripcion,
} from "./http";
export { crearOpsSuscripcionTx, crearRepositorioSuscripcionPrisma } from "./repositorio-prisma";
export {
  confirmarAporteEnTransaccion,
  crearServicioSuscripcion,
  type DependenciasServicioSuscripcion,
  type ResultadoConfirmacionAporteTx,
} from "./servicio";
export type {
  ActorSuscripcion,
  BandejaSuscripcionesBackofficeDTO,
  DetalleSolicitudInversionistaDTO,
  FirmaDocumentoDTO,
  FondoDisponibleDTO,
  RepositorioSuscripcion,
  RepositorioSuscripcionTx,
  ResultadoDescargaDocumentoSuscripcion,
  ResumenPortalSuscripcionDTO,
  SolicitudSuscripcionDTO,
} from "./types";

export const servicioSuscripcion = crearServicioSuscripcion({
  repositorio: crearRepositorioSuscripcionPrisma(),
  almacenamiento: crearAlmacenamientoSuscripciones(),
  obtenerProveedor: () => obtenerProveedorFirma(),
});
