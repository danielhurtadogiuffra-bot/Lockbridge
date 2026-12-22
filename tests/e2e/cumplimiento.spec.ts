import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { expect, test, type Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "better-auth/crypto";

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
  const desplazamiento = hmac[hmac.length - 1] & 0x0f;
  const binario =
    ((hmac[desplazamiento] & 0x7f) << 24) |
    ((hmac[desplazamiento + 1] & 0xff) << 16) |
    ((hmac[desplazamiento + 2] & 0xff) << 8) |
    (hmac[desplazamiento + 3] & 0xff);
  return String(binario % 1_000_000).padStart(6, "0");
}

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i]!;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function crearChunkPng(tipo: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const tipoBuf = Buffer.from(tipo, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([tipoBuf, data])), 0);
  return Buffer.concat([len, tipoBuf, data, crc]);
}

function crearPngSintetico(
  ancho: number,
  alto: number,
  fondoRgb: readonly [number, number, number],
  bandaRgb: readonly [number, number, number],
): Buffer {
  const firma = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(ancho, 0);
  ihdr.writeUInt32BE(alto, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  const stride = 1 + ancho * 3;
  const raw = Buffer.alloc(stride * alto);
  for (let y = 0; y < alto; y += 1) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // filter none
    const esBanda = y < 16 || y >= alto - 8;
    const [r, g, b] = esBanda ? bandaRgb : fondoRgb;
    for (let x = 0; x < ancho; x += 1) {
      const px = rowStart + 1 + x * 3;
      const esRecuadro =
        x >= 18 && x < ancho - 18 && y >= 32 && y < alto - 28 && !esBanda && (x < 58 || y % 14 < 5);
      raw[px] = esRecuadro ? bandaRgb[0] : r;
      raw[px + 1] = esRecuadro ? bandaRgb[1] : g;
      raw[px + 2] = esRecuadro ? bandaRgb[2] : b;
    }
  }
  const idat = zlib.deflateSync(raw);
  return Buffer.concat([
    firma,
    crearChunkPng("IHDR", ihdr),
    crearChunkPng("IDAT", idat),
    crearChunkPng("IEND", Buffer.alloc(0)),
  ]);
}

cargarVariablesEnv();

const INV_EMAIL = "elena.identidad.e2e@ejemplo.pe";
const INV_PWD = "IdentidadE2eSegura2026";
const ADMIN_EMAIL = "admin@ejemplo.pe";
const ADMIN_PWD = process.env.AUTH_DEV_PASSWORD ?? "";
const DEV_TOTP_SEED_RAW = process.env.AUTH_DEV_TOTP_SEED ?? "";
const CAPTURAS_DIR =
  process.env.CAPTURAS_ISSUE_32_DIR ??
  "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/e9aee7e2-4ff3-4236-a839-4f0af3e44279";

// PNGs ficticios decodificables por Chromium (sin datos personales reales)
const PNG_ANVERSO = crearPngSintetico(240, 148, [230, 236, 245], [0, 51, 124]);
const PNG_REVERSO = crearPngSintetico(240, 148, [238, 241, 244], [33, 50, 66]);
const PNG_SELFIE = crearPngSintetico(240, 148, [234, 245, 238], [46, 125, 79]);

async function limpiarDatosE2e(prisma: PrismaClient): Promise<void> {
  const usuario = await prisma.user.findUnique({
    where: { email: INV_EMAIL },
    select: { id: true },
  });
  await prisma.participe.deleteMany({ where: { correo: INV_EMAIL } });
  if (usuario) {
    await prisma.auditLog.deleteMany({
      where: {
        OR: [{ actorId: usuario.id }, { actorEmail: INV_EMAIL }],
      },
    });
    await prisma.user.delete({ where: { id: usuario.id } });
  }
}

async function prepararInversionistaE2e(prisma: PrismaClient): Promise<string> {
  const usuarioId = `e2e-inv-id-${Date.now()}`;
  const passwordHash = await hashPassword(INV_PWD);
  await prisma.user.create({
    data: {
      id: usuarioId,
      name: "Elena Rojas Castillo",
      email: INV_EMAIL,
      emailVerified: true,
      rol: "INVERSIONISTA",
      accounts: {
        create: {
          id: `acc-${usuarioId}`,
          accountId: usuarioId,
          providerId: "credential",
          password: passwordHash,
        },
      },
      fichaCliente: {
        create: {
          estadoAlta: "EN_COMPLETADO",
          tipoDocumento: "DNI",
          numeroDocumento: "45981234",
          nombres: "Elena",
          apellidos: "Rojas Castillo",
          telefono: "987111222",
          direccionCompleta: "Av. Pardo 650",
          distrito: "Miraflores",
          ciudad: "Lima",
          ocupacion: "Ingeniera industrial",
          origenFondos: "INGRESOS_TRABAJO",
          esPep: false,
          aceptaPrivacidad: true,
          aceptaPrivacidadEn: new Date(),
          vigenteHasta: new Date("2027-12-22T23:59:59Z"),
          bancoPago: "Interbank",
          tipoCuentaPago: "AHORROS",
          monedaCuentaPago: "USD",
          numeroCuentaPago: "200300999111",
          titularCuentaPago: "Elena Rojas Castillo",
          titularidadConfirmada: true,
        },
      },
    },
  });
  return usuarioId;
}

