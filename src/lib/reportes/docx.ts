import { deflateRawSync } from "node:zlib";
import {
  escaparXml,
  formatearMoneda,
  formatearNumeroDecimal,
  sanitizarNombreArchivoReporte,
} from "./formato";
import { obtenerPaletaReporte, type PaletaReporte } from "./paleta";
import type { BorradorMemoriaAnual, TablaSeccionMemoria } from "./types";

interface EntradaZip {
  nombre: string;
  contenido: Buffer;
}

const TABLA_CRC32 = (() => {
  const tabla = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let j = 0; j < 8; j += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    tabla[i] = c >>> 0;
  }
  return tabla;
})();

function calcularCrc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    const byte = buffer[i]!;
    crc = TABLA_CRC32[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function convertirFechaDos(fecha: Date): { tiempoDos: number; fechaDos: number } {
  const anio = Math.max(1980, fecha.getUTCFullYear());
  const mes = fecha.getUTCMonth() + 1;
  const dia = fecha.getUTCDate();
  const horas = fecha.getUTCHours();
  const minutos = fecha.getUTCMinutes();
  const segundos = Math.floor(fecha.getUTCSeconds() / 2);

  const tiempoDos = (horas << 11) | (minutos << 5) | segundos;
  const fechaDos = ((anio - 1980) << 9) | (mes << 5) | dia;
  return { tiempoDos, fechaDos };
}

/**
 * Empaqueta archivos en un archivo ZIP estándar (compresión DEFLATE, flags UTF-8)
 * usando exclusivamente `node:zlib` sin dependencias externas.
 */
function empaquetarZip(entradas: readonly EntradaZip[], fecha: Date): Buffer {
  const { tiempoDos, fechaDos } = convertirFechaDos(fecha);
  const locales: Buffer[] = [];
  const directorioCentral: Buffer[] = [];
  let offset = 0;

  for (const entrada of entradas) {
    const nombreBuf = Buffer.from(entrada.nombre, "utf8");
    const sinComprimir = entrada.contenido;
    const comprimido = deflateRawSync(sinComprimir, { level: 6 });
    const crc = calcularCrc32(sinComprimir);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // firma local file header
    localHeader.writeUInt16LE(20, 4); // versión mínima (2.0)
    localHeader.writeUInt16LE(0x0800, 6); // bandera UTF-8
    localHeader.writeUInt16LE(8, 8); // método DEFLATE
    localHeader.writeUInt16LE(tiempoDos, 10);
    localHeader.writeUInt16LE(fechaDos, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(comprimido.length, 18);
    localHeader.writeUInt32LE(sinComprimir.length, 22);
    localHeader.writeUInt16LE(nombreBuf.length, 26);
    localHeader.writeUInt16LE(0, 28); // extra field length

    locales.push(localHeader, nombreBuf, comprimido);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0); // firma central directory header
    centralHeader.writeUInt16LE(20, 4); // versión creada por
    centralHeader.writeUInt16LE(20, 6); // versión necesaria
    centralHeader.writeUInt16LE(0x0800, 8); // bandera UTF-8
    centralHeader.writeUInt16LE(8, 10); // método DEFLATE
    centralHeader.writeUInt16LE(tiempoDos, 12);
    centralHeader.writeUInt16LE(fechaDos, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(comprimido.length, 20);
    centralHeader.writeUInt32LE(sinComprimir.length, 24);
    centralHeader.writeUInt16LE(nombreBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30); // extra length
    centralHeader.writeUInt16LE(0, 32); // comment length
    centralHeader.writeUInt16LE(0, 34); // disk number start
    centralHeader.writeUInt16LE(0, 36); // internal attrs
    centralHeader.writeUInt32LE(0, 38); // external attrs
    centralHeader.writeUInt32LE(offset, 42); // offset local header

    directorioCentral.push(centralHeader, nombreBuf);
    offset += localHeader.length + nombreBuf.length + comprimido.length;
  }

  const centralBuf = Buffer.concat(directorioCentral);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); // firma end of central directory
  eocd.writeUInt16LE(0, 4); // disk number
  eocd.writeUInt16LE(0, 6); // central dir disk
  eocd.writeUInt16LE(entradas.length, 8);
  eocd.writeUInt16LE(entradas.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20); // comment length

  return Buffer.concat([...locales, centralBuf, eocd]);
}

function xmlParrafo(
  texto: string,
  opciones: {
    color?: string;
    sizeHalfPt?: number;
    bold?: boolean;
    italic?: boolean;
    spaceBefore?: number;
    spaceAfter?: number;
    fill?: string;
    align?: "left" | "center" | "right";
    borderBottomColor?: string;
    borderBottomSize?: number;
    keepNext?: boolean;
  } = {},
): string {
  const {
    color,
    sizeHalfPt = 20,
    bold = false,
    italic = false,
    spaceBefore = 0,
    spaceAfter = 100,
    fill,
    align,
    borderBottomColor,
    borderBottomSize = 12,
    keepNext = false,
  } = opciones;

  const pPrParts: string[] = [];
  pPrParts.push(
    `<w:spacing w:before="${spaceBefore}" w:after="${spaceAfter}" w:line="276" w:lineRule="auto"/>`,
  );
  if (align) {
    pPrParts.push(`<w:jc w:val="${align}"/>`);
  }
  if (fill) {
    pPrParts.push(`<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>`);
  }
  if (borderBottomColor) {
    pPrParts.push(
      `<w:pBdr><w:bottom w:val="single" w:sz="${borderBottomSize}" w:space="4" w:color="${borderBottomColor}"/></w:pBdr>`,
    );
  }
  if (keepNext) {
    pPrParts.push("<w:keepNext/>");
  }

  const rPrParts: string[] = [
    '<w:rFonts w:ascii="Poppins" w:hAnsi="Poppins" w:cs="Poppins"/>',
    `<w:sz w:val="${sizeHalfPt}"/>`,
    `<w:szCs w:val="${sizeHalfPt}"/>`,
  ];
  if (bold) {
    rPrParts.push("<w:b/>");
  }
  if (italic) {
    rPrParts.push("<w:i/>");
  }
  if (color) {
    rPrParts.push(`<w:color w:val="${color}"/>`);
  }

  return `<w:p><w:pPr>${pPrParts.join("")}</w:pPr><w:r><w:rPr>${rPrParts.join("")}</w:rPr><w:t xml:space="preserve">${escaparXml(texto)}</w:t></w:r></w:p>`;
}

function xmlTabla(tabla: TablaSeccionMemoria, paleta: PaletaReporte): string {
  const anchoTotal = 9746; // A4 (11906) - márgenes (2 * 1080)
  const colCount = Math.max(1, tabla.columnas.length);
  const anchoBase = Math.floor(anchoTotal / colCount);
  const anchos = tabla.columnas.map((_, i) =>
    i === colCount - 1 ? anchoTotal - anchoBase * (colCount - 1) : anchoBase,
  );

  const gridCols = anchos.map((w) => `<w:gridCol w:w="${w}"/>`).join("");
  const borders = [
    `<w:top w:val="single" w:sz="4" w:space="0" w:color="${paleta.line}"/>`,
    `<w:left w:val="none"/>`,
    `<w:bottom w:val="single" w:sz="6" w:space="0" w:color="${paleta.navy}"/>`,
    `<w:right w:val="none"/>`,
    `<w:insideH w:val="single" w:sz="4" w:space="0" w:color="${paleta.line}"/>`,
    `<w:insideV w:val="none"/>`,
  ].join("");

  const renderCelda = (
    texto: string,
    ancho: number,
    opciones: { encabezado?: boolean; fill?: string; color?: string; sizeHalfPt?: number },
  ) => {
    const shd = opciones.fill
      ? `<w:shd w:val="clear" w:color="auto" w:fill="${opciones.fill}"/>`
      : "";
    return `<w:tc><w:tcPr><w:tcW w:w="${ancho}" w:type="dxa"/>${shd}<w:vAlign w:val="center"/></w:tcPr>${xmlParrafo(
      texto,
      {
        color: opciones.color ?? paleta.ink,
        sizeHalfPt: opciones.sizeHalfPt ?? 17,
        bold: Boolean(opciones.encabezado),
        spaceBefore: 40,
        spaceAfter: 40,
      },
    )}</w:tc>`;
  };

  const headerCells = tabla.columnas
    .map((col, idx) =>
      renderCelda(col, anchos[idx]!, {
        encabezado: true,
        fill: paleta.navy,
        color: paleta.inkInverse,
        sizeHalfPt: 17,
      }),
    )
    .join("");
  const headerRow = `<w:tr><w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>${headerCells}</w:tr>`;

  const bodyRows = tabla.filas
    .map((fila, rIdx) => {
      const fill = rIdx % 2 === 1 ? paleta.surfaceSunken : undefined;
      const cells = tabla.columnas
        .map((_, cIdx) =>
          renderCelda(fila[cIdx] ?? "", anchos[cIdx]!, {
            fill,
            color: paleta.ink,
            sizeHalfPt: 16,
          }),
        )
        .join("");
      return `<w:tr><w:trPr><w:cantSplit/></w:trPr>${cells}</w:tr>`;
    })
    .join("");

  return `<w:tbl><w:tblPr><w:tblW w:w="${anchoTotal}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders>${borders}</w:tblBorders><w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${gridCols}</w:tblGrid>${headerRow}${bodyRows}</w:tbl>`;
}

function construirContentTypesXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
</Types>`;
}

function construirRootRelsXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
</Relationships>`;
}

function construirDocumentRelsXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;
}

function construirStylesXml(paleta: PaletaReporte): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Poppins" w:hAnsi="Poppins" w:cs="Poppins"/>
        <w:color w:val="${paleta.ink}"/>
        <w:sz w:val="20"/>
        <w:szCs w:val="20"/>
        <w:lang w:val="es-PE"/>
      </w:rPr>
    </w:rPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
  </w:style>
</w:styles>`;
}

function construirCoreXml(borrador: BorradorMemoriaAnual): string {
  const titulo = escaparXml(`Memoria anual ${borrador.anio} - ${borrador.fondo.nombre}`);
  const creador = escaparXml("Lockbridge Capital SAC");
  const asunto = escaparXml(
    `Borrador de memoria anual ${borrador.anio} (${borrador.fondo.codigo})`,
  );
  const fechaIso = escaparXml(borrador.fechaGeneracionIso);

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <dc:title>${titulo}</dc:title>
  <dc:subject>${asunto}</dc:subject>
  <dc:creator>${creador}</dc:creator>
  <cp:lastModifiedBy>${creador}</cp:lastModifiedBy>
  <dcterms:created xsi:type="dcterms:W3CDTF">${fechaIso}</dcterms:created>
  <dcterms:modified xsi:type="dcterms:W3CDTF">${fechaIso}</dcterms:modified>
</cp:coreProperties>`;
}

