import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { Prisma, PrismaClient } from "@prisma/client";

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
const CAPTURAS_DIR = process.env.LOCKBRIDGE_CAPTURES_DIR;

async function ingresarCon2FA(page: Page, email: string) {
  await page.goto("/ingresar");
  await page.waitForLoadState("load");
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByLabel("Contraseña").fill(DEV_PASSWORD);
  await page.getByRole("button", { name: "Ingresar" }).click();

  await expect(page).toHaveURL(/\/segundo-factor$/, { timeout: 15000 });
  await page.waitForLoadState("load");
  const codigo = generarCodigoTotp(DEV_TOTP_SEED);
  await page.getByLabel("Código de verificación").fill(codigo);
  await page.getByRole("button", { name: "Verificar y continuar" }).click();
  await expect(page).toHaveURL(/\/equipo|\/backoffice/, { timeout: 15000 });
}

async function verificarSinDesborde(page: Page, nombre: string) {
  const info = await page.evaluate(() => {
    const scrollWidth = document.documentElement.scrollWidth;
    const innerWidth = window.innerWidth;
    const offenders: string[] = [];
    if (scrollWidth > innerWidth + 1) {
      for (const el of document.querySelectorAll("*")) {
        const rect = el.getBoundingClientRect();
        if (rect.right > innerWidth + 2) {
          offenders.push(
            `${el.tagName}.${String(el.className).slice(0, 40)} right=${Math.round(rect.right)}`,
          );
          if (offenders.length >= 8) break;
        }
      }
    }
    return { scrollWidth, innerWidth, offenders };
  });
  expect(
    info.scrollWidth <= info.innerWidth + 1,
    `Desborde horizontal detectado en ${nombre}: scrollWidth=${info.scrollWidth} innerWidth=${info.innerWidth} offenders=${info.offenders.join(", ")}`,
  ).toBe(true);
}

