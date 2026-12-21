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
const STORAGE_LOCAL_DIR = process.env.STORAGE_LOCAL_DIR ?? "";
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
  await expect(page).toHaveURL(/\/backoffice$/, { timeout: 15000 });
}

async function verificarSinDesborde(page: Page, nombre: string) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 1,
  );
  expect(overflow, `Desborde horizontal detectado en ${nombre}`).toBe(false);
}

async function capturar(page: Page, nombreArchivo: string) {
  if (!CAPTURAS_DIR) return;
  fs.mkdirSync(CAPTURAS_DIR, { recursive: true });
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    for (const el of document.querySelectorAll(".lb-table-scroll")) {
      el.scrollLeft = 0;
    }
  });
  await page.waitForTimeout(150);
  await page.screenshot({
    path: path.join(CAPTURAS_DIR, nombreArchivo),
    fullPage: true,
  });
}

test.describe.serial("Abonos programados y pagos masivos (Issue #29)", () => {
  test("prepara corrida, valida doble control, edita cuentas, pasa a manual, aprueba CSV y marca pagados", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "desktop",
      "El flujo verifica explícitamente escritorio (1280×800) y móvil (390×844).",
    );
    test.setTimeout(120_000);

    const prisma = new PrismaClient();
    const inicioPrueba = new Date();
    let corridaId: string | null = null;
    let archivoClaveGenerada: string | null = null;
    let abonosIdsOriginales: string[] = [];
    const cuentasOriginales = new Map<
      string,
      {
        bancoAbono: string | null;
        tipoCuentaAbono: "CORRIENTE" | "AHORROS" | "CCI" | null;
        monedaCuentaAbono: "PEN" | "USD" | null;
        numeroCuentaAbono: string | null;
      }
    >();

    try {
      // 1. BACKOFFICE inicia sesión y navega por el enlace autorizado en BackofficeShell
      await ingresarCon2FA(page, "backoffice@ejemplo.pe");
      await page
        .getByRole("navigation", { name: "Menú principal de Backoffice" })
        .getByRole("link", { name: "Abonos", exact: true })
        .click();

      await expect(page).toHaveURL(/\/backoffice\/abonos$/, { timeout: 15000 });
      await expect(
        page.getByRole("heading", { name: "Abonos programados", exact: true }),
      ).toBeVisible();

      // Verifica aislamiento de fondos: BACKOFFICE no puede previsualizar fnd-pac-02
      const previewProhibido = await page.request.get(
        "/backoffice/abonos/api/previsualizar?fondoId=fnd-pac-02&fecha=2026-12-31&tasaRetencionIr=5",
      );
      expect(previewProhibido.status()).toBe(403);

      // Seleccionar Fondo Andino Renta Fija I y fecha 2026-12-31
      await page.getByLabel("Fondo").selectOption("fnd-and-01");
      await page.getByLabel("Fecha programada").fill("2026-12-31");
      await page.getByLabel("Retención IR (%)").fill("5.00");
      await page.getByLabel("Concepto de la corrida").fill("Rendimiento dic 2026 E2E");
      await expect(page.getByText("Diego Morales Salas").first()).toBeVisible({ timeout: 15000 });

      await page.setViewportSize({ width: 1280, height: 800 });
      await verificarSinDesborde(page, "abonos-escritorio");
      await capturar(page, "issue-29-abonos-escritorio.png");

      await page.setViewportSize({ width: 390, height: 844 });
      await verificarSinDesborde(page, "abonos-movil");
      await capturar(page, "issue-29-abonos-movil.png");
      await page.setViewportSize({ width: 1280, height: 800 });

      // 2. Preparar corrida
      await page.getByRole("button", { name: "Preparar corrida" }).click();
      await expect(page).toHaveURL(/\/backoffice\/abonos\/[^/]+$/, { timeout: 15000 });
      corridaId = page.url().split("/backoffice/abonos/")[1]?.split("?")[0] ?? null;
      expect(corridaId).toBeTruthy();

      const corridaDb = await prisma.corridaPagos.findUniqueOrThrow({
        where: { id: corridaId! },
        include: { items: { include: { participe: true } } },
      });
      expect(corridaDb.estado).toBe("POR_APROBAR");
      expect(corridaDb.moneda).toBe("PEN");
      expect(corridaDb.items.length).toBeGreaterThanOrEqual(2);
      abonosIdsOriginales = corridaDb.items.map((i) => i.abonoId);

      // Respaldar cuentas previas para limpieza
      for (const item of corridaDb.items) {
        if (!cuentasOriginales.has(item.participeId)) {
          cuentasOriginales.set(item.participeId, {
            bancoAbono: item.participe.bancoAbono,
            tipoCuentaAbono: item.participe.tipoCuentaAbono,
            monedaCuentaAbono: item.participe.monedaCuentaAbono,
            numeroCuentaAbono: item.participe.numeroCuentaAbono,
          });
        }
      }

      // 3. Verificar doble control en UI y en servidor (403)
      await expect(page.getByText("Doble control activo")).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Aprobar y generar archivo del banco" }),
      ).toBeDisabled();

      const autoAprobar = await page.request.post(
        `/backoffice/abonos/api/corridas/${corridaId}/aprobar`,
      );
      expect(autoAprobar.status()).toBe(403);
      const autoAprobarBody = (await autoAprobar.json()) as { codigo?: string };
      expect(autoAprobarBody.codigo).toBe("DOBLE_CONTROL_REQUERIDO");

      // 4. Pasar 1 partícipe a manual y registrar cuentas PEN ficticias para los demás
      const itemManual = corridaDb.items[corridaDb.items.length - 1]!;
      const filaManual = page.locator("tr", { hasText: itemManual.participe.nombre });
      await filaManual.getByRole("button", { name: "Pasar a manual" }).click();
      await page
        .getByLabel("Motivo del pago manual")
        .fill("Cuenta pendiente de confirmación con tesorería E2E");
      await page.getByRole("button", { name: "Confirmar pago manual" }).click();
      await expect(filaManual.getByText("Manual", { exact: true })).toBeVisible();

      for (let idx = 0; idx < corridaDb.items.length - 1; idx += 1) {
        const item = corridaDb.items[idx]!;
        const fila = page.locator("tr", { hasText: item.participe.nombre });
        const btnEditar = fila.getByRole("button", { name: /Registrar cuenta|Editar cuenta/ });
        await btnEditar.click();
        await page.getByLabel("Banco de destino").fill("Interbank");
        await page.getByLabel("Tipo de cuenta").selectOption("CORRIENTE");
        await page.getByLabel("Moneda de la cuenta").selectOption("PEN");
        await page
          .getByLabel("Número de cuenta o CCI")
          .fill(`898-300000${String(idx + 1).padStart(4, "0")}`);
        await page.getByRole("button", { name: "Guardar cuenta" }).click();
        await expect(fila.getByText(/Interbank ···/)).toBeVisible();
      }

      await page.setViewportSize({ width: 1280, height: 800 });
      await verificarSinDesborde(page, "corrida-por-aprobar-escritorio");
      await capturar(page, "issue-29-corrida-por-aprobar-escritorio.png");

      await page.setViewportSize({ width: 390, height: 844 });
      await verificarSinDesborde(page, "corrida-por-aprobar-movil");
      await capturar(page, "issue-29-corrida-por-aprobar-movil.png");
      await page.setViewportSize({ width: 1280, height: 800 });

      await page.goto("/salir");
      await expect(page).toHaveURL(/\/ingresar$/, { timeout: 15000 });

      // 5. ADMIN (segundo usuario) aprueba la corrida y genera el archivo CSV
      await ingresarCon2FA(page, "admin@ejemplo.pe");
      await page.goto(`/backoffice/abonos/${corridaId}`);
      await expect(
        page.getByRole("button", { name: "Aprobar y generar archivo del banco" }),
      ).toBeEnabled();

      await page.getByRole("button", { name: "Aprobar y generar archivo del banco" }).click();
      await expect(page.getByText("Enviado al banco").first()).toBeVisible({ timeout: 15000 });
      await expect(page.getByRole("link", { name: "Descargar archivo CSV" })).toBeVisible();

      const corridaAprobadaDb = await prisma.corridaPagos.findUniqueOrThrow({
        where: { id: corridaId! },
      });
      archivoClaveGenerada = corridaAprobadaDb.archivoClave;
      expect(archivoClaveGenerada).toBeTruthy();

      // Verificar descarga HTTP con headers de seguridad y exclusión del ítem manual
      const descargaRes = await page.request.get(
        `/backoffice/abonos/api/corridas/${corridaId}/archivo`,
      );
      expect(descargaRes.status()).toBe(200);
      expect(descargaRes.headers()["content-disposition"]).toContain("attachment;");
      expect(descargaRes.headers()["x-content-type-options"]).toBe("nosniff");
      const csvTexto = await descargaRes.text();
      expect(csvTexto).toContain(
        "correlativo,codigo_fondo,fecha_pago,moneda,monto_neto,tipo_documento_beneficiario",
      );
      expect(csvTexto).not.toContain(itemManual.participe.nombre);
      expect(csvTexto).toContain(corridaDb.items[0]!.participe.nombre);

      await page.setViewportSize({ width: 1280, height: 800 });
      await verificarSinDesborde(page, "corrida-aprobada-escritorio");
      await capturar(page, "issue-29-corrida-aprobada-escritorio.png");

      await page.setViewportSize({ width: 390, height: 844 });
      await verificarSinDesborde(page, "corrida-aprobada-movil");
      await capturar(page, "issue-29-corrida-aprobada-movil.png");
      await page.setViewportSize({ width: 1280, height: 800 });

      // 6. Marcar un ítem pagado individualmente -> Pagado parcial
      const primerItem = corridaDb.items[0]!;
      const filaPrimero = page.locator("tr", { hasText: primerItem.participe.nombre });
      await filaPrimero.getByRole("button", { name: "Marcar pagado" }).click();
      await expect(page.getByText("Pagado parcial")).toBeVisible({ timeout: 15000 });

      // 7. Marcar todos los restantes en bloque -> Pagado
      await page.getByRole("button", { name: /Marcar todos pagados/ }).click();
      await expect(page.locator("header").getByText("Pagado", { exact: true })).toBeVisible({
        timeout: 15000,
      });

      const corridaFinalDb = await prisma.corridaPagos.findUniqueOrThrow({
        where: { id: corridaId! },
      });
      expect(corridaFinalDb.estado).toBe("PAGADA");

      // 8. Verificar AuditLog completo
      const logs = await prisma.auditLog.findMany({
        where: { createdAt: { gte: inicioPrueba } },
        select: { action: true, metadata: true },
      });
      const acciones = logs.map((l) => l.action);
      expect(acciones).toContain("CORRIDA_PAGOS_PREPARADA");
      expect(acciones).toContain("CORRIDA_ITEM_MANUAL");
      expect(acciones).toContain("PARTICIPE_CUENTA_ABONO_ACTUALIZADA");
      expect(acciones).toContain("CORRIDA_PAGOS_APROBADA");
      expect(acciones).toContain("CORRIDA_ARCHIVO_DESCARGADO");
      expect(acciones).toContain("CORRIDA_ITEM_PAGADO");
      expect(acciones).toContain("CORRIDA_ITEMS_PAGADOS_BLOQUE");

      // Verificar que no se guardó el número de cuenta completo en auditoría
      const logsCuenta = logs.filter((l) => l.action === "PARTICIPE_CUENTA_ABONO_ACTUALIZADA");
      for (const logCuenta of logsCuenta) {
        expect(JSON.stringify(logCuenta.metadata)).not.toContain("898-300000");
      }

      await page.goto("/salir");
      await expect(page).toHaveURL(/\/ingresar$/, { timeout: 15000 });
    } finally {
      if (abonosIdsOriginales.length > 0) {
        await prisma.abono.updateMany({
          where: { id: { in: abonosIdsOriginales } },
          data: { estado: "PROGRAMADO", fechaPagada: null },
        });
      }
      if (corridaId) {
        await prisma.itemCorridaPagos.deleteMany({ where: { corridaId } });
        await prisma.corridaPagos.deleteMany({ where: { id: corridaId } });
      }
      for (const [participeId, original] of cuentasOriginales.entries()) {
        await prisma.participe.update({
          where: { id: participeId },
          data: original,
        });
      }
      if (archivoClaveGenerada && STORAGE_LOCAL_DIR) {
        const rutaArchivo = path.resolve(STORAGE_LOCAL_DIR, ...archivoClaveGenerada.split("/"));
        fs.rmSync(rutaArchivo, { force: true });
      }
      await prisma.$disconnect();
    }
  });
});
