import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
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

cargarVariablesEnv();

const DEV_PASSWORD = process.env.AUTH_DEV_PASSWORD ?? "";
const LUCIA_ID = "e2e-user-lucia-paredes";
const LUCIA_EMAIL = "lucia.paredes@ejemplo.pe";

async function asegurarUsuarioLucia(): Promise<void> {
  const prisma = new PrismaClient();
  try {
    const passwordHash = await hashPassword(DEV_PASSWORD);

    let usuario = await prisma.user.findUnique({
      where: { email: LUCIA_EMAIL },
      select: { id: true },
    });

    if (!usuario) {
      try {
        usuario = await prisma.user.create({
          data: {
            id: LUCIA_ID,
            email: LUCIA_EMAIL,
            name: "Lucía Paredes Quispe",
            rol: "INVERSIONISTA",
            emailVerified: true,
            twoFactorEnabled: false,
          },
          select: { id: true },
        });
      } catch {
        // Puede ocurrir si otro worker en paralelo (desktop/mobile) creó el mismo correo simultáneamente.
        usuario = await prisma.user.findUnique({
          where: { email: LUCIA_EMAIL },
          select: { id: true },
        });
      }
    }

    if (!usuario) {
      throw new Error(`No se pudo asegurar el usuario ficticio ${LUCIA_EMAIL}.`);
    }

    await prisma.participe.update({
      where: { id: "prt-02" },
      data: { usuarioId: usuario.id },
    });

    const cuentaExistente = await prisma.account.findFirst({
      where: {
        userId: usuario.id,
        providerId: "credential",
      },
      select: { id: true },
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
      try {
        await prisma.account.create({
          data: {
            id: `${usuario.id}-credential`,
            accountId: usuario.id,
            providerId: "credential",
            userId: usuario.id,
            password: passwordHash,
          },
        });
      } catch {
        // Cuenta creada simultáneamente por otro worker paralelo.
      }
    }
  } finally {
    await prisma.$disconnect();
  }
}

async function iniciarSesion(page: import("@playwright/test").Page, email: string): Promise<void> {
  await page.goto("/ingresar");
  await page.waitForLoadState("load");
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByLabel("Contraseña").fill(DEV_PASSWORD);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page).toHaveURL(/\/inversionista$/, { timeout: 30000 });
}

