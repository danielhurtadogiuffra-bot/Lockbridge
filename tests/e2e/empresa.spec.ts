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

test.describe.serial("Portal de empresas originadoras (Issue #27)", () => {
  test("invita/activa EMPRESA, aísla datos, sube ítem a bandeja y reporte a supervisión", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "desktop",
      "El flujo completo valida escritorio (1280x800) y móvil (390x844) explícitamente.",
    );
    test.setTimeout(180_000);

    const prisma = new PrismaClient();
    const sufijo = Date.now().toString().slice(-6);
    const emailEmpresa = `empresa-e2e-${sufijo}@ejemplo.pe`;
    const rucA = `206099${sufijo.slice(-5)}`;
    const rucB = `206088${sufijo.slice(-5)}`;
    const inicioPrueba = new Date();

    const origAId = `orig-e2e-a-${sufijo}`;
    const origBId = `orig-e2e-b-${sufijo}`;
    const opAInfoId = `op-e2e-info-${sufijo}`;
    const opASupId = `op-e2e-sup-${sufijo}`;
    const opBId = `op-e2e-b-${sufijo}`;
    const itemPendId = `item-e2e-pend-${sufijo}`;
    const itemObsId = `item-e2e-obs-${sufijo}`;
    const itemBId = `item-e2e-b-${sufijo}`;
    const rutasCreadas: string[] = [];

    try {
      // Preparar originadores y operaciones ficticias
      await prisma.originador.createMany({
        data: [
          {
            id: origAId,
            razonSocial: `Constructora Andina E2E ${sufijo}`,
            ruc: rucA,
            contactoNombre: "Martín Ríos",
            contactoCorreo: `contacto-a-${sufijo}@ejemplo.pe`,
          },
          {
            id: origBId,
            razonSocial: `Logística Pacífico E2E ${sufijo}`,
            ruc: rucB,
            contactoNombre: "Sofía Vega",
            contactoCorreo: `contacto-b-${sufijo}@ejemplo.pe`,
          },
        ],
      });

      await prisma.operacion.createMany({
        data: [
          {
            id: opAInfoId,
            fondoId: "fnd-and-01",
            originadorId: origAId,
            nombre: `Edificio Pardo E2E ${sufijo}`,
            tipo: "PRESTAMO",
            monto: "1250000.00",
            moneda: "USD",
            estado: "EN_EVALUACION",
            etapa: "INFORMACION",
            ratingInterno: "B+",
            tirProyecto: "18.50",
            ltv: "56.20",
          },
          {
            id: opASupId,
            fondoId: "fnd-and-01",
            originadorId: origAId,
            nombre: `Proyecto Surco E2E ${sufijo}`,
            tipo: "TITULIZACION_VARIABLE_CASCADA",
            monto: "2400000.00",
            moneda: "PEN",
            estado: "VIGENTE",
            etapa: "DESEMBOLSADO",
            ratingInterno: "A-",
          },
          {
            id: opBId,
            fondoId: "fnd-pac-02",
            originadorId: origBId,
            nombre: `Almacén Sur E2E ${sufijo}`,
            tipo: "PRESTAMO",
            monto: "950000.00",
            moneda: "USD",
            estado: "EN_EVALUACION",
            etapa: "INFORMACION",
          },
        ],
      });

      await prisma.itemSolicitud.createMany({
        data: [
          {
            id: itemPendId,
            operacionId: opAInfoId,
            orden: 1,
            bloque: "EMPRESA",
            item: "Estados financieros recientes",
            revisor: "Analista",
            estado: "PENDIENTE",
          },
          {
            id: itemObsId,
            operacionId: opAInfoId,
            orden: 2,
            bloque: "PROYECTO",
            item: "Flujo de caja proyectado",
            revisor: "Analista",
            estado: "OBSERVADO",
            observacion: "Adjuntar flujo actualizado a 24 meses.",
          },
          {
            id: itemBId,
            operacionId: opBId,
            orden: 1,
            bloque: "EMPRESA",
            item: "Estructura accionaria",
            revisor: "Legal",
            estado: "PENDIENTE",
          },
        ],
      });

      // 1. Admin invita usuario EMPRESA desde /backoffice/usuarios
      await ingresarCon2FA(page, "admin@ejemplo.pe");
      await expect(page).toHaveURL(/\/backoffice/, { timeout: 15000 });
      await page.goto("/backoffice/usuarios");
      await page.waitForLoadState("load");

      await page.getByLabel("Nombre completo").fill("Martín Ríos E2E");
      await page.getByLabel("Correo electrónico").fill(emailEmpresa);
      await page.getByLabel("Rol").selectOption("EMPRESA");

      await expect(page.getByText("Fondos asignados")).toHaveCount(0);
      await page.getByLabel("Originador").selectOption(origAId);
      await page.getByRole("button", { name: "Generar enlace de invitación" }).click();

      const inputEnlace = page.getByLabel("Enlace de activación generado");
      await expect(inputEnlace).toBeVisible({ timeout: 15000 });
      const enlaceActivacion = await inputEnlace.inputValue();
      const urlActivacion = new URL(enlaceActivacion);
      const tokenActivacion = urlActivacion.searchParams.get("token");
      expect(tokenActivacion).toBeTruthy();

      // 2. Activar invitación de EMPRESA y entrar a /empresa
      await page.goto("/salir");
      await expect(page).toHaveURL(/\/ingresar/, { timeout: 15000 });

      await page.goto(`/activar?token=${encodeURIComponent(tokenActivacion!)}`);
      await page.waitForLoadState("load");
      await expect(page.getByText("Empresa originadora")).toBeVisible();
      await page.getByLabel("Nueva contraseña").fill("ClaveEmpresaE2E2026");
      await page.getByLabel("Confirmar contraseña").fill("ClaveEmpresaE2E2026");
      await page.getByRole("button", { name: "Activar cuenta" }).click();

      await expect(page).toHaveURL(/\/empresa$/, { timeout: 15000 });
      await page.waitForLoadState("load");

      // 3. Verificar aislamiento y ausencia de datos internos en /empresa
      const textoEmpresa = await page.locator("body").innerText();
      expect(textoEmpresa).toContain(`Edificio Pardo E2E ${sufijo}`);
      expect(textoEmpresa).toContain(`Proyecto Surco E2E ${sufijo}`);
      expect(textoEmpresa).not.toContain(`Almacén Sur E2E ${sufijo}`);
      expect(textoEmpresa).not.toContain("Fondo Andino Renta Fija I");
      expect(textoEmpresa).not.toMatch(/\brating\b/i);
      expect(textoEmpresa).not.toMatch(/\bcomit[eé]\b/i);
      expect(textoEmpresa).not.toMatch(/\btir\b/i);
      expect(textoEmpresa).not.toMatch(/\bltv\b/i);

      await page.setViewportSize({ width: 1280, height: 800 });
      await verificarSinDesborde(page, "/empresa escritorio");
      if (CAPTURAS_DIR) {
        await page.screenshot({
          path: path.join(CAPTURAS_DIR, "issue-27-empresa-escritorio.png"),
          fullPage: true,
        });
      }

      await page.setViewportSize({ width: 390, height: 844 });
      await verificarSinDesborde(page, "/empresa movil");
      if (CAPTURAS_DIR) {
        await page.screenshot({
          path: path.join(CAPTURAS_DIR, "issue-27-empresa-movil.png"),
          fullPage: true,
        });
      }

      // 4. Bloqueo en otros 3 portales y operación de Empresa B
      await page.setViewportSize({ width: 1280, height: 800 });
      for (const rutaProhibida of ["/inversionista", "/equipo", "/backoffice"]) {
        await page.goto(rutaProhibida);
        await expect(page).toHaveURL(/\/acceso-denegado/, { timeout: 15000 });
      }
      const resOpB = await page.request.get(`/empresa/operaciones/${opBId}`);
      expect(resOpB.status()).toBe(404);

      // 5. Subir ítem pendiente en Edificio Pardo E2E y verificar descarga segura
      await page.goto(`/empresa/operaciones/${opAInfoId}`);
      await page.waitForLoadState("load");
      await expect(page.getByText("Adjuntar flujo actualizado a 24 meses.")).toBeVisible();

      const fileInputItem = page.getByLabel(
        "Seleccionar archivo para Estados financieros recientes",
      );
      await fileInputItem.setInputFiles({
        name: "estados_financieros_2025.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from("%PDF-1.4 eeff e2e prueba"),
      });
      await page.getByRole("button", { name: "Subir archivo" }).first().click();

      await expect(
        page.getByText('Archivo cargado para "Estados financieros recientes".'),
      ).toBeVisible({
        timeout: 15000,
      });

      const linkDescarga = page
        .getByRole("link", { name: /Descargar \(estados_financieros_2025\.pdf\)/ })
        .first();
      await expect(linkDescarga).toBeVisible();
      const hrefDescarga = await linkDescarga.getAttribute("href");
      const respDescarga = await page.request.get(hrefDescarga!);
      expect(respDescarga.status()).toBe(200);
      expect(respDescarga.headers()["x-content-type-options"]).toBe("nosniff");
      expect(respDescarga.headers()["cache-control"]).toContain("no-store");

      await verificarSinDesborde(page, "/empresa/operaciones escritorio");
      if (CAPTURAS_DIR) {
        await page.screenshot({
          path: path.join(CAPTURAS_DIR, "issue-27-operacion-escritorio.png"),
          fullPage: true,
        });
      }

      await page.setViewportSize({ width: 390, height: 844 });
      await verificarSinDesborde(page, "/empresa/operaciones movil");
      if (CAPTURAS_DIR) {
        await page.screenshot({
          path: path.join(CAPTURAS_DIR, "issue-27-operacion-movil.png"),
          fullPage: true,
        });
      }

      // 6. Subir reporte mensual en Proyecto Surco E2E (aparece en Supervisión)
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto(`/empresa/operaciones/${opASupId}`);
      await page.waitForLoadState("load");

      await page.getByLabel("Periodo").fill("2026-11");
      await page.getByLabel("Título del reporte").fill(`Reporte mensual E2E ${sufijo}`);
      await page.locator("#rep-archivo").setInputFiles({
        name: "reporte_nov_2026.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from("%PDF-1.4 reporte mensual e2e"),
      });
      await page.getByRole("button", { name: "Enviar reporte mensual" }).click();

      await expect(page.getByText(`Reporte mensual E2E ${sufijo}`)).toBeVisible({
        timeout: 15000,
      });
      await expect(page.getByText("Por revisar")).toBeVisible();

      // 7. Verificar como ADMIN en /equipo/bandeja y /equipo/supervision
      await page.goto("/salir");
      await expect(page).toHaveURL(/\/ingresar/, { timeout: 15000 });
      await ingresarCon2FA(page, "admin@ejemplo.pe");
      await expect(page).toHaveURL(/\/backoffice/, { timeout: 15000 });

      await page.goto("/equipo/bandeja");
      await page.waitForLoadState("load");
      await expect(page.getByText(`Edificio Pardo E2E ${sufijo}`).first()).toBeVisible({
        timeout: 15000,
      });
      await expect(
        page.getByText("Revisar documento subido: Estados financieros recientes").first(),
      ).toBeVisible();

      await page.goto(
        `/equipo/supervision?fondo=fnd-and-01&operacion=${encodeURIComponent(opASupId)}&tab=reportes`,
      );
      await page.waitForLoadState("load");
      await expect(page.getByText(`Reporte mensual E2E ${sufijo}`)).toBeVisible({
        timeout: 15000,
      });

      // Verificar AuditLog
      const logs = await prisma.auditLog.findMany({
        where: { createdAt: { gte: inicioPrueba } },
        select: { action: true },
      });
      const acciones = new Set(logs.map((l) => l.action));
      expect(acciones.has("ORIGINADOR_VINCULADO")).toBe(true);
      expect(acciones.has("EMPRESA_ITEM_DOCUMENTO_SUBIDO")).toBe(true);
      expect(acciones.has("EMPRESA_REPORTE_MENSUAL_SUBIDO")).toBe(true);
      expect(acciones.has("EMPRESA_DOCUMENTO_DESCARGADO")).toBe(true);
    } finally {
      // Limpieza de archivos y registros E2E
      const docs = await prisma.documento.findMany({
        where: {
          OR: [
            { itemsSolicitud: { some: { operacionId: { in: [opAInfoId, opASupId, opBId] } } } },
            { reportesOriginador: { some: { operacionId: { in: [opAInfoId, opASupId, opBId] } } } },
          ],
        },
        select: { id: true, ruta: true },
      });
      for (const doc of docs) {
        rutasCreadas.push(doc.ruta);
      }
      const docIds = docs.map((d) => d.id);

      await prisma.reporteOriginador.deleteMany({
        where: { operacionId: { in: [opAInfoId, opASupId, opBId] } },
      });
      await prisma.itemSolicitud.deleteMany({
        where: { operacionId: { in: [opAInfoId, opASupId, opBId] } },
      });
      await prisma.operacion.deleteMany({
        where: { id: { in: [opAInfoId, opASupId, opBId] } },
      });
      if (docIds.length > 0) {
        await prisma.documento.deleteMany({ where: { id: { in: docIds } } });
      }
      await prisma.invitacionUsuario.deleteMany({ where: { email: emailEmpresa } });
      await prisma.originador.deleteMany({ where: { id: { in: [origAId, origBId] } } });
      await prisma.user.deleteMany({ where: { email: emailEmpresa } });
      await prisma.auditLog.deleteMany({ where: { createdAt: { gte: inicioPrueba } } });
      await prisma.$disconnect();

      const storageDir = process.env.DOCUMENTOS_STORAGE_DIR;
      if (storageDir) {
        for (const ruta of rutasCreadas) {
          const full = path.join(storageDir, ruta);
          if (fs.existsSync(full)) {
            fs.rmSync(full, { force: true });
          }
        }
      }
    }
  });
});
