import { AlmacenamientoDiscoLocal, resolverDirectorioLocalPorDefecto } from "./disco-local";
import type { AlmacenamientoArchivos } from "./types";

export {
  type AlmacenamientoArchivos,
  type ResultadoGuardadoArchivo,
  ErrorArchivoNoEncontrado,
  ErrorClaveAlmacenamientoInvalida,
} from "./types";
export { AlmacenamientoDiscoLocal, resolverDirectorioLocalPorDefecto } from "./disco-local";

export function obtenerAlmacenamientoArchivos(): AlmacenamientoArchivos {
  return new AlmacenamientoDiscoLocal(resolverDirectorioLocalPorDefecto());
}
