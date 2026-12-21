import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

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

test.describe("Portada Lockbridge", () => {
  test("muestra marca, tipografías, tarjetas y foco visible", async ({ page }) => {
    await page.goto("/");

    await expect(page).toHaveTitle(/Lockbridge/);

    const logo = page.getByRole("img", { name: "Lockbridge Capital" });
    await expect(logo).toBeVisible();
    await expect
      .poll(() => logo.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);

    const heading = page.getByRole("heading", {
      level: 1,
      name: "Un solo sistema para invertir, originar y supervisar",
    });
    await expect(heading).toBeVisible();

    const headingFont = await heading.evaluate((el) => getComputedStyle(el).fontFamily);
    expect(headingFont).toContain("Michroma");

    const bodyFont = await page.locator("body").evaluate((el) => getComputedStyle(el).fontFamily);
    expect(bodyFont).toContain("Poppins");

    await expect(page.getByRole("link", { name: /Portal del inversionista/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /Originación y comité/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /Backoffice/ })).toBeVisible();

    const firstCard = page.locator("a.lb-card").first();
    for (let i = 0; i < 5; i += 1) {
      if (await firstCard.evaluate((el) => document.activeElement === el)) {
        break;
      }
      await page.keyboard.press("Tab");
    }
    await expect(firstCard).toBeFocused();

    const outline = await firstCard.evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        outlineStyle: style.outlineStyle,
        outlineWidth: style.outlineWidth,
      };
    });
    expect(outline.outlineStyle).toBe("solid");
    expect(outline.outlineWidth).toBe("2px");
  });

  test("redirige a /ingresar sin sesión y accede a cada portal con el rol correspondiente", async ({
    page,
  }) => {
    if (!DEV_PASSWORD || !DEV_TOTP_SEED) {
      throw new Error(
        "Se requieren AUTH_DEV_PASSWORD y AUTH_DEV_TOTP_SEED en el entorno o en .env para ejecutar tests/e2e/home.spec.ts.",
      );
    }

    const portals = [
      {
        linkName: /Portal del inversionista/,
        path: "/inversionista",
        heading: "Portal del inversionista",
        email: "inversionista@ejemplo.pe",
        usa2fa: false,
      },
      {
        linkName: /Originación y comité/,
        path: "/equipo",
        heading: "Originación, comité y supervisión",
        email: "inversiones@ejemplo.pe",
        usa2fa: true,
      },
      {
        linkName: /Backoffice/,
        path: "/backoffice",
        heading: "Backoffice",
        email: "backoffice@ejemplo.pe",
        usa2fa: true,
      },
    ];

    for (const portal of portals) {
      await page.goto("/");
      await page.getByRole("link", { name: portal.linkName }).click();
      await expect(page).toHaveURL(
        new RegExp(`/ingresar\\?destino=${encodeURIComponent(portal.path)}`),
        { timeout: 15000 },
      );
      await page.waitForLoadState("load");
      await expect(page.getByRole("heading", { level: 1, name: "Iniciar sesión" })).toBeVisible();

      const campoEmail = page.getByLabel("Correo electrónico");
      const campoPassword = page.getByLabel("Contraseña");
      await campoEmail.fill(portal.email);
      await campoPassword.fill(DEV_PASSWORD);
      await expect(campoEmail).toHaveValue(portal.email);
      await expect(campoPassword).toHaveValue(DEV_PASSWORD);
      await page.getByRole("button", { name: "Ingresar" }).click();

      if (portal.usa2fa) {
        await expect(page).toHaveURL(
          new RegExp(`/segundo-factor\\?destino=${encodeURIComponent(portal.path)}`),
          { timeout: 15000 },
        );
        await page.waitForLoadState("load");
        const codigoValido = generarCodigoTotp(DEV_TOTP_SEED);
        const campoCodigo = page.getByLabel("Código de verificación");
        await campoCodigo.fill(codigoValido);
        await expect(campoCodigo).toHaveValue(codigoValido);
        await page.getByRole("button", { name: "Verificar y continuar" }).click();
      }

      await expect(page).toHaveURL(new RegExp(`${portal.path}$`), { timeout: 15000 });
      await expect(page.getByRole("heading", { level: 1, name: portal.heading })).toBeVisible();

      await page.getByRole("link", { name: "← Volver al inicio" }).click();
      await expect(page).toHaveURL(/\/$/);
      await expect(
        page.getByRole("heading", {
          level: 1,
          name: "Un solo sistema para invertir, originar y supervisar",
        }),
      ).toBeVisible();

      await page.goto("/salir");
      await expect(page).toHaveURL(/\/ingresar$/, { timeout: 15000 });
    }
  });
});
