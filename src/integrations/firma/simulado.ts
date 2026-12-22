import crypto from "node:crypto";
import type {
  DocumentoFirmadoResultado,
  EntradaSobreFirma,
  ProveedorFirma,
  ResultadoSobreFirma,
} from "./types";

function generarSufijoReferencia(entrada: EntradaSobreFirma): string {
  return crypto
    .createHash("sha256")
    .update(`${entrada.solicitudId}:${entrada.codigoReferenciaAporte}:${entrada.firmante.correo}`)
    .digest("hex")
    .slice(0, 10)
    .toUpperCase();
}

/**
 * Adaptador simulado de firma electrónica para desarrollo local y pruebas automatizadas.
 * No realiza llamadas HTTP externas ni genera firmas con validez legal real.
 */
export class ProveedorFirmaSimulado implements ProveedorFirma {
  readonly tipo = "SIMULADO" as const;

  async generarSobreFirma(entrada: EntradaSobreFirma): Promise<ResultadoSobreFirma> {
    const firmadoEn = new Date();
    const sufijo = generarSufijoReferencia(entrada);
    const referenciaSobre = `SIM-FIRMA-${sufijo}`;

    const documentos: DocumentoFirmadoResultado[] = entrada.documentos.map((doc, indice) => {
      const referenciaExterna = `${referenciaSobre}-DOC-${indice + 1}`;
      const contenidoConConstancia = entrada.incorporarConstancia
        ? entrada.incorporarConstancia(doc, {
            proveedor: this.tipo,
            referenciaExterna,
            firmadoEn,
            firmanteNombre: entrada.firmante.nombre,
            firmanteDocumentoEnmascarado: entrada.firmante.documentoEnmascarado,
          })
        : doc.contenido;

      const marcaFirma = Buffer.from(
        `\n% Lockbridge-Firma-Simulada: ref=${referenciaExterna} fecha=${firmadoEn.toISOString()}\n`,
        "latin1",
      );
      const contenidoFirmado = Buffer.concat([contenidoConConstancia, marcaFirma]);
      const hashSha256 = crypto.createHash("sha256").update(contenidoFirmado).digest("hex");

      return {
        tipo: doc.tipo,
        nombreArchivo: doc.nombreArchivo,
        mimeType: doc.mimeType,
        contenidoFirmado,
        hashSha256,
        referenciaExterna,
        firmadoEn,
      };
    });

    return {
      proveedor: this.tipo,
      referenciaSobre,
      firmadoEn,
      documentos,
      detalleInterno: {
        modo: "SIMULADO",
        llamadasExternas: false,
        cantidadDocumentos: documentos.length,
        nota: "Firma electrónica simulada para entorno de desarrollo y pruebas.",
      },
    };
  }

  async iniciarYConfirmarFirma(entrada: EntradaSobreFirma): Promise<ResultadoSobreFirma> {
    return this.generarSobreFirma(entrada);
  }
}
