import crypto from "node:crypto";
import fs from "node:fs";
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
const ADMIN_EMAIL = "admin@ejemplo.pe";
const ADMIN_PWD = process.env.AUTH_DEV_PASSWORD ?? "";
const BACKOFFICE_EMAIL = "backoffice@ejemplo.pe";
const DEV_TOTP_SEED = process.env.AUTH_DEV_TOTP_SEED ?? "";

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

test.describe("conciliación bancaria automática (#36)", () => {
  test("carga extracto Interbank sin duplicados, sugiere, confirma suscripción/cuota, corrige abono sin cambiar estado y marca ITF", async ({
    page,
    browser,
  }, testInfo) => {
    test.setTimeout(90000);
    const sufijo = testInfo.project.name; // "desktop" | "mobile"
    const esMovil = sufijo === "mobile";
    const prisma = new PrismaClient();

    const tag = sufijo === "mobile" ? "MOV" : "ESC";
    const fondoId = `fnd-e2e-36-${sufijo}`;
    const fondoCodigo = `FND36-${tag}`;
    const fondoNombre = `Fondo Conciliación ${tag}`;
    const cuentaId = `cta-e2e-36-${sufijo}`;
    const vcId = `vc-e2e-36-${sufijo}`;
    const origId = `orig-e2e-36-${sufijo}`;
    const opId = `op-e2e-36-${sufijo}`;
    const cuotaId = `cuo-e2e-36-${sufijo}`;
    const userId = `u-e2e-36-${sufijo}`;
    const userEmail = `inv-e2e-36-${sufijo}@ejemplo.pe`;
    const partId = `prt-e2e-36-${sufijo}`;
    const susBaseId = `sus-e2e-36-${sufijo}`;
    const abonoId = `abn-e2e-36-${sufijo}`;
    const solId = `sol-e2e-36-${sufijo}`;
    const refAporte = `LB-FND36-${tag}01`;

    let solicitudesIdsLimpiar = [solId];

    try {
      await prisma.fondo.upsert({
        where: { id: fondoId },
        update: { nombre: fondoNombre, moneda: "PEN", estado: "ACTIVO" },
        create: {
          id: fondoId,
          codigo: fondoCodigo,
          nombre: fondoNombre,
          moneda: "PEN",
          tipoRenta: "FIJA",
          estado: "ACTIVO",
          fechaInicio: new Date("2026-01-10T00:00:00.000Z"),
          plazoMeses: 24,
          tasaObjetivo: new Prisma.Decimal("15.00"),
        },
      });

      await prisma.cuentaBancariaFondo.upsert({
        where: { id: cuentaId },
        update: {
          banco: "Interbank",
          moneda: "PEN",
          numeroEnmascarado: `Interbank ···${tag === "ESC" ? "8836" : "8837"}`,
        },
        create: {
          id: cuentaId,
          fondoId,
          banco: "Interbank",
          moneda: "PEN",
          numeroEnmascarado: `Interbank ···${tag === "ESC" ? "8836" : "8837"}`,
        },
      });

      await prisma.valorCuota.upsert({
        where: { id: vcId },
        update: { valor: new Prisma.Decimal("100.00000000") },
        create: {
          id: vcId,
          fondoId,
          fecha: new Date("2026-11-30T00:00:00.000Z"),
          moneda: "PEN",
          valor: new Prisma.Decimal("100.00000000"),
        },
      });

      await prisma.originador.upsert({
        where: { id: origId },
        update: {},
        create: {
          id: origId,
          razonSocial: `Metrópoli Demo ${tag} SAC`,
          ruc: tag === "ESC" ? "20610999361" : "20610999362",
          contactoNombre: "Contacto Demo",
          contactoCorreo: `orig-36-${sufijo}@ejemplo.pe`,
        },
      });

      await prisma.operacion.upsert({
        where: { id: opId },
        update: {},
        create: {
          id: opId,
          fondoId,
          originadorId: origId,
          nombre: `Mutuo Demo ${tag}`,
          tipo: "PRESTAMO",
          monto: new Prisma.Decimal("400000.00"),
          moneda: "PEN",
          estado: "VIGENTE",
          etapa: "DESEMBOLSADO",
        },
      });

      await prisma.cuotaProyecto.upsert({
        where: { id: cuotaId },
        update: { estado: "PENDIENTE", pagadoEn: null, montoPagado: null },
        create: {
          id: cuotaId,
          operacionId: opId,
          numero: 14,
          fechaVencimiento: new Date("2026-11-22T00:00:00.000Z"),
          capital: new Prisma.Decimal("30000.00"),
          interes: new Prisma.Decimal("11800.00"),
          moneda: "PEN",
          estado: "PENDIENTE",
        },
      });

      const pwdHash = await hashPassword("LockbridgeE2E!36");
      await prisma.user.upsert({
        where: { id: userId },
        update: {},
        create: {
          id: userId,
          name: `Elena Demo ${tag}`,
          email: userEmail,
          emailVerified: true,
          rol: "INVERSIONISTA",
          twoFactorEnabled: false,
          accounts: {
            create: {
              id: `acc-e2e-36-${sufijo}`,
              accountId: userId,
              providerId: "credential",
              password: pwdHash,
            },
          },
        },
      });

      await prisma.participe.upsert({
        where: { id: partId },
        update: { usuarioId: userId },
        create: {
          id: partId,
          usuarioId: userId,
          tipoPersona: "NATURAL",
          nombre: `Elena Demo ${tag}`,
          documentoEnmascarado: "DNI ····4321",
          correo: userEmail,
        },
      });

      await prisma.suscripcion.upsert({
        where: { id: susBaseId },
        update: {},
        create: {
          id: susBaseId,
          participeId: partId,
          fondoId,
          fecha: new Date("2026-06-01T00:00:00.000Z"),
          moneda: "PEN",
          montoComprometido: new Prisma.Decimal("50000.00"),
          cuotas: new Prisma.Decimal("500.00000000"),
        },
      });

      await prisma.abono.upsert({
        where: { id: abonoId },
        update: { estado: "PROGRAMADO", fechaPagada: null },
        create: {
          id: abonoId,
          suscripcionId: susBaseId,
          fechaProgramada: new Date("2026-11-27T00:00:00.000Z"),
          tipo: "INTERES",
          moneda: "PEN",
          monto: new Prisma.Decimal("1850.00"),
          estado: "PROGRAMADO",
        },
      });

      // Borrar movimientos y solicitudes previas de prueba antes de crear
      await prisma.movimientoBancario.deleteMany({ where: { cuentaId } });
      await prisma.auditLog.deleteMany({
        where: { entityType: "cuenta_bancaria_fondo", entityId: cuentaId },
      });
      await prisma.firmaDocumento.deleteMany({ where: { solicitudId: solId } });
      await prisma.solicitudSuscripcion.deleteMany({ where: { id: solId } });

      await prisma.solicitudSuscripcion.create({
        data: {
          id: solId,
          usuarioId: userId,
          participeId: partId,
          fondoId,
          monto: new Prisma.Decimal("100000.00"),
          moneda: "PEN",
          estado: "PENDIENTE_APORTE",
          cuentaDestinoFondoId: cuentaId,
          codigoReferenciaAporte: refAporte,
          firmadoEn: new Date("2026-11-26T00:00:00.000Z"),
          documentosFirmados: {
            create: [
              "CONTRATO_SUSCRIPCION",
              "DECLARACION_JURADA_PARTICIPE",
              "CONSTANCIA_REGLAMENTO",
            ].map((tipo, i) => ({
              id: `fd-e2e-36-${sufijo}-${i}`,
              tipo: tipo as
                "CONTRATO_SUSCRIPCION" | "DECLARACION_JURADA_PARTICIPE" | "CONSTANCIA_REGLAMENTO",
              proveedor: "SIMULADO",
              referenciaExterna: `e2e-36-${sufijo}-${i}`,
              nombreArchivo: `doc-${i}.pdf`,
              mimeType: "application/pdf",
              tamanoBytes: 120,
              ruta: `suscripciones/${solId}/doc-${i}.pdf`,
              hashSha256: "b".repeat(64),
              firmanteNombre: `Elena Demo ${tag}`,
              firmanteDocumentoEnmascarado: "DNI ····4321",
              firmadoEn: new Date("2026-11-26T00:00:00.000Z"),
            })),
          },
        },
      });

      // 1. Iniciar sesión como ADMIN y abrir /backoffice/conciliacion
      await iniciarSesion(page, ADMIN_EMAIL, ADMIN_PWD);
      await page.goto("/backoffice/conciliacion", { waitUntil: "networkidle" });
      await expect(page.getByRole("heading", { name: "Conciliación bancaria" })).toBeVisible();
      if (esMovil) {
        await page.getByRole("button", { name: "Menú" }).click();
      }
      await expect(page.getByRole("link", { name: "Conciliación", exact: true })).toBeVisible();
      if (esMovil) {
        await page.getByRole("button", { name: "Cerrar menú" }).click();
      }
      await verificarSinDesbordeHorizontal(page);

      // 2. Filtrar por el fondo E2E y abrir carga de extracto
      await page.getByRole("button", { name: new RegExp(fondoNombre) }).click();
      await expect(page.getByText("0 de 0 conciliados")).toBeVisible();
      await page.getByRole("button", { name: "Cargar extracto" }).click();

      const csvContenido = [
        "Fecha operación;N° operación;Descripción;Moneda;Monto",
        `28/11/2026;00219344;TRANSF INTERBANCARIA ${refAporte};PEN;+ 100,000.00`,
        `22/11/2026;00219345;ABONO METROPOLI DEMO ${tag};PEN;+ 41,800.00`,
        "27/11/2026;00219346;PAGO SALIDA 00918;PEN;− 1,850.00",
        "25/11/2026;;ITF;PEN;− 2.40",
      ].join("\r\n");

      const archivoBuffer = Buffer.from(csvContenido, "utf8");
      await page.locator("#rec-cuenta-carga").selectOption(cuentaId);
      await page.locator("#rec-archivo-extracto").setInputFiles({
        name: `extracto-interbank-${sufijo}.csv`,
        mimeType: "text/csv",
        buffer: archivoBuffer,
      });
      await page.getByRole("button", { name: "Procesar extracto" }).click();

      await expect(page.getByText("4 insertados · 0 duplicados omitidos")).toBeVisible({
        timeout: 15000,
      });

      // 3. Re-cargar el mismo archivo -> 0 insertados · 4 duplicados omitidos
      await page.locator("#rec-archivo-extracto").setInputFiles({
        name: `extracto-interbank-${sufijo}.csv`,
        mimeType: "text/csv",
        buffer: archivoBuffer,
      });
      await page.getByRole("button", { name: "Procesar extracto" }).click();

      await expect(page.getByText("0 insertados · 4 duplicados omitidos")).toBeVisible({
        timeout: 15000,
      });
      await expect(page.getByText(/ya había sido cargado antes/i)).toBeVisible();
      await expect(page.getByText("Actualizando movimientos bancarios…")).toBeHidden({
        timeout: 15000,
      });
      await expect(page.getByRole("button", { name: "Procesar extracto" })).toBeEnabled({
        timeout: 15000,
      });
      await expect(page.getByRole("button", { name: "Confirmar" }).first()).toBeVisible({
        timeout: 15000,
      });
      await verificarSinDesbordeHorizontal(page);

      // Captura de carga de extracto y sugerencias
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({
        path: path.join(
          CAPTURAS_DIR,
          esMovil ? "issue-36-extracto-movil.png" : "issue-36-extracto-escritorio.png",
        ),
        fullPage: true,
      });

      // Cerrar panel de carga para acciones limpias
      await page.getByRole("button", { name: "Cerrar carga" }).click();

      // 4. Confirmar SOLICITUD_SUSCRIPCION, CUOTA_PROYECTO e ITF por sugerencia
      const contenedor = esMovil ? ".lb-rec-card" : "tbody tr";

      await page
        .locator(contenedor, { hasText: refAporte })
        .getByRole("button", { name: "Confirmar" })
        .click();
      await expect(page.getByText("1 de 4 conciliados")).toBeVisible({ timeout: 15000 });

      await page
        .locator(contenedor, { hasText: `METROPOLI DEMO ${tag}` })
        .getByRole("button", { name: "Confirmar" })
        .click();
      await expect(page.getByText("2 de 4 conciliados")).toBeVisible({ timeout: 15000 });

      await page
        .locator(contenedor, { hasText: "ITF" })
        .getByRole("button", { name: "Confirmar" })
        .click();
      await expect(page.getByText("3 de 4 conciliados")).toBeVisible({ timeout: 15000 });

      // 5. Corregir manualmente el egreso de 1,850.00 vinculándolo a Abono (SIN cambiar Abono.estado)
      await page
        .locator(contenedor, { hasText: "PAGO SALIDA 00918" })
        .getByRole("button", { name: "Corregir" })
        .click();

      await expect(page.getByRole("dialog")).toBeVisible();
      await page.locator("#modal-tipo-vinculo").selectOption("ABONO");
      await page.locator("#modal-entidad-destino").selectOption(abonoId);
      await page
        .locator("#modal-nota-conciliacion")
        .fill("Abono verificado en extracto Interbank.");
      await page.getByRole("button", { name: "Guardar conciliación" }).click();

      await expect(page.getByText("4 de 4 conciliados")).toBeVisible({ timeout: 15000 });
      await expect(page.getByText("0 por confirmar")).toBeVisible();
      await verificarSinDesbordeHorizontal(page);

      // Captura final conciliada
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({
        path: path.join(
          CAPTURAS_DIR,
          esMovil ? "issue-36-conciliacion-movil.png" : "issue-36-conciliacion-escritorio.png",
        ),
        fullPage: true,
      });

      // 6. Verificar estado real en PostgreSQL y auditoría
      const solDb = await prisma.solicitudSuscripcion.findUnique({ where: { id: solId } });
      expect(solDb?.estado).toBe("CONFIRMADA");
      expect(solDb?.aporteCreadoId).toBeTruthy();

      const cuotaDb = await prisma.cuotaProyecto.findUnique({ where: { id: cuotaId } });
      expect(cuotaDb?.estado).toBe("PAGADA");

      const abonoDb = await prisma.abono.findUnique({ where: { id: abonoId } });
      expect(abonoDb?.estado).toBe("PROGRAMADO");

      const movsDb = await prisma.movimientoBancario.findMany({ where: { cuentaId } });
      expect(movsDb).toHaveLength(4);
      expect(movsDb.every((m) => m.estadoConciliacion !== "PENDIENTE")).toBe(true);

      const logsCarga = await prisma.auditLog.count({
        where: {
          action: "EXTRACTO_BANCARIO_CARGADO",
          entityType: "cuenta_bancaria_fondo",
          entityId: cuentaId,
        },
      });
      expect(logsCarga).toBe(2);

      // 7. Verificar permiso 403 para BACKOFFICE no asignado al fondo E2E (una vez en desktop
      // para evitar colisión de código TOTP en la misma ventana de 30 s entre proyectos).
      if (!esMovil) {
        const ctxBo = await browser.newContext();
        const pageBo = await ctxBo.newPage();
        try {
          await iniciarSesion(pageBo, BACKOFFICE_EMAIL, ADMIN_PWD);
          const resp = await pageBo.request.get(
            `/backoffice/conciliacion/api?fondoId=${encodeURIComponent(fondoId)}`,
          );
          expect(resp.status()).toBe(403);
        } finally {
          await ctxBo.close();
        }
      }
    } finally {
      // Limpieza completa en orden de claves foráneas
      const solFinal = await prisma.solicitudSuscripcion
        .findUnique({
          where: { id: solId },
          select: { suscripcionCreadaId: true, aporteCreadoId: true },
        })
        .catch(() => null);
      const movsLimpiar = await prisma.movimientoBancario
        .findMany({ where: { cuentaId }, select: { id: true } })
        .catch(() => []);
      if (movsLimpiar.length > 0) {
        await prisma.auditLog.deleteMany({
          where: {
            entityType: "movimiento_bancario",
            entityId: { in: movsLimpiar.map((m) => m.id) },
          },
        });
      }
      await prisma.auditLog.deleteMany({
        where: { entityType: "cuenta_bancaria_fondo", entityId: cuentaId },
      });
      await prisma.auditLog.deleteMany({
        where: { entityType: "solicitud_suscripcion", entityId: { in: solicitudesIdsLimpiar } },
      });
      await prisma.movimientoBancario.deleteMany({ where: { cuentaId } });
      await prisma.firmaDocumento.deleteMany({ where: { solicitudId: solId } });
      await prisma.solicitudSuscripcion.deleteMany({ where: { id: solId } });
      if (solFinal?.aporteCreadoId) {
        await prisma.aporte.deleteMany({ where: { id: solFinal.aporteCreadoId } });
      }
      if (solFinal?.suscripcionCreadaId) {
        await prisma.suscripcion.deleteMany({ where: { id: solFinal.suscripcionCreadaId } });
      }
      await prisma.abono.deleteMany({ where: { id: abonoId } });
      await prisma.suscripcion.deleteMany({ where: { id: susBaseId } });
      await prisma.cuotaProyecto.deleteMany({ where: { id: cuotaId } });
      await prisma.operacion.deleteMany({ where: { id: opId } });
      await prisma.originador.deleteMany({ where: { id: origId } });
      await prisma.valorCuota.deleteMany({ where: { id: vcId } });
      await prisma.cuentaBancariaFondo.deleteMany({ where: { id: cuentaId } });
      await prisma.participe.deleteMany({ where: { id: partId } });
      await prisma.user.deleteMany({ where: { id: userId } });
      await prisma.fondo.deleteMany({ where: { id: fondoId } });
      await prisma.$disconnect();
      solicitudesIdsLimpiar = [];
    }
  });
});
