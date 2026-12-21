import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { crearRepositorioUsuariosPrisma, crearServicioUsuarios } from "../../src/server/usuarios";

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

const ADMIN_EMAIL = "piloto.admin@ejemplo.pe";
const ADMIN_TEMP_PWD = "TempAdminPiloto2026";
const ADMIN_NEW_PWD = "AdminPilotoFinal2026";
const INV_EMAIL = "inv.piloto@ejemplo.pe";
const INV_PWD = "InvPilotoSegura2026";
const BO_EMAIL = "bo.piloto@ejemplo.pe";
const BO_PWD = "BackofficePiloto2026";

async function limpiarUsuariosPiloto(prisma: PrismaClient): Promise<void> {
  const correos = [ADMIN_EMAIL, INV_EMAIL, BO_EMAIL];
  const usuarios = await prisma.user.findMany({
    where: { email: { in: correos } },
    select: { id: true },
  });
  const ids = usuarios.map((u) => u.id);
  if (ids.length > 0) {
    await prisma.participe.updateMany({
      where: { usuarioId: { in: ids } },
      data: { usuarioId: null },
    });
    await prisma.user.deleteMany({
      where: { id: { in: ids } },
    });
  }
  await prisma.invitacionUsuario.deleteMany({
    where: { email: { in: correos } },
  });
  await prisma.auditLog.deleteMany({
    where: {
      OR: [
        { actorEmail: { in: correos } },
        { action: { in: ["ADMIN_INICIAL_CREADO", "USUARIO_INVITADO", "USUARIO_ACTIVADO"] } },
      ],
    },
  });
}

