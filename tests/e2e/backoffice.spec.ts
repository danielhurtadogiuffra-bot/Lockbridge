import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { PrismaClient, type RolUsuario } from "@prisma/client";
import { generateRandomString, hashPassword, symmetricEncrypt } from "better-auth/crypto";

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

function generarCodigosRespaldo(): string[] {
  return Array.from({ length: 8 }, () => {
    const crudo = generateRandomString(10, "a-z", "0-9", "A-Z");
    return `${crudo.slice(0, 5)}-${crudo.slice(5)}`;
  });
}

cargarVariablesEnv();

const DEV_PASSWORD = process.env.AUTH_DEV_PASSWORD ?? "";
const DEV_TOTP_SEED_RAW = process.env.AUTH_DEV_TOTP_SEED ?? "";
const AUTH_SECRET = process.env.BETTER_AUTH_SECRET ?? "";

const FONDOS_TODOS = [
  "Fondo Andino Renta Fija I",
  "Fondo Pacífico Inmobiliario II",
  "Fondo Cordillera Empresarial I",
  "Fondo Altiplano Infraestructura I",
  "Fondo Costa Norte Comercial II",
] as const;

interface UsuarioPruebaSpec {
  id: string;
  email: string;
  name: string;
  rol: RolUsuario;
  fondos: readonly string[];
}

const USUARIOS_PRUEBA: readonly UsuarioPruebaSpec[] = [
  {
    id: "e2e-bo-admin",
    email: "admin@ejemplo.pe",
    name: "Lucía Mendoza",
    rol: "ADMIN",
    fondos: ["fnd-and-01", "fnd-pac-02"],
  },
  {
    id: "e2e-bo-backoffice",
    email: "backoffice@ejemplo.pe",
    name: "Carlos Paredes",
    rol: "BACKOFFICE",
    fondos: ["fnd-and-01"],
  },
];

async function asegurarUsuariosBackoffice(): Promise<void> {
  if (!DEV_PASSWORD || !DEV_TOTP_SEED_RAW) {
    throw new Error(
      "Se requieren AUTH_DEV_PASSWORD y AUTH_DEV_TOTP_SEED en el entorno o en .env para ejecutar tests/e2e/backoffice.spec.ts.",
    );
  }
  if (!AUTH_SECRET || AUTH_SECRET.length < 32) {
    throw new Error(
      "Se requiere BETTER_AUTH_SECRET (mínimo 32 caracteres) en el entorno o en .env para ejecutar tests/e2e/backoffice.spec.ts.",
    );
  }

  const devTotpSeed = DEV_TOTP_SEED_RAW.trim().toUpperCase().replace(/\s+/g, "");
  const prisma = new PrismaClient();

  try {
    const passwordHash = await hashPassword(DEV_PASSWORD);
    const secretoCifrado = await symmetricEncrypt({
      key: AUTH_SECRET,
      data: `base32:${devTotpSeed}`,
    });

    for (const spec of USUARIOS_PRUEBA) {
      const usuario = await prisma.user.upsert({
        where: { email: spec.email },
        update: {
          name: spec.name,
          rol: spec.rol,
          emailVerified: true,
          twoFactorEnabled: true,
        },
        create: {
          id: spec.id,
          email: spec.email,
          name: spec.name,
          rol: spec.rol,
          emailVerified: true,
          twoFactorEnabled: true,
        },
      });

      const cuentaExistente = await prisma.account.findFirst({
        where: { userId: usuario.id, providerId: "credential" },
      });

      if (cuentaExistente) {
        await prisma.account.update({
          where: { id: cuentaExistente.id },
          data: {
            accountId: usuario.id,
            password: passwordHash,
          },
        });
      } else {
        await prisma.account.create({
          data: {
            id: `${usuario.id}-credential`,
            accountId: usuario.id,
            providerId: "credential",
            userId: usuario.id,
            password: passwordHash,
          },
        });
      }

      const twoFactorExistente = await prisma.twoFactor.findFirst({
        where: { userId: usuario.id },
      });

      if (twoFactorExistente) {
        await prisma.twoFactor.update({
          where: { id: twoFactorExistente.id },
          data: {
            secret: secretoCifrado,
            verified: true,
            failedVerificationCount: 0,
            lockedUntil: null,
          },
        });
      } else {
        const codigosRespaldoCifrados = await symmetricEncrypt({
          key: AUTH_SECRET,
          data: JSON.stringify(generarCodigosRespaldo()),
        });
        await prisma.twoFactor.create({
          data: {
            id: `${usuario.id}-totp`,
            userId: usuario.id,
            secret: secretoCifrado,
            backupCodes: codigosRespaldoCifrados,
            verified: true,
            failedVerificationCount: 0,
            lockedUntil: null,
          },
        });
      }

      await prisma.asignacionFondo.deleteMany({
        where: {
          usuarioId: usuario.id,
          fondoId: { notIn: [...spec.fondos] },
        },
      });

      for (const fondoId of spec.fondos) {
        await prisma.asignacionFondo.upsert({
          where: {
            usuarioId_fondoId_rol: {
              usuarioId: usuario.id,
              fondoId,
              rol: spec.rol,
            },
          },
          update: {},
          create: {
            usuarioId: usuario.id,
            fondoId,
            rol: spec.rol,
          },
        });
      }
    }
  } finally {
    await prisma.$disconnect();
  }
}