function construirDocumentXml(borrador: BorradorMemoriaAnual, paleta: PaletaReporte): string {
  const bloques: string[] = [];

  // Portada institucional compacta y sobria
  bloques.push(
    xmlParrafo("LOCKBRIDGE CAPITAL SAC", {
      color: paleta.gold,
      sizeHalfPt: 20,
      bold: true,
      fill: paleta.navy,
      spaceBefore: 120,
      spaceAfter: 0,
    }),
  );
  bloques.push(
    xmlParrafo(`Memoria anual ${borrador.anio}`, {
      color: paleta.inkInverse,
      sizeHalfPt: 40,
      bold: true,
      fill: paleta.navy,
      spaceBefore: 60,
      spaceAfter: 40,
    }),
  );
  bloques.push(
    xmlParrafo(`${borrador.fondo.nombre} · ${borrador.fondo.codigo}`, {
      color: paleta.inkInverse,
      sizeHalfPt: 24,
      fill: paleta.navy,
      spaceBefore: 0,
      spaceAfter: 160,
      borderBottomColor: paleta.gold,
      borderBottomSize: 24,
    }),
  );

  bloques.push(
    xmlParrafo(`Documento generado el ${borrador.fechaCorteEtiqueta} · Borrador para revisión`, {
      color: paleta.inkMuted,
      sizeHalfPt: 18,
      spaceBefore: 180,
      spaceAfter: 160,
    }),
  );

  // Resumen ejecutivo / ficha del fondo
  bloques.push(
    xmlTabla(
      {
        columnas: ["Indicador principal", "Valor al corte"],
        filas: [
          ["Fondo y código", `${borrador.fondo.nombre} (${borrador.fondo.codigo})`],
          [
            "Moneda y tipo de renta",
            `${borrador.fondo.moneda} · ${borrador.fondo.tipoRentaEtiqueta}`,
          ],
          [
            "Valor cuota de cierre",
            borrador.valorCuotaCierre
              ? formatearNumeroDecimal(borrador.valorCuotaCierre, 4)
              : "Sin dato registrado",
          ],
          ["Cuotas vigentes", formatearNumeroDecimal(borrador.cuotasCierre, 2)],
          ["Partícipes con posición", String(borrador.cantidadParticipesActivos)],
          [
            "Abonos pagados en el año",
            formatearMoneda(borrador.totalPagosPagadosAnio, borrador.fondo.moneda),
          ],
          [
            "Saldo de cartera referencial",
            formatearMoneda(borrador.totalSaldoCartera, borrador.fondo.moneda),
          ],
          [
            "Avance de secciones",
            `${borrador.seccionesCompletas} de ${borrador.seccionesTotal} completas`,
          ],
        ],
      },
      paleta,
    ),
  );

  // Índice de las 8 secciones con su fuente y estado
  bloques.push(
    xmlParrafo("Resumen de secciones y fuentes", {
      color: paleta.navy,
      sizeHalfPt: 26,
      bold: true,
      spaceBefore: 240,
      spaceAfter: 80,
      borderBottomColor: paleta.blue,
      borderBottomSize: 8,
      keepNext: true,
    }),
  );
  bloques.push(
    xmlTabla(
      {
        columnas: ["N.º", "Sección", "Fuente", "Estado"],
        filas: borrador.secciones.map((s) => [
          String(s.numero),
          s.titulo,
          s.fuente,
          s.estado === "COMPLETO" ? "Completo" : "Pendiente",
        ]),
      },
      paleta,
    ),
  );

  // Salto de página antes del desarrollo de las 8 secciones
  bloques.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');

  for (const seccion of borrador.secciones) {
    bloques.push(
      xmlParrafo(`${seccion.numero}. ${seccion.titulo}`, {
        color: paleta.navy,
        sizeHalfPt: 24,
        bold: true,
        spaceBefore: 200,
        spaceAfter: 40,
        borderBottomColor: paleta.line,
        borderBottomSize: 6,
        keepNext: true,
      }),
    );
    bloques.push(
      xmlParrafo(
        `Fuente: ${seccion.fuente} · Estado: ${seccion.estado === "COMPLETO" ? "Completo" : "Pendiente"}`,
        {
          color: seccion.estado === "COMPLETO" ? paleta.success : paleta.warning,
          sizeHalfPt: 17,
          bold: true,
          spaceBefore: 0,
          spaceAfter: 80,
          keepNext: true,
        },
      ),
    );
    for (const parrafo of seccion.parrafos) {
      bloques.push(
        xmlParrafo(parrafo, {
          color: paleta.ink2,
          sizeHalfPt: 19,
          spaceBefore: 0,
          spaceAfter: 80,
        }),
      );
    }
    if (seccion.tabla) {
      bloques.push(xmlTabla(seccion.tabla, paleta));
      bloques.push(xmlParrafo("", { spaceBefore: 0, spaceAfter: 60 }));
    }
  }

  // Notas regulatorias finales
  bloques.push(
    xmlParrafo("Notas informativas", {
      color: paleta.navy,
      sizeHalfPt: 22,
      bold: true,
      spaceBefore: 220,
      spaceAfter: 60,
      borderBottomColor: paleta.line,
      borderBottomSize: 6,
      keepNext: true,
    }),
  );
  bloques.push(
    xmlParrafo(borrador.notaRentabilidad, {
      color: paleta.inkMuted,
      sizeHalfPt: 17,
      italic: true,
      spaceBefore: 0,
      spaceAfter: 60,
    }),
  );
  bloques.push(
    xmlParrafo(borrador.notaSmv, {
      color: paleta.inkMuted,
      sizeHalfPt: 17,
      spaceBefore: 0,
      spaceAfter: 60,
    }),
  );

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${bloques.join("\n    ")}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080" w:header="708" w:footer="708" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;
}

