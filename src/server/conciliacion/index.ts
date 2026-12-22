import { crearRepositorioConciliacionPrisma } from "./repositorio-prisma";
import { crearServicioConciliacion } from "./servicio";

export {
  CABECERAS_PRIVADAS_CONCILIACION,
  obtenerIpSolicitudConciliacion,
  responderErrorConciliacion,
} from "./http";
export { crearRepositorioConciliacionPrisma } from "./repositorio-prisma";
export { crearServicioConciliacion, type DependenciasServicioConciliacion } from "./servicio";
export type {
  AbonoCandidatoDb,
  AbonoParaConciliarDb,
  ActorConciliacion,
  AporteCandidatoDb,
  AporteParaConciliarDb,
  CuentaBancariaDb,
  CuotaCandidataDb,
  CuotaParaConciliarDb,
  EntradaAuditoriaConciliacion,
  EntradaConciliarMovimiento,
  EntradaMarcarGastoBancario,
  FondoResumenDb,
  MovimientoBancarioDb,
  MovimientoParaInsertar,
  RepositorioConciliacion,
  RepositorioConciliacionTx,
  SolicitudCandidataDb,
  SolicitudResumenParaValidarDb,
} from "./types";

export const servicioConciliacion = crearServicioConciliacion({
  repositorio: crearRepositorioConciliacionPrisma(),
});
