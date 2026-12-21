import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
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
  const desplazamiento = hmac[hmac.length - 1] & 0x0f;
  const binario =
    ((hmac[desplazamiento] & 0x7f) << 24) |
    ((hmac[desplazamiento + 1] & 0xff) << 16) |
    ((hmac[desplazamiento + 2] & 0xff) << 8) |
    (hmac[desplazamiento + 3] & 0xff);
  return String(binario % 1_000_000).padStart(6, "0");
}

cargarVariablesEnv();

const DEV_PASSWORD = process.env.AUTH_DEV_PASSWORD ?? "";
const DEV_TOTP_SEED = process.env.AUTH_DEV_TOTP_SEED ?? "";

test.describe("Acceso, segundo factor y roles por portal", () => {
  test.beforeAll(() => {
    if (!DEV_PASSWORD || !DEV_TOTP_SEED) {
      throw new Error(
        "Se requieren AUTH_DEV_PASSWORD y AUTH_DEV_TOTP_SEED en el entorno o en .env para ejecutar tests/e2e/acceso.spec.ts.",
      );
    }
  });

  test("sin sesión redirige los tres portales a /ingresar", async ({ page }) => {
    for (const ruta of ["/inversionista", "/equipo", "/backoffice"]) {
      await page.goto(ruta);
      await expect(page).toHaveURL(new RegExp(`/ingresar\\?destino=${encodeURIComponent(ruta)}`));
      await expect(page.getByRole("heading", { name: "Iniciar sesión" })).toBeVisible();
    }

    const hayOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hayOverflow).toBe(false);
  });

  test("inversionista ingresa sin 2FA, accede solo a su portal y cierra sesión", async ({
    page,
  }) => {
    const inicioPrueba = new Date();
    const prisma = new PrismaClient();

    try {
      await page.goto("/ingresar");
      await page.waitForLoadState("load");
      await page.getByLabel("Correo electrónico").fill("inversionista@ejemplo.pe");
      await page.getByLabel("Contraseña").fill(DEV_PASSWORD);
      await page.getByRole("button", { name: "Ingresar" }).click();

      await expect(page).toHaveURL(/\/inversionista$/, { timeout: 15000 });
      await expect(page.getByRole("heading", { name: "Portal del inversionista" })).toBeVisible();

      await page.goto("/backoffice");
      await expect(page).toHaveURL(/\/acceso-denegado$/);
      await expect(
        page.getByRole("heading", { name: "No tienes permiso para este portal" }),
      ).toBeVisible();

      await page.goto("/equipo");
      await expect(page).toHaveURL(/\/acceso-denegado$/);

      await page.goto("/salir");
      await expect(page).toHaveURL(/\/ingresar$/, { timeout: 15000 });

      const eventos = await prisma.auditLog.findMany({
        where: {
          actorEmail: "inversionista@ejemplo.pe",
          createdAt: { gte: inicioPrueba },
        },
        select: { action: true },
      });
      const acciones = eventos.map((evento) => evento.action);
      expect(acciones).toContain("AUTH_LOGIN_SUCCESS");
      expect(acciones).toContain("AUTH_LOGOUT");
    } finally {
      await prisma.$disconnect();
    }
  });

  test("admin falla 2FA erróneo, ingresa con TOTP válido, se restringe a backoffice y deja auditoría", async ({
    page,
  }) => {
    const inicioPrueba = new Date();
    const prisma = new PrismaClient();

    try {
      await page.goto("/ingresar");
      await page.waitForLoadState("load");
      await page.getByLabel("Correo electrónico").fill("admin@ejemplo.pe");
      await page.getByLabel("Contraseña").fill(DEV_PASSWORD);
      await page.getByRole("button", { name: "Ingresar" }).click();

      await expect(page).toHaveURL(/\/segundo-factor$/, { timeout: 15000 });
      await page.waitForLoadState("load");
      await expect(page.getByRole("heading", { name: "Confirma tu identidad" })).toBeVisible();

      const campoCodigo = page.getByLabel("Código de verificación");
      await campoCodigo.fill("000000");
      await expect(campoCodigo).toHaveValue("000000");
      await page.getByRole("button", { name: "Verificar y continuar" }).click();
      await expect(page.locator(".lb-auth-alert--error")).toContainText(
        "El código ingresado no es válido",
        { timeout: 15000 },
      );

      const codigoValido = generarCodigoTotp(DEV_TOTP_SEED);
      await campoCodigo.fill(codigoValido);
      await expect(campoCodigo).toHaveValue(codigoValido);
      await page.getByRole("button", { name: "Verificar y continuar" }).click();

      await expect(page).toHaveURL(/\/backoffice$/, { timeout: 15000 });
      await expect(page.getByRole("heading", { name: "Todos los fondos" })).toBeVisible();

      await page.goto("/inversionista");
      await expect(page).toHaveURL(/\/acceso-denegado$/);

      await page.goto("/salir");
      await expect(page).toHaveURL(/\/ingresar$/, { timeout: 15000 });

      const eventos = await prisma.auditLog.findMany({
        where: {
          actorEmail: "admin@ejemplo.pe",
          createdAt: { gte: inicioPrueba },
        },
        select: { action: true },
      });
      const acciones = eventos.map((evento) => evento.action);
      expect(acciones).toContain("AUTH_2FA_FAILED");
      expect(acciones).toContain("AUTH_LOGIN_2FA_SUCCESS");
      expect(acciones).toContain("AUTH_LOGOUT");
    } finally {
      await prisma.$disconnect();
    }
  });

  test("comite ingresa con 2FA a /equipo y no accede a otros portales", async ({ page }) => {
    await page.goto("/ingresar");
    await page.waitForLoadState("load");
    await page.getByLabel("Correo electrónico").fill("comite@ejemplo.pe");
    await page.getByLabel("Contraseña").fill(DEV_PASSWORD);
    await page.getByRole("button", { name: "Ingresar" }).click();

    await expect(page).toHaveURL(/\/segundo-factor$/, { timeout: 15000 });
    await page.waitForLoadState("load");
    const codigoValido = generarCodigoTotp(DEV_TOTP_SEED);
    const campoCodigo = page.getByLabel("Código de verificación");
    await campoCodigo.fill(codigoValido);
    await expect(campoCodigo).toHaveValue(codigoValido);
    await page.getByRole("button", { name: "Verificar y continuar" }).click();

    await expect(page).toHaveURL(/\/equipo$/, { timeout: 15000 });
    await expect(
      page.getByRole("heading", { name: "Originación, comité y supervisión" }),
    ).toBeVisible();

    await page.goto("/backoffice");
    await expect(page).toHaveURL(/\/acceso-denegado$/);

    await page.goto("/salir");
    await expect(page).toHaveURL(/\/ingresar$/, { timeout: 15000 });
  });
});