export function generarDocxMemoriaAnual(borrador: BorradorMemoriaAnual): {
  bytes: Buffer;
  nombreArchivo: string;
} {
  const paleta = obtenerPaletaReporte();
  const fecha = new Date(borrador.fechaGeneracionIso);
  const fechaValida = Number.isNaN(fecha.getTime()) ? new Date() : fecha;

  const entradas: EntradaZip[] = [
    { nombre: "[Content_Types].xml", contenido: Buffer.from(construirContentTypesXml(), "utf8") },
    { nombre: "_rels/.rels", contenido: Buffer.from(construirRootRelsXml(), "utf8") },
    { nombre: "docProps/core.xml", contenido: Buffer.from(construirCoreXml(borrador), "utf8") },
    {
      nombre: "word/_rels/document.xml.rels",
      contenido: Buffer.from(construirDocumentRelsXml(), "utf8"),
    },
    { nombre: "word/styles.xml", contenido: Buffer.from(construirStylesXml(paleta), "utf8") },
    {
      nombre: "word/document.xml",
      contenido: Buffer.from(construirDocumentXml(borrador, paleta), "utf8"),
    },
  ];

  const bytes = empaquetarZip(entradas, fechaValida);
  const codigoLimpio = sanitizarNombreArchivoReporte(borrador.fondo.codigo.toLowerCase());
  const nombreArchivo = sanitizarNombreArchivoReporte(
    `memoria-anual-${codigoLimpio}-${borrador.anio}.docx`,
  );

  return { bytes, nombreArchivo };
}
