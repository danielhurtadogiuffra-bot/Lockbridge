import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { PrismaClient } from "@prisma/client";

function cargarVariablesEnv(): void {
  const rutaEnv = path.resolve(process.cwd(), ".env");
  if (!fs.existsSync(rutaEnv)) {
    return;
  }
  const contenido = fs.readFileSync(rutaEnv, "utf8");
  for (const lineaCruda of contenido.split(/\r?\n/)) {
    const linea = lineaCruda.trim();
    if (!linea || linea.startsWith("#")) {
      continue;
    }
    const separador = linea.indexOf("=");
    if (separador === -1) {
      continue;
    }
    const clave = linea.slice(0, separador).trim();
    if (!clave || process.env[clave] !== undefined) {
      continue;
    }
    let valor = linea.slice(separador + 1).trim();
    if (
      (valor.startsWith('"') && valor.endsWith('"')) ||
      (valor.startsWith("'") && valor.endsWith("'"))
    ) {
      valor = valor.slice(1, -1);
    }
    process.env[clave] = valor;
  }
}

function decodificarBase32(base32: string): Buffer {
  const alfabeto = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const limpio = base32.toUpperCase().replace(/=+$/, "").replace(/\s+/g, "");
  let bits = "";
  for (const caracter of limpio) {
    const indice = alfabeto.indexOf(caracter);
    if (indice === -1) {
      throw new Error(`Carácter Base32 no válido: ${caracter}`);
    }
    bits += indice.toString(2).padStart(5, "0");
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) {
    bytes.push(Number.parseInt(bits.slice(i, i + 8), 2));
  }
  return Buffer.from(bytes);
}

function generarCodigoTotp(base32Seed: string): string {
  const clave = decodificarBase32(base32Seed);
  const contador = Math.floor(Date.now() / 1000 / 30);
  const mensaje = Buffer.alloc(8);
  mensaje.writeBigUInt64BE(BigInt(contador));
  const hmac = crypto.createHmac("sha1", clave).update(mensaje).digest();
  const desplazamiento = hmac[hmac.length - 1]! & 0x0f;
  const binario =
    ((hmac[desplazamiento]! & 0x7f) << 24) |
    ((hmac[desplazamiento + 1]! & 0xff) << 16) |
    ((hmac[desplazamiento + 2]! & 0xff) << 8) |
    (hmac[desplazamiento + 3]! & 0xff);
  return String(binario % 1_000_000).padStart(6, "0");
}

cargarVariablesEnv();

const DEV_PASSWORD = process.env.AUTH_DEV_PASSWORD ?? "";
const DEV_TOTP_SEED_RAW = process.env.AUTH_DEV_TOTP_SEED ?? "";
const CAPTURAS_DIR = process.env.CAPTURAS_DIR?.trim() || "";
const FONDO_ID = "fnd-and-01";
const ANIO = 2026;

const SECCIONES_ESPERADAS = [
  "Datos generales y política de inversiones",
  "Comité de inversiones",
  "Política de distribución",
  "Resultado operativo",
  "Cartera por proyecto: originador, saldo, vencimiento, valor y LTV",
  "Hechos relevantes del año",
  "Valor cuota y número de cuotas",
  "Estados financieros auditados",
] as const;

async function iniciarSesionBackoffice(page: Page, email: string): Promise<void> {
  const devTotpSeed = DEV_TOTP_SEED_RAW.trim().toUpperCase().replace(/\s+/g, "");

  await page.goto("/ingresar");
  await page.waitForLoadState("load");
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByLabel("Contraseña").fill(DEV_PASSWORD);
  await page.getByRole("button", { name: "Ingresar" }).click();

  await expect(page).toHaveURL(/\/segundo-factor$/, { timeout: 15000 });
  await page.waitForLoadState("load");

  const codigo = generarCodigoTotp(devTotpSeed);
  const campoCodigo = page.getByLabel("Código de verificación");
  await campoCodigo.fill(codigo);
  await page.getByRole("button", { name: "Verificar y continuar" }).click();

  await expect(page).toHaveURL(/\/backoffice$/, { timeout: 15000 });
}

