import { obtenerAlmacenamientoArchivos } from "../../integrations/almacenamiento";
import { RepositorioEmpresaPrisma } from "./repositorio-prisma";
import { crearServicioEmpresa } from "./servicio";

export * from "./types";
export * from "./validacion";
export * from "./http";
export { RepositorioEmpresaPrisma } from "./repositorio-prisma";
export { crearServicioEmpresa, type ServicioEmpresa } from "./servicio";

export const servicioEmpresa = crearServicioEmpresa({
  repositorio: new RepositorioEmpresaPrisma(),
  almacenamiento: obtenerAlmacenamientoArchivos(),
});