async function verificarSinDesbordeHorizontal(page: Page): Promise<void> {
  const res = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(res.scrollWidth).toBeLessThanOrEqual(res.innerWidth + 1);
}

async function iniciarSesion(page: Page, email: string, password: string): Promise<void> {
  await page.goto("/ingresar");
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole("button", { name: /Ingresar|Iniciar sesión/i }).click();
}

test.describe("Identidad, prueba de vida y revisión de cumplimiento (#32)", () => {
  test("flujo completo escritorio y móvil: inversionista valida identidad -> backoffice revisa, descarga evidencia y aprueba", async ({
    browser,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "desktop",
      "El flujo completo se ejecuta una sola vez en desktop con capturas de escritorio y móvil.",
    );
    test.skip(!ADMIN_PWD, "Requiere AUTH_DEV_PASSWORD en .env para ingresar como ADMIN.");
    test.setTimeout(120_000);

    const prisma = new PrismaClient();
    await limpiarDatosE2e(prisma);
    const usuarioId = await prepararInversionistaE2e(prisma);
    const guardarCapturas = fs.existsSync(CAPTURAS_DIR);

    const ctxInv = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const ctxAdmin = await browser.newContext({ viewport: { width: 1280, height: 800 } });

    try {
      // 1. Inversionista inicia sesión, entra a /inversionista/identidad, sube evidencias
      const pageInv = await ctxInv.newPage();
      await iniciarSesion(pageInv, INV_EMAIL, INV_PWD);
      await pageInv.waitForURL(/\/inversionista/);

      await pageInv.goto("/inversionista/identidad");
      await expect(
        pageInv.getByRole("heading", { level: 2, name: "Valida tu identidad" }),
      ).toBeVisible();
      await verificarSinDesbordeHorizontal(pageInv);

      await pageInv.locator("#ev-dni-anverso").setInputFiles({
        name: "dni-anverso-ficticio.png",
        mimeType: "image/png",
        buffer: PNG_ANVERSO,
      });
      await pageInv.locator("#ev-dni-reverso").setInputFiles({
        name: "dni-reverso-ficticio.png",
        mimeType: "image/png",
        buffer: PNG_REVERSO,
      });
      await pageInv.locator("#ev-selfie").setInputFiles({
        name: "selfie-prueba-vida.png",
        mimeType: "image/png",
        buffer: PNG_SELFIE,
      });

      await pageInv.getByRole("button", { name: "Validar identidad" }).click();
      await expect(pageInv.getByText("Identidad validada").first()).toBeVisible({
        timeout: 15_000,
      });
      await expect(pageInv.getByText("En revisión").first()).toBeVisible();

      // Confirmar que la vista del inversionista NO expone puntaje ni detalles internos
      const textoPaginaInv = await pageInv.locator("body").innerText();
      expect(textoPaginaInv).not.toContain("98.60");
      expect(textoPaginaInv).not.toContain("98.6%");
      expect(textoPaginaInv).not.toContain("OFAC");
      expect(textoPaginaInv).not.toContain("puntaje");

      await verificarSinDesbordeHorizontal(pageInv);
      if (guardarCapturas) {
        await pageInv.screenshot({
          path: path.join(CAPTURAS_DIR, "issue-32-identidad-escritorio.png"),
          fullPage: true,
        });
      }

      await pageInv.setViewportSize({ width: 390, height: 844 });
      await verificarSinDesbordeHorizontal(pageInv);
      if (guardarCapturas) {
        await pageInv.screenshot({
          path: path.join(CAPTURAS_DIR, "issue-32-identidad-movil.png"),
          fullPage: true,
        });
      }

      // 2. ADMIN revisa en /backoffice/cumplimiento, descarga evidencia, evalúa PLAFT y aprueba
      const pageAdmin = await ctxAdmin.newPage();
      await iniciarSesion(pageAdmin, ADMIN_EMAIL, ADMIN_PWD);
      await pageAdmin.waitForURL(/\/(backoffice|segundo-factor)/, { timeout: 15_000 });
      if (pageAdmin.url().includes("/segundo-factor")) {
        const seed = DEV_TOTP_SEED_RAW.trim().toUpperCase().replace(/\s+/g, "");
        if (!seed) {
          throw new Error("Falta AUTH_DEV_TOTP_SEED en .env para completar 2FA de ADMIN.");
        }
        const codigo = generarCodigoTotp(seed);
        await pageAdmin.getByLabel("Código de verificación").fill(codigo);
        await pageAdmin.getByRole("button", { name: "Verificar y continuar" }).click();
        await expect(pageAdmin).toHaveURL(/\/backoffice$/, { timeout: 15_000 });
      }

      await pageAdmin.goto("/backoffice/cumplimiento");
      await expect(
        pageAdmin.getByRole("heading", { level: 1, name: "Cumplimiento" }),
      ).toBeVisible();
      await expect(pageAdmin.locator(".lb-cm-table-desktop")).toBeVisible();
      await expect(pageAdmin.locator(".lb-cm-cards-mobile")).toBeHidden();
      await expect(
        pageAdmin.locator(".lb-cm-table-desktop").getByText("Elena Rojas Castillo"),
      ).toBeVisible();

      await verificarSinDesbordeHorizontal(pageAdmin);
      if (guardarCapturas) {
        await pageAdmin.screenshot({
          path: path.join(CAPTURAS_DIR, "issue-32-bandeja-escritorio.png"),
          fullPage: true,
        });
      }

      await pageAdmin.setViewportSize({ width: 390, height: 844 });
      await expect(pageAdmin.locator(".lb-cm-table-desktop")).toBeHidden();
      await expect(pageAdmin.locator(".lb-cm-cards-mobile")).toBeVisible();
      await expect(
        pageAdmin.locator(".lb-cm-cards-mobile").getByText("Elena Rojas Castillo"),
      ).toBeVisible();
      await verificarSinDesbordeHorizontal(pageAdmin);
      if (guardarCapturas) {
        await pageAdmin.screenshot({
          path: path.join(CAPTURAS_DIR, "issue-32-bandeja-movil.png"),
          fullPage: true,
        });
      }

      await pageAdmin.setViewportSize({ width: 1280, height: 800 });
      await expect(pageAdmin.locator(".lb-cm-table-desktop")).toBeVisible();
      await pageAdmin
        .locator(".lb-cm-table-desktop")
        .getByRole("link", { name: /Revisar expediente de Elena Rojas Castillo/i })
        .click();
      await expect(pageAdmin).toHaveURL(/\/backoffice\/cumplimiento\//);
      await expect(pageAdmin.getByText("98.60 %")).toBeVisible();
      await expect(pageAdmin.getByText("Evidencias privadas")).toBeVisible();
      await expect(async () => {
        const estadoImgs = await pageAdmin.evaluate(() =>
          Array.from(document.querySelectorAll(".lb-cm-ev-img")).map((el) => {
            const img = el as HTMLImageElement;
            return img.complete && img.naturalWidth > 0;
          }),
        );
        expect(estadoImgs.length).toBe(3);
        expect(estadoImgs.every(Boolean)).toBe(true);
      }).toPass({ timeout: 10_000 });

      // Verificar descarga de evidencia y cabeceras de seguridad
      const hrefEvidencia = await pageAdmin
        .getByRole("link", { name: "Descargar evidencia" })
        .first()
        .getAttribute("href");
      expect(hrefEvidencia).toBeTruthy();
      const respEv = await pageAdmin.request.get(hrefEvidencia!);
      expect(respEv.status()).toBe(200);
      expect(respEv.headers()["cache-control"]).toContain("private");
      expect(respEv.headers()["cache-control"]).toContain("no-store");
      expect(respEv.headers()["x-content-type-options"]).toBe("nosniff");

      // Verificar que el inversionista no pueda acceder a la evidencia privada (redirige a /acceso-denegado)
      const respInvEv = await pageInv.request.get(hrefEvidencia!, { maxRedirects: 0 });
      expect([307, 308, 403]).toContain(respInvEv.status());

      await verificarSinDesbordeHorizontal(pageAdmin);
      if (guardarCapturas) {
        await pageAdmin.screenshot({
          path: path.join(CAPTURAS_DIR, "issue-32-expediente-escritorio.png"),
          fullPage: true,
        });
      }

      await pageAdmin.setViewportSize({ width: 390, height: 844 });
      await verificarSinDesbordeHorizontal(pageAdmin);
      if (guardarCapturas) {
        await pageAdmin.screenshot({
          path: path.join(CAPTURAS_DIR, "issue-32-expediente-movil.png"),
          fullPage: true,
        });
      }

      await pageAdmin.setViewportSize({ width: 1280, height: 800 });
      await pageAdmin.locator("#cm-listas-detalle").fill("Sin hallazgos en verificación ficticia.");
      await pageAdmin.locator("#cm-notas-internas").fill("Expediente completo para aprobación.");
      await pageAdmin.getByRole("button", { name: "Aprobar y crear partícipe" }).click();
      await expect(pageAdmin.getByText("Partícipe creado y vinculado por usuario")).toBeVisible({
        timeout: 15_000,
      });

      // Verificar en BD que el Participe fue creado vinculado EXCLUSIVAMENTE por usuarioId
      const participe = await prisma.participe.findUnique({ where: { usuarioId } });
      expect(participe).not.toBeNull();
      expect(participe?.correo).toBe(INV_EMAIL);

      const logs = await prisma.auditLog.findMany({
        where: {
          action: {
            in: [
              "IDENTIDAD_VERIFICACION_ENVIADA",
              "EVIDENCIA_IDENTIDAD_CONSULTADA",
              "CUMPLIMIENTO_APROBADO",
            ],
          },
        },
      });
      expect(logs.length).toBeGreaterThanOrEqual(3);
    } finally {
      await ctxInv.close();
      await ctxAdmin.close();
      await limpiarDatosE2e(prisma);
      await prisma.$disconnect();
    }
  });
});
