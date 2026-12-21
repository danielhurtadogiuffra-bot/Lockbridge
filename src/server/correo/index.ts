import { obtenerProveedorCorreo, resolverRemitenteCorreo } from "../../integrations/correo";
import { prisma } from "../auth/prisma";
import { crearRepositorioCorreoPrisma } from "./repositorio-prisma";
import { crearServicioCorreo, type ServicioCorreo } from "./servicio";

export * from "./types";
export * from "./http";
export { crearRepositorioCorreoPrisma } from "./repositorio-prisma";
export {
  crearServicioCorreo,
  type DependenciasServicioCorreo,
  type EntradaEnviarPlantilla,
  type ResultadoEnviarPlantilla,
  type ServicioCorreo,
} from "./servicio";
export { ejecutarTareasProgramadasCorreos, verificarAutorizacionCron } from "./cron";

export const repositorioCorreo = crearRepositorioCorreoPrisma(prisma);
export const proveedorCorreo = obtenerProveedorCorreo();
export const remitenteCorreo = resolverRemitenteCorreo();

export const servicioCorreo: ServicioCorreo = crearServicioCorreo({
  repositorio: repositorioCorreo,
  proveedor: proveedorCorreo,
  remitente: remitenteCorreo,
});
