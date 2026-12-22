import { obtenerProveedorCorreo, resolverRemitenteCorreo } from "../../integrations/correo";
import { prisma } from "../auth/prisma";
import { crearRepositorioRegistroPrisma } from "./repositorio-prisma";
import { crearServicioRegistro, type ServicioRegistro } from "./servicio";

export * from "./types";
export * from "./tokens";
export * from "./http";
export { renderizarCorreoVerificacion } from "./correo";
export { crearRepositorioRegistroPrisma } from "./repositorio-prisma";
export {
  crearServicioRegistro,
  type DependenciasServicioRegistro,
  type ServicioRegistro,
} from "./servicio";

const proveedorCorreoRegistro = obtenerProveedorCorreo();
const remitenteCorreoRegistro = resolverRemitenteCorreo();
const repositorioRegistro = crearRepositorioRegistroPrisma(prisma);

export const servicioRegistro: ServicioRegistro = crearServicioRegistro({
  repositorio: repositorioRegistro,
  proveedorCorreo: proveedorCorreoRegistro,
  remitente: remitenteCorreoRegistro,
  exponerEnlaceSimulado:
    process.env.NODE_ENV === "development" && proveedorCorreoRegistro.tipo === "SIMULADO",
});
