import type { ConstanciaFirmaDocumentoPdf, DocumentoSuscripcionGenerado } from "./types";

const ANCHO_PAGINA = 595; // A4 puntos
const ALTO_PAGINA = 842;
const MARGEN_X = 52;
const MARGEN_SUPERIOR = 60;
const MARGEN_INFERIOR = 58;
const ANCHO_UTIL = ANCHO_PAGINA - MARGEN_X * 2;

const MAPA_WIN_ANSI_EXTRA: Record<number, number> = {
  0x2013: 0x96, // en dash
  0x2014: 0x97, // em dash
  0x2018: 0x91, // left single quote
  0x2019: 0x92, // right single quote
  0x201c: 0x93, // left double quote
  0x201d: 0x94, // right double quote
  0x2022: 0x95, // bullet
  0x2026: 0x85, // ellipsis
  0x20ac: 0x80, // euro
};

function aWinAnsi(texto: string): string {
  let salida = "";
  for (let i = 0; i < texto.length; i += 1) {
    const codigo = texto.charCodeAt(i);
    if (codigo >= 0x20 && codigo <= 0x7e) {
      salida += texto[i];
    } else if (codigo >= 0xa0 && codigo <= 0xff) {
      salida += String.fromCharCode(codigo);
    } else if (MAPA_WIN_ANSI_EXTRA[codigo] !== undefined) {
      salida += String.fromCharCode(MAPA_WIN_ANSI_EXTRA[codigo]);
    } else if (codigo === 0x0a || codigo === 0x0d || codigo === 0x09) {
      salida += " ";
    } else {
      salida += "?";
    }
  }
  return salida;
}

function escaparLiteralPdf(textoWinAnsi: string): string {
  return textoWinAnsi.replaceAll("\\", "\\\\").replaceAll("(", "\\(").replaceAll(")", "\\)");
}

function envolverLinea(texto: string, tamanoFuente: number, esNegrita: boolean): string[] {
  const factorAncho = esNegrita ? 0.56 : 0.52;
  const maxCaracteres = Math.max(24, Math.floor(ANCHO_UTIL / (tamanoFuente * factorAncho)));
  const palabras = texto.trim().split(/\s+/).filter(Boolean);
  if (palabras.length === 0) {
    return [""];
  }

  const lineas: string[] = [];
  let actual = "";
  for (const palabra of palabras) {
    if (!actual) {
      actual = palabra;
      continue;
    }
    if (actual.length + 1 + palabra.length <= maxCaracteres) {
      actual = `${actual} ${palabra}`;
    } else {
      lineas.push(actual);
      actual = palabra;
    }
  }
  if (actual) {
    lineas.push(actual);
  }
  return lineas;
}

interface LineaPdf {
  texto: string;
  fuente: "F1" | "F2";
  tamano: number;
  saltoAntes: number;
  interlineado: number;
}

function construirLineasDocumento(
  doc: DocumentoSuscripcionGenerado,
  constancia?: ConstanciaFirmaDocumentoPdf,
): LineaPdf[] {
  const lineas: LineaPdf[] = [];

  lineas.push({
    texto: "LOCKBRIDGE CAPITAL SAC · DOCUMENTO DE SUSCRIPCION",
    fuente: "F2",
    tamano: 8.5,
    saltoAntes: 0,
    interlineado: 14,
  });

  for (const linea of envolverLinea(doc.titulo, 15, true)) {
    lineas.push({
      texto: linea,
      fuente: "F2",
      tamano: 15,
      saltoAntes: 4,
      interlineado: 20,
    });
  }

  for (const linea of envolverLinea(doc.subtitulo, 10, false)) {
    lineas.push({
      texto: linea,
      fuente: "F1",
      tamano: 10,
      saltoAntes: 2,
      interlineado: 14,
    });
  }

  lineas.push({
    texto: `Codigo de plantilla: ${doc.codigoDocumento} · Fecha: ${doc.fechaTextoLegal}`,
    fuente: "F1",
    tamano: 9,
    saltoAntes: 4,
    interlineado: 14,
  });

  for (const seccion of doc.secciones) {
    const encabezadoLineas = envolverLinea(seccion.encabezado, 11, true);
    encabezadoLineas.forEach((linea, idx) => {
      lineas.push({
        texto: linea,
        fuente: "F2",
        tamano: 11,
        saltoAntes: idx === 0 ? 14 : 0,
        interlineado: 15,
      });
    });

    for (const parrafo of seccion.parrafos) {
      const envueltas = envolverLinea(parrafo, 10, false);
      envueltas.forEach((linea, idx) => {
        lineas.push({
          texto: linea,
          fuente: "F1",
          tamano: 10,
          saltoAntes: idx === 0 ? 5 : 0,
          interlineado: 14,
        });
      });
    }
  }

  if (constancia) {
    lineas.push({
      texto: "CONSTANCIA DE FIRMA ELECTRONICA (ENTORNO DE DESARROLLO)",
      fuente: "F2",
      tamano: 10.5,
      saltoAntes: 20,
      interlineado: 15,
    });
    const detalles = [
      `Proveedor: ${constancia.proveedor}`,
      `Referencia externa: ${constancia.referenciaExterna}`,
      `Firmante: ${constancia.firmanteNombre} (${constancia.firmanteDocumentoEnmascarado})`,
      `Fecha y hora (UTC): ${constancia.firmadoEn.toISOString()}`,
      "Nota: Firma electronica simulada sin valor legal vinculante fuera de pruebas.",
    ];
    for (const detalle of detalles) {
      for (const linea of envolverLinea(detalle, 9.5, false)) {
        lineas.push({
          texto: linea,
          fuente: "F1",
          tamano: 9.5,
          saltoAntes: 2,
          interlineado: 13.5,
        });
      }
    }
  }

  return lineas;
}