test.describe.serial("Formalización por tipo de operación y desembolso (Issue #25)", () => {
  test("jerarquía fondo a operación, checklist por tipo, notaría, bloqueo y desembolso a supervisión", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "desktop",
      "Este flujo valida explícitamente escritorio (1280x800) y móvil (390x844).",
    );
    test.setTimeout(120_000);

    const prisma = new PrismaClient();
    const inicioPrueba = new Date();
    const sufijo = Date.now().toString(36);
    const opPrestamoId = `e2e-fm-pre-${sufijo}`;
    const opBonoId = `e2e-fm-bon-${sufijo}`;

    try {
      await prisma.operacion.create({
        data: {
          id: opPrestamoId,
          fondoId: "fnd-and-01",
          nombre: "Mutuo Formalización E2E",
          tipo: "PRESTAMO",
          monto: new Prisma.Decimal("1100000.00"),
          moneda: "PEN",
          estado: "EN_COMITE",
          etapa: "FORMALIZACION",
          proximaAccion: "Completar checklist de formalización",
        },
      });
      await prisma.operacion.create({
        data: {
          id: opBonoId,
          fondoId: "fnd-and-01",
          nombre: "Bono Formalización E2E",
          tipo: "TITULIZACION_FIJA",
          monto: new Prisma.Decimal("2400000.00"),
          moneda: "PEN",
          estado: "EN_COMITE",
          etapa: "FORMALIZACION",
          proximaAccion: "Revisar prospecto del bono",
        },
      });

      // 1. Iniciar sesión como INVERSIONES y entrar por enlace lateral Formalización
      await ingresarCon2FA(page, "inversiones@ejemplo.pe");
      await page.getByRole("link", { name: "Formalización", exact: true }).click();
      await expect(page).toHaveURL(/\/equipo\/formalizacion/, { timeout: 15000 });
      await expect(page.getByRole("heading", { name: "Formalización y desembolso" })).toBeVisible();

      // Verificar jerarquía fondo -> operación y seleccionar la operación de préstamo
      await page
        .getByRole("link", { name: /Fondo Andino Renta Fija I/ })
        .first()
        .click();
      await expect(page.getByRole("link", { name: /Mutuo Formalización E2E/ })).toBeVisible();
      await page.getByRole("link", { name: /Mutuo Formalización E2E/ }).click();
      await expect(
        page.getByRole("heading", { name: "Checklist de formalización · 0 de 7 completos" }),
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "Desembolso habilitado cuando todo esté firmado" }),
      ).toBeVisible();

      await page.setViewportSize({ width: 1280, height: 800 });
      await verificarSinDesborde(page, "formalizacion-panel-escritorio");
      if (CAPTURAS_DIR) {
        fs.mkdirSync(CAPTURAS_DIR, { recursive: true });
        await page.screenshot({
          path: path.join(CAPTURAS_DIR, "issue-25-formalizacion-escritorio.png"),
          fullPage: true,
        });
      }
      await page.setViewportSize({ width: 390, height: 844 });
      await verificarSinDesborde(page, "formalizacion-panel-movil");
      if (CAPTURAS_DIR) {
        await page.screenshot({
          path: path.join(CAPTURAS_DIR, "issue-25-formalizacion-movil.png"),
          fullPage: true,
        });
      }
      await page.setViewportSize({ width: 1280, height: 800 });

      // Verificar que la titulización fija tiene 10 ítems (distinto a préstamo con 7)
      await page.getByRole("link", { name: /Bono Formalización E2E/ }).click();
      await expect(
        page.getByRole("heading", { name: "Checklist de formalización · 0 de 10 completos" }),
      ).toBeVisible();

      // 2. Ir a la pestaña Formalización de la ficha de operación de préstamo
      await page.goto(`/equipo/operaciones/${opPrestamoId}?tab=formalizacion`);
      await expect(
        page.getByRole("heading", { name: "Checklist de formalización · 0 de 7 completos" }),
      ).toBeVisible();

      // Subir PDF de respaldo al Contrato de mutuo
      const inputMutuo = page.getByLabel("Adjuntar documento para Contrato de mutuo");
      await inputMutuo.setInputFiles({
        name: "contrato-mutuo-e2e.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from("%PDF-1.4\ncontrato mutuo e2e\n%%EOF"),
      });
      await expect(
        page.getByRole("link", { name: /contrato-mutuo-e2e\.pdf \(v1\)/ }),
      ).toBeVisible();

      // Programar cita en notaría
      await page.locator("#fm-notaria-nombre").fill("Notaría Paino");
      await page.locator("#fm-notaria-fecha").fill("2027-01-08T10:00");
      await page
        .locator("#fm-notaria-firmantes")
        .fill("Representantes legales de Lockbridge y del originador");
      await page.locator("#fm-notaria-notas").fill("El testimonio se adjunta al expediente.");
      await page.getByRole("button", { name: "Guardar cita en notaría" }).click();
      await expect(page.getByRole("heading", { name: /Notaría ·.*10:00/ })).toBeVisible();
      await expect(page.getByText("Notaría Paino")).toBeVisible();

      // Capturas de la pestaña en la ficha
      await page.setViewportSize({ width: 1280, height: 800 });
      await verificarSinDesborde(page, "tab-formalizacion-escritorio");
      if (CAPTURAS_DIR) {
        await page.screenshot({
          path: path.join(CAPTURAS_DIR, "issue-25-tab-formalizacion-escritorio.png"),
          fullPage: true,
        });
      }
      await page.setViewportSize({ width: 390, height: 844 });
      await verificarSinDesborde(page, "tab-formalizacion-movil");
      if (CAPTURAS_DIR) {
        await page.screenshot({
          path: path.join(CAPTURAS_DIR, "issue-25-tab-formalizacion-movil.png"),
          fullPage: true,
        });
      }
      await page.setViewportSize({ width: 1280, height: 800 });

      // 3. Completar todos los ítems: obligatorios en Firmado y opcional en No aplica
      const filas = page.locator("[data-checklist-item]");
      const totalFilas = await filas.count();
      expect(totalFilas).toBe(7);

      for (let i = 0; i < totalFilas; i += 1) {
        const fila = filas.nth(i);
        const textoFila = (await fila.textContent()) ?? "";
        const esOpcional = textoFila.includes("(opcional)");

        await fila.getByRole("button", { name: "Editar" }).click();
        const selectEstado = page.locator("#fm-item-estado");
        const opciones = await selectEstado.locator("option").allTextContents();
        if (esOpcional) {
          expect(opciones).toContain("No aplica");
          await selectEstado.selectOption("NO_APLICA");
        } else {
          expect(opciones).not.toContain("No aplica");
          await selectEstado.selectOption("FIRMADO");
        }
        await page.getByRole("button", { name: "Guardar ítem" }).click();
        await expect(page.getByText("Ítem de formalización actualizado.")).toBeVisible();

        if (i < totalFilas - 1) {
          await expect(
            page.getByRole("heading", { name: "Desembolso habilitado cuando todo esté firmado" }),
          ).toBeVisible();
        }
      }

      // 4. Ya completo 7 de 7: se habilita Registrar desembolso
      await expect(
        page.getByRole("heading", { name: "Checklist de formalización · 7 de 7 completos" }),
      ).toBeVisible();
      await expect(page.getByRole("heading", { name: "Registrar desembolso" })).toBeVisible();

      await page.getByLabel("Fecha de desembolso").fill("2027-01-10");
      await page.getByLabel("Monto (PEN)").fill("1100000.00");
      await page.getByLabel("Referencia bancaria (opcional)").fill("BCP-E2E-2501");
      await page.getByRole("button", { name: "Registrar desembolso" }).click();

      await expect(
        page.getByText("Desembolso registrado. La operación pasó a En supervisión."),
      ).toBeVisible();
      await expect(page.getByText("En supervisión").first()).toBeVisible();
      await expect(page.getByText("BCP-E2E-2501")).toBeVisible();

      // Persistir tras recarga
      await page.reload();
      await expect(page.getByText("BCP-E2E-2501")).toBeVisible();
      await expect(page.getByText("En supervisión").first()).toBeVisible();

      // Capturas finales desembolsado
      await page.setViewportSize({ width: 1280, height: 800 });
      await verificarSinDesborde(page, "desembolsado-escritorio");
      if (CAPTURAS_DIR) {
        await page.screenshot({
          path: path.join(CAPTURAS_DIR, "issue-25-desembolsado-escritorio.png"),
          fullPage: true,
        });
      }
      await page.setViewportSize({ width: 390, height: 844 });
      await verificarSinDesborde(page, "desembolsado-movil");
      if (CAPTURAS_DIR) {
        await page.screenshot({
          path: path.join(CAPTURAS_DIR, "issue-25-desembolsado-movil.png"),
          fullPage: true,
        });
      }

      // 5. Verificar estado en BD y auditoría
      const opFinal = await prisma.operacion.findUniqueOrThrow({
        where: { id: opPrestamoId },
        include: { desembolso: true },
      });
      expect(opFinal.etapa).toBe("DESEMBOLSADO");
      expect(opFinal.estado).toBe("VIGENTE");
      expect(opFinal.proximaAccion).toBe("En supervisión");
      expect(opFinal.desembolso?.monto.toFixed(2)).toBe("1100000.00");
      expect(opFinal.desembolso?.moneda).toBe("PEN");

      const logs = await prisma.auditLog.findMany({
        where: { entityId: opPrestamoId, createdAt: { gte: inicioPrueba } },
      });
      const acciones = logs.map((l) => l.action);
      expect(acciones).toContain("FORMALIZACION_ITEM_ACTUALIZADO");
      expect(acciones).toContain("FORMALIZACION_ITEM_DOCUMENTO_SUBIDO");
      expect(acciones).toContain("FORMALIZACION_CITA_NOTARIA_GUARDADA");
      expect(acciones).toContain("DESEMBOLSO_REGISTRADO");
    } finally {
      const items = await prisma.itemFormalizacion.findMany({
        where: { operacionId: { in: [opPrestamoId, opBonoId] } },
        select: { documentoId: true },
      });
      const docIds = items.map((i) => i.documentoId).filter((id): id is string => Boolean(id));

      await prisma.desembolso.deleteMany({
        where: { operacionId: { in: [opPrestamoId, opBonoId] } },
      });
      await prisma.itemFormalizacion.deleteMany({
        where: { operacionId: { in: [opPrestamoId, opBonoId] } },
      });
      await prisma.expedienteFormalizacion.deleteMany({
        where: { operacionId: { in: [opPrestamoId, opBonoId] } },
      });
      if (docIds.length > 0) {
        await prisma.documento.deleteMany({ where: { id: { in: docIds } } });
      }
      await prisma.operacion.deleteMany({
        where: { id: { in: [opPrestamoId, opBonoId] } },
      });
      await prisma.auditLog.deleteMany({
        where: { entityId: { in: [opPrestamoId, opBonoId] }, createdAt: { gte: inicioPrueba } },
      });
      await prisma.$disconnect();
    }
  });
});
