import { ProveedorIdentidadAutentikar } from "./autentikar";
import { ProveedorIdentidadDidit } from "./didit";
import { ProveedorIdentidadSimulado } from "./simulado";
import { ProveedorIdentidadSovos } from "./sovos";
import { type ProveedorIdentidad, resolverTipoProveedorIdentidad } from "./types";
import { ProveedorIdentidadVeridas } from "./veridas";

export {
  type ArchivoEvidenciaEntrada,
  type EntradaVerificacionIdentidad,
  ErrorProveedorIdentidad,
  type ProveedorIdentidad,
  type ProveedorIdentidadTipo,
  type ResultadoIdentidad,
  type ResultadoVerificacionIdentidad,
  resolverTipoProveedorIdentidad,
} from "./types";
export { ProveedorIdentidadSimulado } from "./simulado";
export { ProveedorIdentidadDidit } from "./didit";
export { ProveedorIdentidadVeridas } from "./veridas";
export { ProveedorIdentidadAutentikar } from "./autentikar";
export { ProveedorIdentidadSovos } from "./sovos";

export function obtenerProveedorIdentidad(
  env: Readonly<Record<string, string | undefined>> = process.env,
): ProveedorIdentidad {
  const tipo = resolverTipoProveedorIdentidad(env);
  switch (tipo) {
    case "SIMULADO":
      return new ProveedorIdentidadSimulado();
    case "DIDIT":
      return new ProveedorIdentidadDidit(env);
    case "VERIDAS":
      return new ProveedorIdentidadVeridas(env);
    case "AUTENTIKAR":
      return new ProveedorIdentidadAutentikar(env);
    case "SOVOS":
      return new ProveedorIdentidadSovos(env);
  }
}
