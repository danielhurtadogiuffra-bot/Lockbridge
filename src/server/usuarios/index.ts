import { prisma } from "../auth/prisma";
import { crearRepositorioUsuariosPrisma } from "./repositorio-prisma";
import { crearServicioUsuarios } from "./servicio";

export * from "./types";
export * from "./tokens";
export * from "./validacion";
export * from "./http";
export { crearRepositorioUsuariosPrisma } from "./repositorio-prisma";
export { crearServicioUsuarios, type DependenciasServicioUsuarios } from "./servicio";

export const servicioUsuarios = crearServicioUsuarios({
  repositorio: crearRepositorioUsuariosPrisma(prisma),
});