async function iniciarSesionCon2fa(page: Page, email: string): Promise<void> {
  const devTotpSeed = DEV_TOTP_SEED_RAW.trim().toUpperCase().replace(/\s+/g, "");

  await page.goto("/ingresar");
  await page.waitForLoadState("load");
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByLabel("Contraseña").fill(DEV_PASSWORD);
  await page.getByRole("button", { name: "Ingresar" }).click();

  await expect(page).toHaveURL(/\/segundo-factor$/, { timeout: 15000 });
  await page.waitForLoadState("load");

  const codigoValido = generarCodigoTotp(devTotpSeed);
  const campoCodigo = page.getByLabel("Código de verificación");
  await campoCodigo.fill(codigoValido);
  await expect(campoCodigo).toHaveValue(codigoValido);
  await page.getByRole("button", { name: "Verificar y continuar" }).click();

  await expect(page).toHaveURL(/\/backoffice$/, { timeout: 15000 });
  await expect(page.getByRole("heading", { name: "Todos los fondos" })).toBeVisible();
}

async function verificarSinOverflowHorizontal(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth);
}

async function abrirMenuSiEsMovil(page: Page): Promise<void> {
  const toggle = page.getByRole("button", { name: "Menú", exact: true });
  if (await toggle.isVisible()) {
    await toggle.click();
    await expect(page.getByRole("button", { name: "Cerrar menú", exact: true })).toBeVisible();
  }
}

