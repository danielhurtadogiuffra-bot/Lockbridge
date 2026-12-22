import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { Prisma, PrismaClient } from "@prisma/client";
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
  const desplazamiento = hmac[hmac.length - 1]! & 0x0f;
  const binario =
    ((hmac[desplazamiento]! & 0x7f) << 24) |
    ((hmac[desplazamiento + 1]! & 0xff) << 16) |
    ((hmac[desplazamiento + 2]! & 0xff) << 8) |
    (hmac[desplazamiento + 3]! & 0xff);
  return String(binario % 1_000_000).padStart(6, "0");
}

cargarVariablesEnv();

const CAPTURAS_DIR =
  "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/e9aee7e2-4ff3-4236-a839-4f0af3e44279";
const STORAGE_DIR =
  process.env.STORAGE_LOCAL_DIR?.trim() || path.join(os.tmpdir(), "lockbridge-storage");
const ADMIN_EMAIL = "admin@ejemplo.pe";
const ADMIN_PWD = process.env.AUTH_DEV_PASSWORD ?? "";
const DEV_TOTP_SEED = process.env.AUTH_DEV_TOTP_SEED ?? "";
const INV_PWD = "LockbridgeE2E!34";

async function verificarSinDesbordeHorizontal(page: Page): Promise<void> {
  const res = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(res.scrollWidth).toBeLessThanOrEqual(res.innerWidth + 1);
}

async function iniciarSesion(page: Page, email: string, password: string): Promise<void> {
  await page.context().clearCookies();
  await page.goto("/ingresar", { waitUntil: "networkidle" });
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button", { name: "Ingresar" }).click();

  await page.waitForFunction(() => !window.location.pathname.startsWith("/ingresar"), {
    timeout: 15000,
  });

  if (page.url().includes("/segundo-factor") && DEV_TOTP_SEED) {
    const seed = DEV_TOTP_SEED.trim().toUpperCase().replace(/\s+/g, "");
    const inputCodigo = page.getByLabel("Código de verificación");
    if (await inputCodigo.isVisible({ timeout: 5000 }).catch(() => false)) {
      await inputCodigo.fill(generarCodigoTotp(seed));
      await page.getByRole("button", { name: "Verificar y continuar" }).click();
      await page.waitForFunction(() => !window.location.pathname.startsWith("/segundo-factor"), {
        timeout: 15000,
      });
    }
  }
}

