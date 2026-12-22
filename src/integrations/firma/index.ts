import { ProveedorFirmaEcert } from "./ecert";
import { ProveedorFirmaKeynua } from "./keynua";
import { ProveedorFirmaSimulado } from "./simulado";
import { ProveedorFirmaSovos } from "./sovos";
import { type ProveedorFirma, resolverTipoProveedorFirma } from "./types";

export {
  type DatosFirmante,
  type DocumentoFirmadoResultado,
  type DocumentoParaFirma,
  type EntradaSobreFirma,
  ErrorProveedorFirma,
  type ProveedorFirma,
  type ProveedorFirmaTipo,
  type ResultadoSobreFirma,
  type TipoDocumentoSuscripcion,
  resolverTipoProveedorFirma,
} from "./types";
export { ProveedorFirmaSimulado } from "./simulado";
export { ProveedorFirmaKeynua } from "./keynua";
export { ProveedorFirmaSovos } from "./sovos";
export { ProveedorFirmaEcert } from "./ecert";

export function obtenerProveedorFirma(
  env: Readonly<Record<string, string | undefined>> = process.env,
): ProveedorFirma {
  const tipo = resolverTipoProveedorFirma(env);
  switch (tipo) {
    case "SIMULADO":
      return new ProveedorFirmaSimulado();
    case "KEYNUA":
      return new ProveedorFirmaKeynua(env);
    case "SOVOS":
      return new ProveedorFirmaSovos(env);
    case "ECERT":
      return new ProveedorFirmaEcert(env);
  }
}