/**
 * Renderiza un documento estructurado en un PDF 1.4 válido sin dependencias externas.
 * Utiliza fuentes estándar Helvetica / Helvetica-Bold con WinAnsiEncoding para tildes y eñes.
 */
export function generarPdfDocumentoSuscripcion(
  doc: DocumentoSuscripcionGenerado,
  constancia?: ConstanciaFirmaDocumentoPdf,
): Buffer {
  const lineas = construirLineasDocumento(doc, constancia);
  const paginas: string[] = [];

  let cursorY = ALTO_PAGINA - MARGEN_SUPERIOR;
  let comandos: string[] = [];

  const cerrarPagina = () => {
    const numeroPagina = paginas.length + 1;
    const pie = escaparLiteralPdf(
      aWinAnsi(`${doc.codigoDocumento} · Lockbridge Capital SAC · Pagina ${numeroPagina}`),
    );
    comandos.push(`BT /F1 8 Tf ${MARGEN_X} 32 Td (${pie}) Tj ET`);
    paginas.push(comandos.join("\n"));
    comandos = [];
    cursorY = ALTO_PAGINA - MARGEN_SUPERIOR;
  };

  for (const linea of lineas) {
    const altoNecesario = linea.saltoAntes + linea.interlineado;
    if (cursorY - altoNecesario < MARGEN_INFERIOR && comandos.length > 0) {
      cerrarPagina();
    }
    cursorY -= linea.saltoAntes;
    const contenido = escaparLiteralPdf(aWinAnsi(linea.texto));
    comandos.push(
      `BT /${linea.fuente} ${linea.tamano} Tf ${MARGEN_X} ${cursorY.toFixed(1)} Td (${contenido}) Tj ET`,
    );
    cursorY -= linea.interlineado;
  }

  if (comandos.length > 0 || paginas.length === 0) {
    cerrarPagina();
  }

  // Objetos PDF:
  // 1: Catalog, 2: Pages, 3: F1 Helvetica, 4: F2 Helvetica-Bold
  // Por cada página i: pageObjId = 5 + i*2, contentObjId = 6 + i*2
  const objetos: string[] = [];
  const totalPaginas = paginas.length;
  const kidsRefs = Array.from({ length: totalPaginas }, (_, i) => `${5 + i * 2} 0 R`).join(" ");

  objetos.push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj");
  objetos.push(`2 0 obj\n<< /Type /Pages /Kids [ ${kidsRefs} ] /Count ${totalPaginas} >>\nendobj`);
  objetos.push(
    "3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj",
  );
  objetos.push(
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj",
  );

  for (let i = 0; i < totalPaginas; i += 1) {
    const pageObjId = 5 + i * 2;
    const contentObjId = 6 + i * 2;
    const stream = paginas[i] ?? "";
    const streamLength = Buffer.byteLength(stream, "latin1");

    objetos.push(
      `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ANCHO_PAGINA} ${ALTO_PAGINA}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj`,
    );
    objetos.push(
      `${contentObjId} 0 obj\n<< /Length ${streamLength} >>\nstream\n${stream}\nendstream\nendobj`,
    );
  }

  const cabecera = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";
  const partes: string[] = [cabecera];
  const offsets: number[] = [0];
  let byteOffset = Buffer.byteLength(cabecera, "latin1");

  for (const obj of objetos) {
    offsets.push(byteOffset);
    const bloque = `${obj}\n`;
    partes.push(bloque);
    byteOffset += Buffer.byteLength(bloque, "latin1");
  }

  const xrefOffset = byteOffset;
  const totalObjetos = objetos.length + 1;
  partes.push(`xref\n0 ${totalObjetos}\n`);
  partes.push("0000000000 65535 f \n");
  for (let i = 1; i < offsets.length; i += 1) {
    const off = String(offsets[i] ?? 0).padStart(10, "0");
    partes.push(`${off} 00000 n \n`);
  }
  partes.push(
    `trailer\n<< /Size ${totalObjetos} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`,
  );

  return Buffer.from(partes.join(""), "latin1");
}
