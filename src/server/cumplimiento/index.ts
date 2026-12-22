import { obtenerProveedorIdentidad } from "../../integrations/identidad";
import { prisma } from "../auth/prisma";
import { obtenerAlmacenamientoEvidencias } from "./almacenamiento";
import { RepositorioCumplimientoPrisma } from "./repositorio-prisma";
import { crearServicioCumplimiento } from "./servicio";

export * from "./types";
export {
  calcularHashSha256,
  construirClaveEvidencia,
  obtenerAlmacenamientoEvidencias,
  resolverDirectorioEvidencias,
} from "./almacenamiento";
export {
  CABECERAS_PRIVADAS_CUMPLIMIENTO,
  obtenerIpSolicitudCumplimiento,
  responderErrorCumplimiento,
} from "./http";
export { RepositorioCumplimientoPrisma } from "./repositorio-prisma";
export {
  type ArchivoEvidenciaSubida,
  type DependenciasServicioCumplimiento,
  crearServicioCumplimiento,
} from "./servicio";

export const servicioCumplimiento = crearServicioCumplimiento({
  repositorio: new RepositorioCumplimientoPrisma(prisma),
  almacenamiento: obtenerAlmacenamientoEvidencias(),
  obtenerProveedor: () => obtenerProveedorIdentidad(),
});