test.describe("Mi cartera del inversionista", () => {
  test.beforeAll(async () => {
    if (!DEV_PASSWORD) {
      throw new Error(
        "Se requiere AUTH_DEV_PASSWORD en el entorno o en .env para ejecutar tests/e2e/mi-cartera.spec.ts.",
      );
    }
    await asegurarUsuarioLucia();
  });

  test("inversionista multimoneda (prt-01) ve KPIs, tipo de cambio, gráficos accesibles, filtros y sin overflow", async ({
    page,
  }) => {
    await iniciarSesion(page, "inversionista@ejemplo.pe");

    await expect(page.getByRole("heading", { name: "Mi cartera", level: 1 })).toBeVisible();
    await expect(page.getByText("Hola, Diego Morales Salas")).toBeVisible();
    await expect(page.getByText("Lucía Paredes Quispe")).toHaveCount(0);

    // Nota obligatoria de tipo de cambio al combinar PEN y USD.
    await expect(page.getByText("Tipo de cambio referencial usado: 1 USD = S/ 3.38")).toBeVisible();

    // KPIs principales con valores exactos consolidados en USD.
    const kpis = page.getByLabel("Indicadores principales de tu cartera");
    await expect(kpis.getByText("Valor de la cartera", { exact: true })).toBeVisible();
    await expect(kpis.getByText("US$ 169,010.06")).toBeVisible();
    await expect(kpis.getByText("Aportado", { exact: true })).toBeVisible();
    await expect(kpis.getByText("US$ 152,692.31")).toBeVisible();
    await expect(kpis.getByText("Utilidad generada", { exact: true })).toBeVisible();
    await expect(kpis.getByText("US$ 31,097.63")).toBeVisible();
    await expect(kpis.getByText("Próximo pago")).toBeVisible();
    await expect(kpis.getByText("31 dic")).toBeVisible();
    await expect(kpis.getByText(/S\/ 4,800\.00 · Fondo Andino Renta Fija I/)).toBeVisible();

    // Gráficos SVG accesibles con role="img" y valores reales en aria-label.
    const graficos = page.locator('svg[role="img"]');
    await expect(graficos).toHaveCount(3);
    const ariaFondo = await graficos.nth(0).getAttribute("aria-label");
    expect(ariaFondo).toContain("Fondo Pacífico Inmobiliario II");
    expect(ariaFondo).toContain("39.6 %");
    expect(ariaFondo).toContain("Fondo Andino Renta Fija I");

    const ariaRenta = await graficos.nth(1).getAttribute("aria-label");
    expect(ariaRenta).toContain("Renta fija");
    expect(ariaRenta).toContain("52.1 %");
    expect(ariaRenta).toContain("Renta variable");
    expect(ariaRenta).toContain("47.9 %");

    const ariaLinea = await graficos.nth(2).getAttribute("aria-label");
    expect(ariaLinea).toContain("US$ 169,010.06");
    expect(ariaLinea).toContain("US$ 152,692.31");

    // Filtros por pestaña de estado en la tabla Mis inversiones.
    await expect(page.getByRole("tab", { name: /Todas \(4\)/ })).toBeVisible();
    await expect(
      page.getByRole("table").getByText("Fondo Altiplano Infraestructura I"),
    ).toBeVisible();

    await page.getByRole("tab", { name: /En captación \(1\)/ }).click();
    await expect(
      page.getByRole("table").getByText("Fondo Altiplano Infraestructura I"),
    ).toBeVisible();
    await expect(page.getByRole("table").getByText("Fondo Pacífico Inmobiliario II")).toHaveCount(
      0,
    );

    await page.getByRole("tab", { name: /Liquidado \(0\)/ }).click();
    await expect(page.getByText("No tienes posiciones en estado liquidado.")).toBeVisible();

    await page.getByRole("tab", { name: /Activo \(3\)/ }).click();
    await expect(page.getByRole("table").getByText("Fondo Cordillera Empresarial I")).toBeVisible();
    await expect(
      page.getByRole("table").getByText("Fondo Altiplano Infraestructura I"),
    ).toHaveCount(0);

    // Enlaces del portal (en móvil se muestran en el menú desplegable).
    await expect(
      page.getByRole("table").locator('a[href^="/inversionista/one-sheet"]').first(),
    ).toBeVisible();
    const botonMenuMovil = page.getByRole("button", { name: "Menú" });
    if (await botonMenuMovil.isVisible()) {
      await botonMenuMovil.click();
      await expect(
        page.locator("#lb-inv-mobile-nav").getByRole("link", { name: "One Sheet" }),
      ).toBeVisible();
      await expect(
        page.locator("#lb-inv-mobile-nav").getByRole("link", { name: "Documentos" }),
      ).toBeVisible();
      await page.getByRole("button", { name: "Cerrar" }).click();
    } else {
      const sidebar = page.getByLabel("Menú lateral");
      await expect(sidebar.getByRole("link", { name: "One Sheet" })).toBeVisible();
      await expect(sidebar.getByRole("link", { name: "Documentos" })).toBeVisible();
    }

    // Accesos futuros deshabilitados con etiqueta Próximamente.
    const accesos = page.getByLabel("Más servicios del portal");
    await expect(accesos.getByText("Nuevas inversiones")).toBeVisible();
    await expect(accesos.getByText("Mis datos")).toBeVisible();
    await expect(accesos.getByText("Próximamente")).toHaveCount(2);

    // Sin desbordamiento horizontal de página en escritorio o móvil.
    const hayOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hayOverflow).toBe(false);

    await page.goto("/salir");
    await expect(page).toHaveURL(/\/ingresar$/, { timeout: 15000 });
  });

  test("aislamiento entre inversionistas: prt-02 ve solo su cartera en PEN y nunca datos de prt-01", async ({
    page,
  }) => {
    await iniciarSesion(page, LUCIA_EMAIL);

    await expect(page.getByRole("heading", { name: "Mi cartera", level: 1 })).toBeVisible();
    await expect(page.getByText("Hola, Lucía Paredes Quispe")).toBeVisible();

    // Moneda única PEN: no muestra nota de conversión cambiaria.
    await expect(page.getByText(/Tipo de cambio referencial usado:/)).toHaveCount(0);
    const kpis = page.getByLabel("Indicadores principales de tu cartera");
    await expect(kpis.getByText("S/ 28,320.00")).toBeVisible();
    await expect(kpis.getByText("S/ 25,000.00")).toBeVisible();
    await expect(page.getByRole("table").getByText("Fondo Andino Renta Fija I")).toBeVisible();

    // Verifica gráficos accesibles con datos propios (100 % Renta fija).
    const graficos = page.locator('svg[role="img"]');
    await expect(graficos).toHaveCount(3);
    const ariaFondo = await graficos.nth(0).getAttribute("aria-label");
    expect(ariaFondo).toContain("Fondo Andino Renta Fija I");
    expect(ariaFondo).toContain("100.0 %");

    const ariaRenta = await graficos.nth(1).getAttribute("aria-label");
    expect(ariaRenta).toContain("Renta fija: 100.0 %");

    // Verifica aislamiento total frente a prt-01.
    await expect(page.getByText("Diego Morales Salas")).toHaveCount(0);
    await expect(page.getByText("Fondo Pacífico Inmobiliario II")).toHaveCount(0);
    await expect(page.getByText("Fondo Cordillera Empresarial I")).toHaveCount(0);
    await expect(page.getByText("Fondo Altiplano Infraestructura I")).toHaveCount(0);
    await expect(page.getByText("US$ 169,010.06")).toHaveCount(0);

    // En móvil y escritorio no debe haber desbordamiento horizontal de página.
    const hayOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hayOverflow).toBe(false);

    await page.goto("/salir");
    await expect(page).toHaveURL(/\/ingresar$/, { timeout: 15000 });
  });
});