async function recorrerPestanasFondoAndino(page: Page): Promise<void> {
  await expect(page.getByRole("heading", { name: "Fondo Andino Renta Fija I" })).toBeVisible();
  await verificarSinOverflowHorizontal(page);

  await expect(page.getByRole("tab", { name: "Resumen" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("heading", { name: "Cuentas bancarias del fondo" })).toBeVisible();
  await expect(page.getByText("BCP ···4102")).toBeVisible();
  await expect(page.getByText("Capital de trabajo Textil Valle Sur")).toBeVisible();
  await verificarSinOverflowHorizontal(page);

  await page.getByRole("tab", { name: "Partícipes" }).click();
  await expect(page.getByRole("tab", { name: "Partícipes" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.getByText("Suscripciones y partícipes")).toBeVisible();
  await expect(page.getByText("Diego Morales Salas")).toBeVisible();
  await verificarSinOverflowHorizontal(page);

  await page.getByRole("tab", { name: "Valor cuota" }).click();
  await expect(page.getByRole("tab", { name: "Valor cuota" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.getByText("Serie histórica de valor cuota")).toBeVisible();
  await expect(page.getByRole("cell", { name: "113.2800" })).toBeVisible();
  await verificarSinOverflowHorizontal(page);

  await page.getByRole("tab", { name: "Abonos" }).click();
  await expect(page.getByRole("tab", { name: "Abonos" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("Abonos programados y pagados")).toBeVisible();
  await expect(page.getByRole("cell", { name: "Interés" }).first()).toBeVisible();
  await expect(page.getByText("Pagado", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Programado", { exact: true }).first()).toBeVisible();
  await verificarSinOverflowHorizontal(page);

  await page.getByRole("tab", { name: "Movimientos" }).click();
  await expect(page.getByRole("tab", { name: "Movimientos" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.getByRole("heading", { name: "Movimientos bancarios" })).toBeVisible();
  await expect(page.getByText("Conciliado", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Pendiente", { exact: true }).first()).toBeVisible();
  await verificarSinOverflowHorizontal(page);
}

test.describe("Backoffice: fondos, partícipes y movimientos", () => {
  test.beforeAll(async () => {
    await asegurarUsuariosBackoffice();
  });

  test("ADMIN ve los 5 fondos, enlace de auditoría y recorre las 5 pestañas sin desbordamiento", async ({
    page,
  }) => {
    await iniciarSesionCon2fa(page, "admin@ejemplo.pe");

    const tabla = page.getByRole("table");
    for (const nombreFondo of FONDOS_TODOS) {
      await expect(tabla.getByRole("link", { name: nombreFondo, exact: true })).toBeVisible();
    }
    await verificarSinOverflowHorizontal(page);

    await abrirMenuSiEsMovil(page);
    await expect(
      page.getByRole("navigation", { name: "Menú principal de Backoffice" }).getByRole("link", {
        name: "Auditoría",
      }),
    ).toBeVisible();

    const botonCerrarMenu = page.getByRole("button", { name: "Cerrar menú", exact: true });
    if (await botonCerrarMenu.isVisible()) {
      await botonCerrarMenu.click();
    }

    await tabla.getByRole("link", { name: "Fondo Andino Renta Fija I", exact: true }).click();
    await expect(page).toHaveURL(/\/backoffice\/fondos\/fnd-and-01$/, { timeout: 15000 });

    await recorrerPestanasFondoAndino(page);

    await page.goto("/salir");
    await expect(page).toHaveURL(/\/ingresar$/, { timeout: 15000 });
  });

  test("BACKOFFICE ve solo su fondo asignado, no accede a otros fondos ni ve auditoría", async ({
    page,
  }) => {
    await iniciarSesionCon2fa(page, "backoffice@ejemplo.pe");

    const tabla = page.getByRole("table");
    await expect(
      tabla.getByRole("link", { name: "Fondo Andino Renta Fija I", exact: true }),
    ).toBeVisible();

    for (const fondoNoAsignado of FONDOS_TODOS.slice(1)) {
      await expect(tabla.getByRole("link", { name: fondoNoAsignado, exact: true })).toHaveCount(0);
    }
    await verificarSinOverflowHorizontal(page);

    await abrirMenuSiEsMovil(page);
    await expect(
      page.getByRole("navigation", { name: "Menú principal de Backoffice" }).getByRole("link", {
        name: "Auditoría",
      }),
    ).toHaveCount(0);

    await page.goto("/backoffice/fondos/fnd-pac-02");
    await expect(page).toHaveURL(/\/acceso-denegado$/, { timeout: 15000 });
    await expect(
      page.getByRole("heading", { name: "No tienes permiso para este portal" }),
    ).toBeVisible();

    await page.goto("/backoffice/fondos/fnd-and-01");
    await expect(page).toHaveURL(/\/backoffice\/fondos\/fnd-and-01$/, { timeout: 15000 });

    await recorrerPestanasFondoAndino(page);

    await page.goto("/salir");
    await expect(page).toHaveURL(/\/ingresar$/, { timeout: 15000 });
  });
});