test.describe("Preparación del piloto: primer admin, invitaciones y vínculo con partícipes", () => {
  test("flujo completo en escritorio: bootstrap admin, cambio de clave, 2FA, invitación, activación y auditoría", async ({
    page,
    browser,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "desktop",
      "El flujo completo corre una sola vez en desktop.",
    );
    test.setTimeout(90_000);

    const prisma = new PrismaClient();
    try {
      await limpiarUsuariosPiloto(prisma);

      const participeLibre = await prisma.participe.findFirst({
        where: { usuarioId: null },
        orderBy: { id: "asc" },
        select: { id: true, nombre: true },
      });
      if (!participeLibre) {
        throw new Error("Se requiere al menos un partícipe libre en el seed para esta prueba.");
      }

      const servicio = crearServicioUsuarios({
        repositorio: crearRepositorioUsuariosPrisma(prisma),
      });
      await servicio.crearPrimerAdmin({
        correo: ADMIN_EMAIL,
        nombre: "Elena Vargas",
        passwordTemporal: ADMIN_TEMP_PWD,
      });

      // 1. Primer ingreso del admin temporal -> obligatorio cambiar clave antes de 2FA o portales.
      await page.goto("/ingresar");
      await page.getByLabel("Correo electrónico").fill(ADMIN_EMAIL);
      await page.getByLabel("Contraseña").fill(ADMIN_TEMP_PWD);
      await page.getByRole("button", { name: "Ingresar" }).click();

      await expect(page).toHaveURL(/\/cambiar-clave/, { timeout: 20_000 });
      await expect(page.getByRole("heading", { name: "Actualiza tu contraseña" })).toBeVisible();

      // Bloqueo de portales y segundo-factor mientras requiereCambioClave sea true.
      await page.goto("/backoffice");
      await expect(page).toHaveURL(/\/cambiar-clave/, { timeout: 15_000 });
      await page.goto("/segundo-factor");
      await expect(page).toHaveURL(/\/cambiar-clave/, { timeout: 15_000 });

      // Cambiar contraseña temporal.
      await page.getByLabel("Contraseña temporal").fill(ADMIN_TEMP_PWD);
      await page.getByLabel("Nueva contraseña", { exact: true }).fill(ADMIN_NEW_PWD);
      await page.getByLabel("Confirmar nueva contraseña").fill(ADMIN_NEW_PWD);
      await page.getByRole("button", { name: "Guardar y continuar" }).click();

      // Ahora exige configurar 2FA antes de entrar a /backoffice.
      await expect(page).toHaveURL(/\/segundo-factor\?configurar=1/, { timeout: 20_000 });
      await expect(
        page.getByRole("heading", { name: "Activa la verificación en dos pasos" }),
      ).toBeVisible();
      await page.getByLabel("Contraseña actual").fill(ADMIN_NEW_PWD);
      await page.getByRole("button", { name: "Generar clave de verificación" }).click();

      const secretoAdmin = (await page.locator(".lb-auth-secret-value").first().innerText()).trim();
      await page.getByLabel("Código de 6 dígitos").fill(generarCodigoTotp(secretoAdmin));
      await page.getByRole("button", { name: "Confirmar y activar" }).click();

      await expect(page).toHaveURL(/\/backoffice$/, { timeout: 20_000 });
      await expect(page.getByRole("heading", { name: "Todos los fondos" })).toBeVisible();

      // 2. Ir a /backoffice/usuarios e invitar un INVERSIONISTA vinculado al partícipe libre.
      await page.getByRole("link", { name: "Usuarios" }).click();
      await expect(page).toHaveURL(/\/backoffice\/usuarios$/, { timeout: 15_000 });
      await expect(page.getByRole("heading", { name: "Usuarios y accesos" })).toBeVisible();

      const overflowDesktop = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(overflowDesktop).toBe(false);

      await page.getByLabel("Nombre completo").fill("Mateo Salgado");
      await page.getByLabel("Correo electrónico").fill(INV_EMAIL);
      await page.getByLabel("Rol").selectOption("INVERSIONISTA");
      await page.getByLabel(/Partícipe vinculado/).selectOption(participeLibre.id);
      await page.getByRole("button", { name: "Generar enlace de invitación" }).click();

      const enlaceInversionista = await page
        .getByLabel("Enlace de activación generado")
        .inputValue();
      expect(enlaceInversionista).toContain("/activar?token=");

      // Invitar un usuario BACKOFFICE asignado solo a fnd-and-01.
      await page.getByLabel("Nombre completo").fill("Sofía Herrera");
      await page.getByLabel("Correo electrónico").fill(BO_EMAIL);
      await page.getByLabel("Rol").selectOption("BACKOFFICE");
      await page
        .getByRole("group", { name: /Fondos asignados/ })
        .getByRole("checkbox", { name: /Fondo Andino Renta Fija I/ })
        .check();
      await page.getByRole("button", { name: "Generar enlace de invitación" }).click();

      await expect(page.getByText(/Enlace de activación para Sofía Herrera/)).toBeVisible({
        timeout: 15_000,
      });
      const enlaceBackoffice = await page.getByLabel("Enlace de activación generado").inputValue();
      expect(enlaceBackoffice).toContain("/activar?token=");

      // 3. Activar cuenta INVERSIONISTA en un contexto limpio.
      const ctxInv = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const pageInv = await ctxInv.newPage();
      await pageInv.goto(
        new URL(enlaceInversionista).pathname + new URL(enlaceInversionista).search,
      );
      await expect(pageInv.getByRole("heading", { name: "Hola, Mateo Salgado" })).toBeVisible();
      await pageInv.getByLabel("Nueva contraseña").fill(INV_PWD);
      await pageInv.getByLabel("Confirmar contraseña").fill(INV_PWD);
      await pageInv.getByRole("button", { name: "Activar cuenta" }).click();

      await expect(pageInv).toHaveURL(/\/inversionista$/, { timeout: 20_000 });
      await expect(pageInv.getByRole("heading", { name: "Mi cartera" })).toBeVisible();
      await expect(pageInv.getByText(`Hola, ${participeLibre.nombre}`)).toBeVisible();
      await expect(pageInv.getByText("Diego Morales Salas")).toHaveCount(0);

      // Reuso del enlace de un solo uso -> rechazado.
      await pageInv.goto(
        new URL(enlaceInversionista).pathname + new URL(enlaceInversionista).search,
      );
      await expect(pageInv.getByRole("heading", { name: "Enlace no disponible" })).toBeVisible();
      await expect(pageInv.getByText(/ya fue utilizado/)).toBeVisible();
      await ctxInv.close();

      // 4. Activar cuenta BACKOFFICE (contraseña + 2FA) en contexto limpio.
      const ctxBo = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const pageBo = await ctxBo.newPage();
      await pageBo.goto(new URL(enlaceBackoffice).pathname + new URL(enlaceBackoffice).search);
      await expect(pageBo.getByRole("heading", { name: "Hola, Sofía Herrera" })).toBeVisible();
      await pageBo.getByLabel("Nueva contraseña").fill(BO_PWD);
      await pageBo.getByLabel("Confirmar contraseña").fill(BO_PWD);
      await pageBo.getByRole("button", { name: "Activar cuenta" }).click();

      await expect(
        pageBo.getByRole("heading", { name: "Activa la verificación en dos pasos" }),
      ).toBeVisible({ timeout: 20_000 });
      const secretoBo = (await pageBo.locator(".lb-auth-secret-value").first().innerText()).trim();
      await pageBo.getByLabel("Código de 6 dígitos").fill(generarCodigoTotp(secretoBo));
      await pageBo.getByRole("button", { name: "Confirmar e ingresar" }).click();

      await expect(pageBo).toHaveURL(/\/backoffice$/, { timeout: 20_000 });
      await expect(pageBo.getByText("Fondo Andino Renta Fija I").first()).toBeVisible();
      await expect(pageBo.getByRole("link", { name: "Usuarios" })).toHaveCount(0);
      await ctxBo.close();

      // 5. Verificar auditoría completa.
      const eventos = await prisma.auditLog.findMany({
        select: { action: true },
      });
      const acciones = new Set(eventos.map((e) => e.action));
      expect(acciones.has("ADMIN_INICIAL_CREADO")).toBe(true);
      expect(acciones.has("USUARIO_CLAVE_TEMPORAL_CAMBIADA")).toBe(true);
      expect(acciones.has("AUTH_2FA_ENABLED")).toBe(true);
      expect(acciones.has("USUARIO_INVITADO")).toBe(true);
      expect(acciones.has("USUARIO_ACTIVADO")).toBe(true);
      expect(acciones.has("PARTICIPE_VINCULADO")).toBe(true);

      await limpiarUsuariosPiloto(prisma);
    } finally {
      await prisma.$disconnect();
    }
  });
});
