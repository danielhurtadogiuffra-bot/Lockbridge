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
}

async function verificarSinDesborde(page: Page, nombre: string) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 1,
  );
  expect(overflow, `Desborde horizontal detectado en ${nombre}`).toBe(false);
}

test.describe.serial("Originación por fondo (Issue #23)", () => {
  test("INVERSIONES ejecuta flujo completo, COMITE es solo lectura sin acceso a Sin fondo asignado y ADMIN ve todos los fondos", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "desktop",
      "El flujo completo ya valida escritorio (1280x800) y móvil (390x844) explícitamente.",
    );
    test.setTimeout(90_000);
    const prisma = new PrismaClient();
    const nombreOp = "Edificio San Isidro E2E";
    const rucFicticio = "20608887776";
    let operacionId: string | null = null;
    let documentoIdSubido: string | null = null;
    const inicioPrueba = new Date();

    try {
      // 1. INVERSIONES inicia sesión y valida aislamiento de fondos
      await ingresarCon2FA(page, "inversiones@ejemplo.pe");
      await expect(page).toHaveURL(/\/equipo$/, { timeout: 15000 });
      await expect(page.getByRole("heading", { name: "Fondo Andino Renta Fija I" })).toBeVisible();

      const nav = page.getByRole("navigation", { name: "Menú principal de Originación" });
      await expect(nav.getByRole("link", { name: /Fondo Andino Renta Fija I/ })).toBeVisible();
      await expect(nav.getByRole("link", { name: /Sin fondo asignado/ })).toBeVisible();
      await expect(nav.getByRole("link", { name: /Fondo Pacífico Inmobiliario II/ })).toHaveCount(
        0,
      );
      await expect(nav.getByText("Comités")).toBeVisible();
      await expect(nav.getByText("Supervisión y tesorería")).toBeVisible();

      await page.setViewportSize({ width: 1280, height: 800 });
      await verificarSinDesborde(page, "resumen-escritorio");
      if (CAPTURAS_DIR) {
        fs.mkdirSync(CAPTURAS_DIR, { recursive: true });
        await page.screenshot({
          path: path.join(CAPTURAS_DIR, "originacion-resumen-escritorio.png"),
          fullPage: true,
        });
      }

      await page.setViewportSize({ width: 390, height: 844 });
      await verificarSinDesborde(page, "resumen-movil");
      if (CAPTURAS_DIR) {
        await page.screenshot({
          path: path.join(CAPTURAS_DIR, "originacion-resumen-movil.png"),
          fullPage: true,
        });
      }
      await page.setViewportSize({ width: 1280, height: 800 });

      // 2. Crear nueva operación inicialmente Sin fondo asignado con originador inline
      await page.getByRole("link", { name: "+ Nueva operación" }).first().click();
      await expect(page).toHaveURL(/\/equipo\/nueva-operacion/, { timeout: 15000 });

      await page.getByRole("radio", { name: /Titulización variable · cascada/ }).click();
      await page.getByLabel("Nombre de la operación").fill(nombreOp);
      await page.getByLabel("Fondo destino").selectOption("sin-fondo");
      await page.getByLabel("Monto solicitado").fill("1850000.00");
      await page.getByLabel("Moneda").selectOption("USD");

      const botonNuevoOrig = page.getByRole("button", { name: "Registrar nuevo originador" });
      if (await botonNuevoOrig.isVisible()) {
        await botonNuevoOrig.click();
      }
      await page.getByLabel("Razón social").fill("Constructora Mirador E2E S.A.C.");
      await page.getByLabel("RUC (11 dígitos)").fill(rucFicticio);
      await page.getByLabel("Nombre del contacto").fill("Elena Vargas");
      await page.getByLabel("Correo de contacto").fill("elena.mirador@ejemplo.pe");
      await page.getByRole("button", { name: "Crear operación" }).click();

      await expect(page).toHaveURL(/\/equipo\/operaciones\//, { timeout: 15000 });
      operacionId = page.url().split("/equipo/operaciones/")[1]?.split("?")[0] ?? null;
      expect(operacionId).toBeTruthy();

      await expect(page.getByRole("heading", { name: nombreOp })).toBeVisible();

      // 3. Asignar Fondo Andino Renta Fija I desde pestaña Resumen
      await page.getByRole("button", { name: "Editar resumen" }).click();
      await page.getByLabel("Fondo destino").selectOption("fnd-and-01");
      await page.getByRole("button", { name: "Guardar cambios" }).click();
      await expect(page.getByText("Resumen de la operación actualizado.")).toBeVisible();

      // 4. Pestaña Solicitud de información: subir archivo, aprobar y observar
      await page.getByRole("tab", { name: "Solicitud de información" }).click();
      const filaEstructura = page.locator(".lb-eq-item-row", { hasText: "Estructura accionaria" });
      await filaEstructura.locator('input[type="file"]').setInputFiles({
        name: "estructura-e2e.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from("%PDF-1.4 Documento ficticio E2E", "utf8"),
      });
      await expect(filaEstructura.getByRole("link", { name: /estructura-e2e\.pdf/ })).toBeVisible({
        timeout: 15000,
      });

      const docRow = await prisma.itemSolicitud.findFirst({
        where: { operacionId: operacionId!, item: "Estructura accionaria" },
        select: { documentoId: true },
      });
      documentoIdSubido = docRow?.documentoId ?? null;
      expect(documentoIdSubido).toBeTruthy();

      await filaEstructura.getByRole("button", { name: "Aprobar" }).click();
      await expect(filaEstructura.getByText("Aprobado")).toBeVisible();

      const filaEEFF = page.locator(".lb-eq-item-row", {
        hasText: "Estados financieros auditados o recientes",
      });
      await filaEEFF.getByRole("button", { name: "Observar" }).click();
      await filaEEFF
        .getByLabel("Motivo de la observación")
        .fill("Incluir notas al estado financiero.");
      await filaEEFF.getByRole("button", { name: "Guardar observación" }).click();
      await expect(filaEEFF.getByText("Observado")).toBeVisible();

      await verificarSinDesborde(page, "ficha-escritorio");
      if (CAPTURAS_DIR) {
        await page.screenshot({
          path: path.join(CAPTURAS_DIR, "originacion-ficha-escritorio.png"),
          fullPage: true,
        });
      }
      await page.setViewportSize({ width: 390, height: 844 });
      await page.evaluate(() => window.scrollTo(0, 0));
      await verificarSinDesborde(page, "ficha-movil");
      if (CAPTURAS_DIR) {
        await page.screenshot({
          path: path.join(CAPTURAS_DIR, "originacion-ficha-movil.png"),
          fullPage: true,
        });
      }
      await page.setViewportSize({ width: 1280, height: 800 });

      // 5. Pestaña Evaluación: guardar métricas, subir archivo y enviar a comité
      await page.getByRole("tab", { name: "Evaluación" }).click();
      await page.getByLabel("TIR proyecto (%)").fill("14.80");
      await page.getByLabel("LTV (%)").fill("61.50");
      await page.getByLabel("Rating interno").fill("A-");
      await page.getByRole("button", { name: "Guardar métricas" }).click();
      await expect(page.getByText("Métricas de evaluación guardadas.")).toBeVisible();

      await page.getByLabel("Archivo interno").setInputFiles({
        name: "evaluacion-e2e.txt",
        mimeType: "text/plain",
        buffer: Buffer.from("Resumen interno ficticio E2E", "utf8"),
      });
      await page.getByRole("button", { name: "Adjuntar archivo" }).click();
      await expect(page.getByText("evaluacion-e2e.txt", { exact: true })).toBeVisible({
        timeout: 15000,
      });

      await page.getByRole("button", { name: "Enviar a comité" }).click();
      await expect(page.getByText("Operación enviada a comité.")).toBeVisible();

      // 6. Verificar Bandeja de revisión en escritorio y móvil
      await page.getByRole("link", { name: /Bandeja de revisión/ }).click();
      await expect(page).toHaveURL(/\/equipo\/bandeja/, { timeout: 15000 });
      await expect(page.getByRole("heading", { name: "Bandeja de revisión" })).toBeVisible();
      await expect(
        page.getByText(/Estados financieros auditados o recientes/).first(),
      ).toBeVisible();
      await verificarSinDesborde(page, "bandeja-escritorio");
      if (CAPTURAS_DIR) {
        await page.screenshot({
          path: path.join(CAPTURAS_DIR, "originacion-bandeja-escritorio.png"),
          fullPage: true,
        });
      }
      await page.setViewportSize({ width: 390, height: 844 });
      await verificarSinDesborde(page, "bandeja-movil");
      if (CAPTURAS_DIR) {
        await page.screenshot({
          path: path.join(CAPTURAS_DIR, "originacion-bandeja-movil.png"),
          fullPage: true,
        });
      }
      await page.setViewportSize({ width: 1280, height: 800 });

      await page.goto("/salir");
      await expect(page).toHaveURL(/\/ingresar$/, { timeout: 15000 });

      // 7. COMITE: solo lectura, bloqueado de Sin fondo asignado, descarga permitida y auditada
      await ingresarCon2FA(page, "comite@ejemplo.pe");
      await expect(page).toHaveURL(/\/equipo$/, { timeout: 15000 });
      const navComite = page.getByRole("navigation", { name: "Menú principal de Originación" });
      await expect(navComite.getByRole("link", { name: /Sin fondo asignado/ })).toHaveCount(0);
      await expect(page.getByRole("link", { name: "+ Nueva operación" })).toHaveCount(0);

      await page.goto("/equipo?fondo=sin-fondo");
      await expect(page).toHaveURL(/\/acceso-denegado$/);

      const postProhibido = await page.request.post("/equipo/api/operaciones", {
        data: { nombre: "No autorizado", tipo: "PRESTAMO", monto: "100", moneda: "USD" },
      });
      expect(postProhibido.status()).toBe(403);

      const descargaOk = await page.request.get(
        `/equipo/api/documentos/${documentoIdSubido}/descargar`,
      );
      expect(descargaOk.status()).toBe(200);

      await page.goto("/salir");
      await expect(page).toHaveURL(/\/ingresar$/, { timeout: 15000 });

      // 8. ADMIN: ve todos los fondos incluido Pacífico Inmobiliario II y Sin fondo asignado
      await ingresarCon2FA(page, "admin@ejemplo.pe");
      await expect(page).toHaveURL(/\/backoffice$/, { timeout: 15000 });
      await page.goto("/equipo");
      await expect(page).toHaveURL(/\/equipo$/, { timeout: 15000 });
      const navAdmin = page.getByRole("navigation", { name: "Menú principal de Originación" });
      await expect(
        navAdmin.getByRole("link", { name: /Fondo Pacífico Inmobiliario II/ }),
      ).toBeVisible();
      await expect(navAdmin.getByRole("link", { name: /Sin fondo asignado/ })).toBeVisible();

      await page.goto("/salir");
      await expect(page).toHaveURL(/\/ingresar$/, { timeout: 15000 });

      // 9. Comprobar registros AuditLog en base de datos
      const logs = await prisma.auditLog.findMany({
        where: { createdAt: { gte: inicioPrueba } },
        select: { action: true, actorEmail: true },
      });
      const acciones = logs.map((l) => l.action);
      expect(acciones).toContain("ORIGINADOR_CREADO");
      expect(acciones).toContain("OPERACION_CREADA");
      expect(acciones).toContain("OPERACION_FONDO_ASIGNADO");
      expect(acciones).toContain("DOCUMENTO_SUBIDO");
      expect(acciones).toContain("SOLICITUD_ITEM_DOCUMENTO_SUBIDO");
      expect(acciones).toContain("SOLICITUD_ITEM_REVISADO");
      expect(acciones).toContain("OPERACION_EVALUACION_GUARDADA");
      expect(acciones).toContain("OPERACION_ARCHIVO_EVALUACION_SUBIDO");
      expect(acciones).toContain("OPERACION_ENVIADA_A_COMITE");
      expect(
        logs.some(
          (l) => l.actorEmail === "comite@ejemplo.pe" && l.action === "DOCUMENTO_DESCARGADO",
        ),
      ).toBe(true);
    } finally {
      if (operacionId) {
        const archivos = await prisma.archivoEvaluacion.findMany({
          where: { operacionId },
          select: { documentoId: true },
        });
        const itemsDocs = await prisma.itemSolicitud.findMany({
          where: { operacionId, documentoId: { not: null } },
          select: { documentoId: true },
        });
        await prisma.archivoEvaluacion.deleteMany({ where: { operacionId } });
        await prisma.itemSolicitud.deleteMany({ where: { operacionId } });
        await prisma.operacion.deleteMany({ where: { id: operacionId } });

        const docIds = [
          ...archivos.map((a) => a.documentoId),
          ...itemsDocs.map((i) => i.documentoId!).filter(Boolean),
        ];
        if (docIds.length > 0) {
          await prisma.documento.deleteMany({ where: { id: { in: docIds } } });
        }
      }
      await prisma.originador.deleteMany({ where: { ruc: rucFicticio } });
      await prisma.$disconnect();
    }
  });
});
