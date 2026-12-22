import { inflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import {
  construirBorradorMemoriaAnual,
  escaparXml,
  generarDocxMemoriaAnual,
} from "../../src/lib/reportes";
import { crearDatosBasePrueba } from "./fixtures";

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

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    crc = TABLA_CRC32[(crc ^ buffer[i]!) & 0xff]! ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function leerZip(zip: Buffer): Map<string, string> {
  // Buscar End of Central Directory (0x06054b50)
  let eocdOffset = -1;
  for (let i = zip.length - 22; i >= 0; i -= 1) {
    if (zip.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  expect(eocdOffset).toBeGreaterThanOrEqual(0);

  const totalEntradas = zip.readUInt16LE(eocdOffset + 10);
  const centralOffset = zip.readUInt32LE(eocdOffset + 16);

  const archivos = new Map<string, string>();
  let cursor = centralOffset;
  for (let idx = 0; idx < totalEntradas; idx += 1) {
    expect(zip.readUInt32LE(cursor)).toBe(0x02014b50);
    const metodo = zip.readUInt16LE(cursor + 10);
    const crcEsperado = zip.readUInt32LE(cursor + 16);
    const compSize = zip.readUInt32LE(cursor + 20);
    const uncompSize = zip.readUInt32LE(cursor + 24);
    const nameLen = zip.readUInt16LE(cursor + 28);
    const extraLen = zip.readUInt16LE(cursor + 30);
    const commentLen = zip.readUInt16LE(cursor + 32);
    const localOffset = zip.readUInt32LE(cursor + 42);
    const nombre = zip.subarray(cursor + 46, cursor + 46 + nameLen).toString("utf8");

    expect(zip.readUInt32LE(localOffset)).toBe(0x04034b50);
    const localNameLen = zip.readUInt16LE(localOffset + 26);
    const localExtraLen = zip.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    const rawCompressed = zip.subarray(dataStart, dataStart + compSize);
    const contenidoBuf = metodo === 8 ? inflateRawSync(rawCompressed) : rawCompressed;

    expect(contenidoBuf.length).toBe(uncompSize);
    expect(crc32(contenidoBuf)).toBe(crcEsperado);

    archivos.set(nombre, contenidoBuf.toString("utf8"));
    cursor += 46 + nameLen + extraLen + commentLen;
  }

  return archivos;
}

function validarEtiquetasXmlBalanceadas(xml: string): void {
  const sinDeclaracion = xml.replace(/<\?xml[\s\S]*?\?>/g, "").trim();
  const pila: string[] = [];
  const regex = /<\/?([a-zA-Z0-9:_-]+)(?:\s[^<>]*?)?(\/?)>/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(sinDeclaracion)) !== null) {
    const completo = match[0];
    const tag = match[1]!;
    const selfClosing = match[2] === "/";
    if (selfClosing) {
      continue;
    }
    if (completo.startsWith("</")) {
      const top = pila.pop();
      expect(top).toBe(tag);
    } else {
      pila.push(tag);
    }
  }
  expect(pila).toEqual([]);

  // Ningún "&" crudo fuera de entidades válidas
  const fueraDeTags = sinDeclaracion.replace(/<[^>]+>/g, "");
  expect(fueraDeTags).not.toMatch(/&(?!amp;|lt;|gt;|quot;|apos;)/);
  expect(fueraDeTags).not.toContain("<");
  expect(fueraDeTags).not.toContain(">");
}

describe("generador OOXML .docx nativo", () => {
  it("escapa estrictamente & < > \" ' y elimina caracteres de control XML inválidos", () => {
    const resultado = escaparXml("A & B <C> \"D\" 'E'\x00\x07\x0B");
    expect(resultado).toBe("A &amp; B &lt;C&gt; &quot;D&quot; &apos;E&apos;");
  });

  it("genera un paquete ZIP OOXML válido con todas las partes requeridas y XML bien formado", () => {
    const datos = crearDatosBasePrueba();
    const borrador = construirBorradorMemoriaAnual(datos);
    const { bytes, nombreArchivo } = generarDocxMemoriaAnual(borrador);

    expect(nombreArchivo).toBe("memoria-anual-fnd-pru-01-2026.docx");
    expect(bytes.subarray(0, 4).readUInt32LE(0)).toBe(0x04034b50);

    const entradas = leerZip(bytes);
    expect(entradas.has("[Content_Types].xml")).toBe(true);
    expect(entradas.has("_rels/.rels")).toBe(true);
    expect(entradas.has("docProps/core.xml")).toBe(true);
    expect(entradas.has("word/_rels/document.xml.rels")).toBe(true);
    expect(entradas.has("word/styles.xml")).toBe(true);
    expect(entradas.has("word/document.xml")).toBe(true);

    for (const contenido of entradas.values()) {
      validarEtiquetasXmlBalanceadas(contenido);
    }

    const docXml = entradas.get("word/document.xml")!;
    expect(docXml).toContain("Fondo Prueba Renta Fija &amp; Mixta");
    expect(docXml).toContain("&lt;Lima&gt; &amp; &quot;Revisión&quot;");
    expect(docXml).toContain("Actualización de tasación &lt;anual&gt;");
    expect(docXml).toContain("&apos;vigente&apos;");
    expect(docXml).toContain("Cartera por proyecto: originador, saldo, vencimiento, valor y LTV");
    expect(docXml).toContain("Estados financieros auditados");
    expect(docXml).toContain("Pendiente");
  });
});