test.describe("suscripción en línea con firma electrónica (#34)", () => {
  test("flujo completo: elegir fondo → firmar 3 docs → instrucciones → confirmar en backoffice → Mi cartera", async ({
    page,
    browser,
  }, testInfo) => {
    test.setTimeout(90000);
    const sufijo = testInfo.project.name; // "desktop" | "mobile"
    const esMovil = sufijo === "mobile";
    const prisma = new PrismaClient();

    const fondoId = `fnd-e2e-34-${sufijo}`;
    const fondoCodigo = `FND34-${sufijo === "mobile" ? "MOV" : "ESC"}`;
    const fondoNombre = "Fondo Andino Renta Fija E2E";
    const cuentaId = `cta-e2e-34-${sufijo}`;
    const vcId = `vc-e2e-34-${sufijo}`;
    const fpfId = `fpf-e2e-34-${sufijo}`;
    const userId = `e2e-34-inv-${sufijo}`;
    const userEmail = `inv-e2e-34-${sufijo}@ejemplo.pe`;
    const otroId = `e2e-34-otro-${sufijo}`;
    const otroEmail = `otro-e2e-34-${sufijo}@ejemplo.pe`;
    const participeId = `prt-e2e-34-${sufijo}`;
    const fichaId = `fic-e2e-34-${sufijo}`;

    const solicitudesCreadas: string[] = [];
    const rutasArchivos: string[] = [];

    try {
      await prisma.fondo.upsert({
        where: { codigo: fondoCodigo },
        update: {
          nombre: fondoNombre,
          moneda: "PEN",
          tipoRenta: "FIJA",
          estado: "EN_CAPTACION",
          plazoMeses: 36,
          tasaObjetivo: new Prisma.Decimal("14.50"),
        },
        create: {
          id: fondoId,
          codigo: fondoCodigo,
          nombre: fondoNombre,
          moneda: "PEN",
          tipoRenta: "FIJA",
          estado: "EN_CAPTACION",
          fechaInicio: new Date("2026-01-15T00:00:00.000Z"),
          plazoMeses: 36,
          tasaObjetivo: new Prisma.Decimal("14.50"),
        },
      });

      await prisma.cuentaBancariaFondo.upsert({
        where: { id: cuentaId },
        update: { banco: "BCP", moneda: "PEN", numeroEnmascarado: "BCP ···4102" },
        create: {
          id: cuentaId,
          fondoId,
          banco: "BCP",
          moneda: "PEN",
          numeroEnmascarado: "BCP ···4102",
        },
      });

      await prisma.valorCuota.upsert({
        where: { id: vcId },
        update: { valor: new Prisma.Decimal("113.28000000") },
        create: {
          id: vcId,
          fondoId,
          fecha: new Date("2026-11-30T00:00:00.000Z"),
          moneda: "PEN",
          valor: new Prisma.Decimal("113.28000000"),
        },
      });

      await prisma.fichaPublicaFondo.upsert({
        where: { fondoId },
        update: {
          publicado: true,
          montoMinimo: new Prisma.Decimal("25000.00"),
          moneda: "PEN",
        },
        create: {
          id: fpfId,
          fondoId,
          publicado: true,
          resumenCorto: "Fondo de renta fija en soles con garantía real.",
          tesis: "Financiamiento estructurado con hipoteca de primer rango.",
          estructura: "Partícipes suscriben cuotas.\nEl fondo administra las operaciones.",
          preguntasFrecuentesJson: [],
          montoMinimo: new Prisma.Decimal("25000.00"),
          moneda: "PEN",
          rentabilidadObjetivoPct: new Prisma.Decimal("14.50"),
          plazoMeses: 36,
          frecuenciaPagos: "Trimestral",
          publicadoEn: new Date(),
        },
      });

      const pwdHash = await hashPassword(INV_PWD);
      for (const [id, email, name] of [
        [userId, userEmail, "Lucía Ramos E2E"],
        [otroId, otroEmail, "Tercero E2E"],
      ] as const) {
        await prisma.user.upsert({
          where: { email },
          update: { name, rol: "INVERSIONISTA", emailVerified: true, twoFactorEnabled: false },
          create: {
            id,
            email,
            name,
            rol: "INVERSIONISTA",
            emailVerified: true,
            twoFactorEnabled: false,
          },
        });
        await prisma.account.deleteMany({ where: { userId: id, providerId: "credential" } });
        await prisma.account.create({
          data: {
            id: `${id}-cred`,
            accountId: id,
            providerId: "credential",
            userId: id,
            password: pwdHash,
          },
        });
      }

      await prisma.participe.upsert({
        where: { id: participeId },
        update: {
          usuarioId: userId,
          correo: userEmail,
          nombre: "Lucía Ramos E2E",
          documentoEnmascarado: "DNI ····8834",
        },
        create: {
          id: participeId,
          usuarioId: userId,
          tipoPersona: "NATURAL",
          nombre: "Lucía Ramos E2E",
          documentoEnmascarado: "DNI ····8834",
          correo: userEmail,
        },
      });

      await prisma.fichaCliente.upsert({
        where: { usuarioId: userId },
        update: {
          estadoAlta: "APROBADO",
          tipoDocumento: "DNI",
          numeroDocumento: "45128834",
          nombres: "Lucía",
          apellidos: "Ramos E2E",
          direccionCompleta: "Av. Javier Prado 2400, San Borja, Lima",
          origenFondos: "AHORROS",
          esPep: false,
          aceptaPrivacidad: true,
        },
        create: {
          id: fichaId,
          usuarioId: userId,
          estadoAlta: "APROBADO",
          tipoDocumento: "DNI",
          numeroDocumento: "45128834",
          nombres: "Lucía",
          apellidos: "Ramos E2E",
          direccionCompleta: "Av. Javier Prado 2400, San Borja, Lima",
          origenFondos: "AHORROS",
          esPep: false,
          aceptaPrivacidad: true,
        },
      });

      // 1. Ingresar como inversionista aprobado y navegar desde ficha del fondo
      await iniciarSesion(page, userEmail, INV_PWD);
      await page.goto(`/inversionista/nuevas-inversiones/${fondoCodigo}`, {
        waitUntil: "networkidle",
      });
      await expect(page.getByRole("link", { name: "Suscribir en este fondo" })).toBeVisible();
      await page.getByRole("link", { name: "Suscribir en este fondo" }).click();
      await page.waitForURL(new RegExp(`/inversionista/suscribir\\?fondo=${fondoCodigo}`));
      await expect(page.getByRole("heading", { name: "Elige fondo y monto" })).toBeVisible();
      await verificarSinDesbordeHorizontal(page);

      // En escritorio, confirmar que el enlace Solicitudes está visible en la navegación lateral
      if (!esMovil) {
        await expect(page.getByRole("link", { name: "Solicitudes" })).toBeVisible();
      }

      // 2. Ingresar monto y avanzar a firma de documentos
      await page.locator("#monto-suscripcion").fill("30000");
      await page.getByRole("button", { name: "Continuar a firma de documentos" }).click();
      await expect(
        page.getByRole("heading", { name: "Revisa y firma tus documentos" }),
      ).toBeVisible();
      await expect(page.getByText(/Contrato de suscripción de cuotas/)).toBeVisible();
      await expect(
        page.getByText("Declaración jurada de partícipe", { exact: true }),
      ).toBeVisible();
      await expect(
        page.getByText("Constancia de recepción del reglamento", { exact: true }),
      ).toBeVisible();
      // Verificar documento enmascarado y no DNI crudo
      await expect(page.getByText(/DNI ····8834/).first()).toBeVisible();
      await expect(page.locator("body")).not.toContainText("45128834");
      await verificarSinDesbordeHorizontal(page);

      await page.screenshot({
        path: path.join(
          CAPTURAS_DIR,
          esMovil ? "issue-34-firma-movil.png" : "issue-34-firma-escritorio.png",
        ),
        fullPage: true,
      });

      // 3. Firmar los 3 documentos
      await page.locator("#acepta-documentos").check();
      await page.getByRole("button", { name: "Firmar documentos electrónicamente" }).click();
      await expect(page.getByRole("heading", { name: "Realiza tu aporte" })).toBeVisible();
      await expect(page.getByText(/La plataforma nunca recibe ni guarda dinero/)).toBeVisible();
      await expect(page.locator(".lb-sub-ref-code")).toContainText("LB-FND34");
      await expect(page.getByRole("link", { name: "Descargar PDF" })).toHaveCount(3);
      await verificarSinDesbordeHorizontal(page);

      await page.screenshot({
        path: path.join(
          CAPTURAS_DIR,
          esMovil ? "issue-34-instrucciones-movil.png" : "issue-34-instrucciones-escritorio.png",
        ),
        fullPage: true,
      });

      // Verificar en BD que aún NO existen Suscripcion ni Aporte
      const solicitudesDb = await prisma.solicitudSuscripcion.findMany({
        where: { usuarioId: userId },
        include: { documentosFirmados: true },
      });
      expect(solicitudesDb).toHaveLength(1);
      const solDb = solicitudesDb[0]!;
      solicitudesCreadas.push(solDb.id);
      for (const d of solDb.documentosFirmados) {
        rutasArchivos.push(d.ruta);
      }
      expect(solDb.estado).toBe("PENDIENTE_APORTE");
      expect(solDb.documentosFirmados).toHaveLength(3);

      const suscripcionesAntes = await prisma.suscripcion.count({ where: { participeId } });
      expect(suscripcionesAntes).toBe(0);

      // Verificar headers privados y bytes PDF del dueño
      const docId = solDb.documentosFirmados[0]!.id;
      const respDueno = await page.request.get(
        `/inversionista/suscribir/api/documentos/${encodeURIComponent(docId)}`,
      );
      expect(respDueno.status()).toBe(200);
      expect(respDueno.headers()["cache-control"]).toContain("private");
      expect(respDueno.headers()["x-content-type-options"]).toBe("nosniff");
      expect(respDueno.headers()["content-disposition"]).toContain("attachment;");
      const pdfBuf = await respDueno.body();
      expect(pdfBuf.subarray(0, 8).toString("latin1")).toBe("%PDF-1.4");

      // Verificar que otro inversionista recibe 403
      const ctxOtro = await browser.newContext({
        viewport: esMovil ? { width: 390, height: 844 } : { width: 1280, height: 800 },
      });
      const pageOtro = await ctxOtro.newPage();
      await iniciarSesion(pageOtro, otroEmail, INV_PWD);
      const respOtro = await pageOtro.request.get(
        `/inversionista/suscribir/api/documentos/${encodeURIComponent(docId)}`,
      );
      expect(respOtro.status()).toBe(403);
      await ctxOtro.close();

      // 4. Confirmar el aporte en Backoffice (contexto separado para conservar sesión del inversionista)
      const ctxAdmin = await browser.newContext({
        viewport: esMovil ? { width: 390, height: 844 } : { width: 1280, height: 800 },
      });
      const pageAdmin = await ctxAdmin.newPage();
      await iniciarSesion(pageAdmin, ADMIN_EMAIL, ADMIN_PWD);
      await pageAdmin.goto("/backoffice/suscripciones", { waitUntil: "networkidle" });
      await expect(
        pageAdmin.getByRole("heading", { name: "Suscripciones en línea" }),
      ).toBeVisible();
      if (!esMovil) {
        await expect(pageAdmin.getByRole("link", { name: "Suscripciones" })).toBeVisible();
      }
      const tarjeta = pageAdmin
        .locator(".lb-bos-card")
        .filter({ hasText: solDb.codigoReferenciaAporte });
      await expect(tarjeta).toBeVisible();
      await verificarSinDesbordeHorizontal(pageAdmin);

      await pageAdmin.screenshot({
        path: path.join(
          CAPTURAS_DIR,
          esMovil ? "issue-34-backoffice-movil.png" : "issue-34-backoffice-escritorio.png",
        ),
        fullPage: true,
      });

      await tarjeta.getByRole("button", { name: "Confirmar aporte recibido" }).click();
      await expect(
        pageAdmin.getByText(
          "Aporte confirmado. Se crearon la suscripción y el aporte en la cuenta del fondo.",
        ),
      ).toBeVisible();
      await ctxAdmin.close();

      const suscripcionesDespues = await prisma.suscripcion.findMany({
        where: { participeId },
        include: { aportes: true },
      });
      expect(suscripcionesDespues).toHaveLength(1);
      expect(suscripcionesDespues[0]!.aportes).toHaveLength(1);
      expect(suscripcionesDespues[0]!.montoComprometido.toFixed(2)).toBe("30000.00");

      // 5. Volver como inversionista (sesión activa) y verificar en Solicitudes y en Mi cartera
      await page.goto(`/inversionista/suscribir?solicitud=${encodeURIComponent(solDb.id)}`, {
        waitUntil: "networkidle",
      });
      await expect(
        page.getByRole("heading", {
          name: new RegExp(`Tu inversión en ${fondoNombre} está registrada`),
        }),
      ).toBeVisible();

      await page.goto("/inversionista", { waitUntil: "networkidle" });
      await expect(page.getByText(fondoNombre, { exact: true }).first()).toBeVisible();
      await verificarSinDesbordeHorizontal(page);
    } finally {
      for (const ruta of rutasArchivos) {
        const destino = path.resolve(STORAGE_DIR, ...ruta.split("/"));
        try {
          if (fs.existsSync(destino)) {
            fs.unlinkSync(destino);
          }
        } catch {
          // ignore
        }
      }
      if (solicitudesCreadas.length > 0) {
        await prisma.auditLog.deleteMany({
          where: { entityId: { in: solicitudesCreadas } },
        });
      }
      await prisma.auditLog.deleteMany({ where: { actorId: { in: [userId, otroId] } } });
      await prisma.aporte.deleteMany({ where: { suscripcion: { participeId } } });
      await prisma.suscripcion.deleteMany({ where: { participeId } });
      await prisma.solicitudSuscripcion.deleteMany({ where: { usuarioId: userId } });
      await prisma.fichaCliente.deleteMany({ where: { usuarioId: userId } });
      await prisma.participe.deleteMany({ where: { id: participeId } });
      await prisma.account.deleteMany({ where: { userId: { in: [userId, otroId] } } });
      await prisma.session.deleteMany({ where: { userId: { in: [userId, otroId] } } });
      await prisma.user.deleteMany({ where: { id: { in: [userId, otroId] } } });
      await prisma.valorCuota.deleteMany({ where: { id: vcId } });
      await prisma.fichaPublicaFondo.deleteMany({ where: { id: fpfId } });
      await prisma.cuentaBancariaFondo.deleteMany({ where: { id: cuentaId } });
      await prisma.fondo.deleteMany({ where: { id: fondoId } });
      await prisma.$disconnect();
    }
  });
});