async function iniciarSesionInversionista(page: Page): Promise<void> {
  await page.goto("/ingresar");
  await page.waitForLoadState("load");
  await page.getByLabel("Correo electrónico").fill("inversionista@ejemplo.pe");
  await page.getByLabel("Contraseña").fill(DEV_PASSWORD);
  await page.getByRole("button", { name: "Ingresar" }).click();

  await expect(page).toHaveURL(/\/inversionista/, { timeout: 15000 });
}

async function verificarSinDesbordeHorizontal(page: Page): Promise<void> {
  const dims = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(dims.scrollWidth).toBeLessThanOrEqual(dims.clientWidth);
}

function verificarHeadersDescargaSegura(headers: Record<string, string>): void {
  expect(headers["content-disposition"]).toContain("attachment;");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["cache-control"]).toBe("private, no-store");
}

function guardarCapturaSiAplica(nombreArchivo: string): string | null {
  if (!CAPTURAS_DIR) {
    return null;
  }
  fs.mkdirSync(CAPTURAS_DIR, { recursive: true });
  return path.join(CAPTURAS_DIR, nombreArchivo);
}

test.describe("Reportes y memoria anual", () => {
  test.describe.configure({ mode: "serial" });

  test("permite revisar borrador, descargar DOCX/XLSX, publicar y ver en portal del inversionista", async ({
    page,
  }, testInfo) => {
    test.skip(
      !DEV_PASSWORD || !DEV_TOTP_SEED_RAW,
      "Requiere AUTH_DEV_PASSWORD y AUTH_DEV_TOTP_SEED en el entorno.",
    );

    const esMovil = testInfo.project.name === "mobile";
    const emailBackoffice = esMovil ? "admin@ejemplo.pe" : "backoffice@ejemplo.pe";
    const prisma = new PrismaClient();

    if (esMovil) {
      await page.waitForTimeout(11000);
    }

    try {
      await iniciarSesionBackoffice(page, emailBackoffice);

      // Navegar desde la barra lateral en escritorio o menú desplegable en móvil
      const toggleMovil = page.getByRole("button", { name: "Menú", exact: true });
      if (await toggleMovil.isVisible()) {
        await toggleMovil.click();
      }
      await page.getByRole("link", { name: "Reportes", exact: true }).click();
      await expect(page).toHaveURL(/\/backoffice\/reportes/, { timeout: 15000 });

      await page.goto(`/backoffice/reportes?fondoId=${FONDO_ID}&anio=${ANIO}`);
      await page.waitForLoadState("networkidle");

      await expect(page.getByRole("heading", { name: "Memoria anual y reportes" })).toBeVisible();
      await expect(page.getByRole("heading", { name: `Memoria anual ${ANIO}` })).toBeVisible();

      const panelMemoria = page.locator(".lb-rep-sections-list");
      for (const seccion of SECCIONES_ESPERADAS) {
        await expect(panelMemoria.getByText(seccion, { exact: true })).toBeVisible();
      }

      await expect(page.getByText("Pendiente de opinión legal")).toBeVisible();
      await verificarSinDesbordeHorizontal(page);

      const capturaReportes = guardarCapturaSiAplica(
        esMovil ? "issue-37-reportes-movil.png" : "issue-37-reportes-escritorio.png",
      );
      if (capturaReportes) {
        await page.screenshot({ path: capturaReportes, fullPage: true });
      }

      // Verificar descarga DOCX (headers + magic bytes ZIP PK\x03\x04)
      const resDocx = await page.request.get(
        `/backoffice/reportes/api/memoria/docx?fondoId=${FONDO_ID}&anio=${ANIO}`,
      );
      expect(resDocx.status()).toBe(200);
      verificarHeadersDescargaSegura(resDocx.headers());
      const bufDocx = await resDocx.body();
      expect(bufDocx.subarray(0, 4).readUInt32LE(0)).toBe(0x04034b50);

      // Verificar descarga de los 4 XLSX
      for (const tipo of ["participes", "valor_cuota", "pagos", "resultado_operativo"]) {
        const resXlsx = await page.request.get(
          `/backoffice/reportes/api/xlsx?fondoId=${FONDO_ID}&anio=${ANIO}&tipo=${tipo}`,
        );
        expect(resXlsx.status()).toBe(200);
        verificarHeadersDescargaSegura(resXlsx.headers());
        const bufXlsx = await resXlsx.body();
        expect(bufXlsx.subarray(0, 4).readUInt32LE(0)).toBe(0x04034b50);
      }

      // Publicar memoria anual en Documentos del fondo
      await page.getByRole("button", { name: "Publicar en Documentos del fondo" }).click();
      await expect(page.getByText("Publicación registrada")).toBeVisible({ timeout: 15000 });
      await expect(
        page.getByText(`Memoria anual ${ANIO} · Fondo Andino Renta Fija I`).first(),
      ).toBeVisible();

      // Confirmar auditoría en base de datos
      const logs = await prisma.auditLog.findMany({
        where: {
          action: {
            in: [
              "REPORTE_MEMORIA_DOCX_DESCARGADO",
              "REPORTE_XLSX_DESCARGADO",
              "REPORTE_MEMORIA_PUBLICADO",
            ],
          },
        },
      });
      const acciones = new Set(logs.map((l) => l.action));
      expect(acciones.has("REPORTE_MEMORIA_DOCX_DESCARGADO")).toBe(true);
      expect(acciones.has("REPORTE_XLSX_DESCARGADO")).toBe(true);
      expect(acciones.has("REPORTE_MEMORIA_PUBLICADO")).toBe(true);

      // Cerrar sesión y esperar a que signOut complete antes de ingresar como INVERSIONISTA
      await page.goto("/salir");
      await expect(page).toHaveURL(/\/ingresar/, { timeout: 15000 });
      await page.waitForTimeout(1500);
      await iniciarSesionInversionista(page);

      // Verificar que INVERSIONISTA no puede consumir endpoints de reportes (307 del middleware o 403 directo)
      const resProhibido = await page.request.get(
        `/backoffice/reportes/api/memoria/docx?fondoId=${FONDO_ID}&anio=${ANIO}`,
        { maxRedirects: 0 },
      );
      expect([307, 403]).toContain(resProhibido.status());
      if (resProhibido.status() === 307) {
        expect(resProhibido.headers()["location"]).toContain("/acceso-denegado");
      }

      // Verificar que ve y descarga la memoria publicada en Documentos
      await page.goto("/inversionista/documentos");
      await page.waitForLoadState("networkidle");
      await expect(
        page.getByText(`Memoria anual ${ANIO} · Fondo Andino Renta Fija I`),
      ).toBeVisible();
      await verificarSinDesbordeHorizontal(page);

      const capturaPublicado = guardarCapturaSiAplica(
        esMovil ? "issue-37-publicado-movil.png" : "issue-37-publicado-escritorio.png",
      );
      if (capturaPublicado) {
        await page.screenshot({ path: capturaPublicado, fullPage: true });
      }

      const enlaceDescarga = page
        .locator(".lb-inv-docs-row", {
          hasText: `Memoria anual ${ANIO} · Fondo Andino Renta Fija I`,
        })
        .getByRole("link", { name: "Descargar" });
      const hrefDescarga = await enlaceDescarga.getAttribute("href");
      expect(hrefDescarga).toBeTruthy();

      const resInvDescarga = await page.request.get(hrefDescarga!);
      expect(resInvDescarga.status()).toBe(200);
      verificarHeadersDescargaSegura(resInvDescarga.headers());
      const bufInv = await resInvDescarga.body();
      expect(bufInv.subarray(0, 4).readUInt32LE(0)).toBe(0x04034b50);
    } finally {
      await prisma.$disconnect();
    }
  });
});
