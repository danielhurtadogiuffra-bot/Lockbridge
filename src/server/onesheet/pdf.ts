import { chromium } from "@playwright/test";
import { renderizarHtmlPdfOneSheet } from "../../components/onesheet/html-pdf";
import type { DatosOneSheet, DatosOneSheetVista } from "../../lib/onesheet";

export interface OpcionesGenerarPdfOneSheet {
  mostrarBloqueInversion?: boolean;
}

export async function generarPdfOneSheet(
  datos: DatosOneSheet | DatosOneSheetVista,
  opciones?: OpcionesGenerarPdfOneSheet,
): Promise<Buffer> {
  const html = renderizarHtmlPdfOneSheet(datos, opciones);

  const browser = await chromium.launch({
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });

  try {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 900 },
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();
    await page.setContent(html, { waitUntil: "load" });
    await page.evaluate(async () => {
      if (document.fonts && "ready" in document.fonts) {
        await document.fonts.ready;
      }
    });

    const pdfBytes = await page.pdf({
      format: "A4",
      landscape: true,
      printBackground: true,
      preferCSSPageSize: true,
    });

    return Buffer.from(pdfBytes);
  } finally {
    await browser.close();
  }
}
