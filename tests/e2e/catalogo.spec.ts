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

const ADMIN_EMAIL = "admin@ejemplo.pe";
const ADMIN_PWD = process.env.AUTH_DEV_PASSWORD ?? "";
const DEV_TOTP_SEED_RAW = process.env.AUTH_DEV_TOTP_SEED ?? "";

const INV_PENDIENTE_EMAIL = "inv-pendiente-e2e-33@ejemplo.pe";
const INV_APROBADO_EMAIL = "inv-aprobado-e2e-33@ejemplo.pe";
const INV_PWD = "LockbridgeE2E!33";

const STORAGE_DIR =
  process.env.STORAGE_LOCAL_DIR?.trim() || path.join(os.tmpdir(), "lockbridge-storage");
const DOC_VISIBLE_ID = "doc-e2e-33-visible";
const DOC_INTERNO_ID = "doc-e2e-33-interno";
const DOC_VISIBLE_REL_PATH = "documentos/fnd-and-01/REG-E2E-33/reglamento-e2e-33.pdf";
const DOC_INTERNO_REL_PATH = "documentos/fnd-and-01/INT-E2E-33/interno-e2e-33.pdf";
const ORG_1_ID = "org-e2e-33-textil";
const ORG_2_ID = "org-e2e-33-agro";
const GAR_1_ID = "gar-e2e-33-hipoteca";
const GAR_2_ID = "gar-e2e-33-fideicomiso";
const CUOTA_1_ID = "cta-e2e-33-01";
const CUOTA_2_ID = "cta-e2e-33-02";
const CUOTA_3_ID = "cta-e2e-33-03";
const FONDO_ID = "fnd-and-01";
const FONDO_CODIGO = "FND-AND-01";
const FONDO_SEC_ID = "fnd-pac-02";

const PDF_BYTES = Buffer.from("%PDF-1.4\nLockbridge Fondo Andino Reglamento E2E 33\n%%EOF\n");
const PDF_HASH = crypto.createHash("sha256").update(PDF_BYTES).digest("hex");

async function verificarSinDesbordeHorizontal(page: Page): Promise<void> {
  const res = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(res.scrollWidth).toBeLessThanOrEqual(res.innerWidth + 1);
}

async function iniciarSesion(page: Page, email: string, password: string): Promise<void> {
  await page.goto("/ingresar");
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole("button", { name: /Ingresar|Iniciar sesión/i }).click();
}

async function limpiarDatosE2e(prisma: PrismaClient): Promise<void> {
  await prisma.auditLog.deleteMany({
    where: {
      OR: [
        { entityId: { in: [DOC_VISIBLE_ID, DOC_INTERNO_ID] } },
        {
          action: {
            in: [
              "FICHA_PUBLICA_CREADA",
              "FICHA_PUBLICA_ACTUALIZADA",
              "FICHA_PUBLICA_PUBLICADA",
              "FICHA_PUBLICA_OCULTADA",
            ],
          },
          actorEmail: ADMIN_EMAIL,
        },
      ],
    },
  });
  await prisma.fichaPublicaFondo.deleteMany({
    where: { fondoId: { in: [FONDO_ID, FONDO_SEC_ID] } },
  });
  await prisma.documento.deleteMany({
    where: { id: { in: [DOC_VISIBLE_ID, DOC_INTERNO_ID] } },
  });
  await prisma.cuotaProyecto.deleteMany({
    where: { id: { in: [CUOTA_1_ID, CUOTA_2_ID, CUOTA_3_ID] } },
  });
  await prisma.garantia.deleteMany({
    where: { id: { in: [GAR_1_ID, GAR_2_ID] } },
  });
  await prisma.operacion.updateMany({
    where: { id: "opr-001" },
    data: { originadorId: null, tirProyecto: null, ltv: null, plazoMeses: null, tasaAnual: null },
  });
  await prisma.operacion.updateMany({
    where: { id: "opr-002" },
    data: { originadorId: null, tirProyecto: null, ltv: null, plazoMeses: null, tasaAnual: null },
  });
  await prisma.originador.deleteMany({
    where: { id: { in: [ORG_1_ID, ORG_2_ID] } },
  });
  await prisma.user.deleteMany({
    where: { email: { in: [INV_PENDIENTE_EMAIL, INV_APROBADO_EMAIL] } },
  });

  for (const rel of [DOC_VISIBLE_REL_PATH, DOC_INTERNO_REL_PATH]) {
    const abs = path.join(STORAGE_DIR, rel);
    if (fs.existsSync(abs)) {
      fs.unlinkSync(abs);
    }
  }
}

async function prepararDatosE2e(prisma: PrismaClient): Promise<void> {
  const passwordHash = await hashPassword(INV_PWD);

  for (const [id, email, nombre, estadoAlta] of [
    ["usr-e2e-33-pendiente", INV_PENDIENTE_EMAIL, "Mateo Paredes E2E", "PENDIENTE_VERIFICACION"],
    ["usr-e2e-33-aprobado", INV_APROBADO_EMAIL, "Luciana Vega E2E", "APROBADO"],
  ] as const) {
    await prisma.user.create({
      data: {
        id,
        email,
        name: nombre,
        rol: "INVERSIONISTA",
        emailVerified: true,
        twoFactorEnabled: false,
        accounts: {
          create: {
            id: `${id}-credential`,
            accountId: id,
            providerId: "credential",
            password: passwordHash,
          },
        },
        fichaCliente: {
          create: {
            estadoAlta,
            tipoDocumento: "DNI",
            numeroDocumento: estadoAlta === "APROBADO" ? "40112233" : "40998877",
            nombres: nombre.split(" ")[0],
            apellidos: nombre.split(" ").slice(1).join(" "),
            aceptaPrivacidad: true,
            aceptaPrivacidadEn: new Date("2026-12-01T00:00:00.000Z"),
          },
        },
      },
    });
  }

  await prisma.originador.createMany({
    data: [
      {
        id: ORG_1_ID,
        razonSocial: "Textil Valle Sur SAC",
        ruc: "20551122334",
        contactoNombre: "Contacto Ficticio Uno",
        contactoCorreo: "contacto1@ejemplo.pe",
      },
      {
        id: ORG_2_ID,
        razonSocial: "Agroindustria Mantaro SAC",
        ruc: "20554433221",
        contactoNombre: "Contacto Ficticio Dos",
        contactoCorreo: "contacto2@ejemplo.pe",
      },
    ],
  });

  await prisma.operacion.update({
    where: { id: "opr-001" },
    data: {
      originadorId: ORG_1_ID,
      plazoMeses: 24,
      tasaAnual: new Prisma.Decimal("14.50"),
      tirProyecto: new Prisma.Decimal("15.10"),
    },
  });
  await prisma.operacion.update({
    where: { id: "opr-002" },
    data: {
      originadorId: ORG_2_ID,
      plazoMeses: 18,
      tasaAnual: new Prisma.Decimal("14.20"),
      tirProyecto: new Prisma.Decimal("14.80"),
    },
  });

  await prisma.garantia.createMany({
    data: [
      {
        id: GAR_1_ID,
        operacionId: "opr-001",
        tipo: "HIPOTECA",
        titulo: "Hipoteca inmueble industrial Ate",
        detalle: "Primer rango inscrito sobre planta industrial en Ate.",
        moneda: "PEN",
        valorDeclarado: new Prisma.Decimal("2400000.00"),
        tasacionVigente: new Prisma.Decimal("2200000.00"),
        fechaTasacion: new Date("2026-10-15T00:00:00.000Z"),
        estado: "INSCRITA_SUNARP",
        computaEnLtv: true,
      },
      {
        id: GAR_2_ID,
        operacionId: "opr-002",
        tipo: "FIDEICOMISO_FLUJOS",
        titulo: "Fideicomiso de cobranzas de campaña",
        detalle: "Flujos cedidos de contratos de venta agrícola.",
        moneda: "PEN",
        valorDeclarado: new Prisma.Decimal("1600000.00"),
        tasacionVigente: new Prisma.Decimal("1500000.00"),
        fechaTasacion: new Date("2026-10-20T00:00:00.000Z"),
        estado: "VIGENTE",
        computaEnLtv: true,
      },
    ],
  });

  await prisma.cuotaProyecto.createMany({
    data: [
      {
        id: CUOTA_1_ID,
        operacionId: "opr-001",
        numero: 1,
        fechaVencimiento: new Date("2026-11-30T00:00:00.000Z"),
        capital: new Prisma.Decimal("150000.00"),
        interes: new Prisma.Decimal("43500.00"),
        moneda: "PEN",
        montoPagado: new Prisma.Decimal("193500.00"),
        pagadoEn: new Date("2026-11-30T00:00:00.000Z"),
        estado: "PAGADA",
      },
      {
        id: CUOTA_2_ID,
        operacionId: "opr-001",
        numero: 2,
        fechaVencimiento: new Date("2027-02-28T00:00:00.000Z"),
        capital: new Prisma.Decimal("150000.00"),
        interes: new Prisma.Decimal("38062.50"),
        moneda: "PEN",
        estado: "PENDIENTE",
      },
      {
        id: CUOTA_3_ID,
        operacionId: "opr-002",
        numero: 1,
        fechaVencimiento: new Date("2027-03-15T00:00:00.000Z"),
        capital: new Prisma.Decimal("100000.00"),
        interes: new Prisma.Decimal("30175.00"),
        moneda: "PEN",
        estado: "PENDIENTE",
      },
    ],
  });

  // Publicamos una segunda ficha en USD para que el catálogo muestre tarjetas equilibradas
  await prisma.fichaPublicaFondo.create({
    data: {
      fondoId: FONDO_SEC_ID,
      publicado: true,
      resumenCorto:
        "Proyectos residenciales y logísticos en Lima estructurados bajo fideicomiso de titulización.",
      tesis: "Financiamiento de proyectos inmobiliarios con preventas verificadas y garantía real.",
      estructura:
        "Partícipes suscriben cuotas en dólares.\nLockbridge estructura y supervisa los proyectos.",
      preguntasFrecuentesJson: [
        {
          pregunta: "¿En qué moneda se distribuyen los abonos?",
          respuesta:
            "En dólares (USD) directamente a la cuenta bancaria registrada por el partícipe.",
        },
      ],
      montoMinimo: new Prisma.Decimal("10000.00"),
      moneda: "USD",
      rentabilidadObjetivoPct: new Prisma.Decimal("16.20"),
      plazoMeses: 48,
      frecuenciaPagos: "Semestral",
      publicadoEn: new Date("2026-12-20T00:00:00.000Z"),
      actualizadoPorCorreo: ADMIN_EMAIL,
    },
  });

  for (const rel of [DOC_VISIBLE_REL_PATH, DOC_INTERNO_REL_PATH]) {
    const abs = path.join(STORAGE_DIR, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, PDF_BYTES);
  }

  await prisma.documento.createMany({
    data: [
      {
        id: DOC_VISIBLE_ID,
        fondoId: FONDO_ID,
        codigoDocumento: "REG-E2E-33",
        tipo: "REGLAMENTO",
        nombre: "Reglamento de participación FND-AND-01",
        nombreArchivo: "reglamento-e2e-33.pdf",
        mimeType: "application/pdf",
        tamanoBytes: PDF_BYTES.byteLength,
        version: 1,
        esActual: true,
        ruta: DOC_VISIBLE_REL_PATH,
        hashSha256: PDF_HASH,
        visibleParaInversionistas: true,
        subidoPorId: "seed-user-admin",
        subidoPorCorreo: ADMIN_EMAIL,
      },
      {
        id: DOC_INTERNO_ID,
        fondoId: FONDO_ID,
        codigoDocumento: "INT-E2E-33",
        tipo: "OTRO",
        nombre: "Informe interno reservado E2E",
        nombreArchivo: "interno-e2e-33.pdf",
        mimeType: "application/pdf",
        tamanoBytes: PDF_BYTES.byteLength,
        version: 1,
        esActual: true,
        ruta: DOC_INTERNO_REL_PATH,
        hashSha256: PDF_HASH,
        visibleParaInversionistas: false,
        subidoPorId: "seed-user-admin",
        subidoPorCorreo: ADMIN_EMAIL,
      },
    ],
  });
}

test.describe("Catálogo de fondos y ficha del fondo (#33)", () => {
  test("redirección sin sesión -> publicación en backoffice -> compuerta de alta -> ficha completa y descarga", async ({
    browser,
    request,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "desktop",
      "El flujo completo se ejecuta una sola vez en desktop con capturas de escritorio y móvil.",
    );
    test.skip(!ADMIN_PWD, "Requiere AUTH_DEV_PASSWORD en .env para ingresar como ADMIN.");
    test.setTimeout(120_000);

    const prisma = new PrismaClient();
    await limpiarDatosE2e(prisma);
    await prepararDatosE2e(prisma);
    const guardarCapturas = fs.existsSync(CAPTURAS_DIR);

    const ctxAnon = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const ctxAdmin = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const ctxPendiente = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const ctxAprobado = await browser.newContext({ viewport: { width: 1280, height: 800 } });

    try {
      // 1. Sin sesión: /fondos y /fondos/[codigo] solo redirigen y NO filtran datos
      const respSinSesion = await request.get(`/fondos/${FONDO_CODIGO}`, { maxRedirects: 0 });
      expect([302, 303, 307, 308]).toContain(respSinSesion.status());
      const location = respSinSesion.headers()["location"] ?? "";
      expect(location).toContain("/ingresar");
      const cuerpoRedirect = await respSinSesion.text();
      expect(cuerpoRedirect).not.toContain("Fondo Andino Renta Fija I");
      expect(cuerpoRedirect).not.toContain("14.5");

      const pageAnon = await ctxAnon.newPage();
      await pageAnon.goto("/fondos");
      await pageAnon.waitForURL(/\/ingresar\?destino=/);
      const textoAnon = await pageAnon.locator("body").innerText();
      expect(textoAnon).not.toContain("Fondo Andino Renta Fija I");
      expect(textoAnon).not.toContain("Fondo Pacífico Inmobiliario II");

      // 2. ADMIN publica la ficha desde /backoffice/fondos/fnd-and-01
      const pageAdmin = await ctxAdmin.newPage();
      await iniciarSesion(pageAdmin, ADMIN_EMAIL, ADMIN_PWD);
      await pageAdmin.waitForURL(/\/(backoffice|segundo-factor)/, { timeout: 15_000 });
      if (pageAdmin.url().includes("/segundo-factor")) {
        const seed = DEV_TOTP_SEED_RAW.trim().toUpperCase().replace(/\s+/g, "");
        if (!seed) {
          throw new Error("Falta AUTH_DEV_TOTP_SEED en .env para completar 2FA de ADMIN.");
        }
        await pageAdmin.getByLabel("Código de verificación").fill(generarCodigoTotp(seed));
        await pageAdmin.getByRole("button", { name: "Verificar y continuar" }).click();
        await expect(pageAdmin).toHaveURL(/\/backoffice$/, { timeout: 15_000 });
      }

      await pageAdmin.goto(`/backoffice/fondos/${FONDO_ID}`);
      await pageAdmin.getByRole("tab", { name: "Ficha pública" }).click();
      await pageAdmin.locator("#fp-publicado").check();
      await pageAdmin
        .locator("#fp-resumen")
        .fill("Cartera de préstamos empresariales en soles respaldada por garantías reales.");
      await pageAdmin
        .locator("#fp-tesis")
        .fill(
          "El fondo financia capital de trabajo y expansión de empresas formales peruanas con flujos verificables y evaluación de comité de inversiones.",
        );
      await pageAdmin
        .locator("#fp-estructura")
        .fill(
          "Partícipes suscriben cuotas en soles mediante transferencia a la cuenta bancaria del fondo.\nLockbridge Capital estructura, evalúa en comité y supervisa cada operación.\nLos proyectos cuentan con garantías reales inscritas y tasación vigente.\nLos abonos se transfieren periódicamente a la cuenta bancaria registrada por cada partícipe.",
        );
      await pageAdmin
        .locator("#fp-track-record")
        .fill(
          "Renta Empresarial 2024 cerró en plazo con cumplimiento total de su cronograma de pagos.",
        );
      await pageAdmin.locator("#fp-monto-minimo").fill("25000");
      await pageAdmin.locator("#fp-rentabilidad").fill("14.50");
      await pageAdmin.locator("#fp-plazo").fill("36");
      await pageAdmin.locator("#fp-frecuencia").selectOption("Trimestral");

      await pageAdmin.getByRole("button", { name: "Agregar pregunta" }).click();
      await pageAdmin
        .locator("#fp-faq-q-0")
        .fill("¿Dónde se depositan los aportes y cómo recibo los abonos?");
      await pageAdmin
        .locator("#fp-faq-a-0")
        .fill(
          "La plataforma no recibe ni guarda dinero. Los aportes van a la cuenta bancaria del fondo y los abonos se pagan a la cuenta registrada por cada partícipe.",
        );

      await pageAdmin.getByRole("button", { name: "Guardar ficha pública" }).click();
      await expect(pageAdmin.getByText("Publicado en catálogo")).toBeVisible({ timeout: 10_000 });

      // 3. Inversionista SIN alta aprobada: ve resumen en tarjetas y aviso en ficha (sin operaciones/garantías/docs)
      const pagePendiente = await ctxPendiente.newPage();
      await iniciarSesion(pagePendiente, INV_PENDIENTE_EMAIL, INV_PWD);
      await pagePendiente.waitForURL(/\/inversionista/);

      await pagePendiente.goto("/fondos");
      await pagePendiente.waitForURL(/\/inversionista\/nuevas-inversiones/);
      await expect(pagePendiente.getByText("Fondo Andino Renta Fija I")).toBeVisible();

      await pagePendiente.getByRole("link", { name: "Ver detalle" }).first().click();
      await pagePendiente.waitForURL(
        new RegExp(`/inversionista/nuevas-inversiones/${FONDO_CODIGO}`),
      );
      await expect(
        pagePendiente.getByRole("heading", {
          name: "Completa tu alta para consultar la ficha completa",
        }),
      ).toBeVisible();
      await expect(pagePendiente.locator('a[href="/inversionista/identidad"]')).toBeVisible();
      await expect(
        pagePendiente.locator('a[href="/inversionista/mis-datos"]').first(),
      ).toBeVisible();

      const textoPendiente = await pagePendiente.locator("body").innerText();
      expect(textoPendiente).not.toContain("Textil Valle Sur SAC");
      expect(textoPendiente).not.toContain("Hipoteca inmueble industrial Ate");
      expect(textoPendiente).not.toContain("Reglamento de participación FND-AND-01");
      expect(textoPendiente).not.toContain("Informe interno reservado E2E");
      expect(textoPendiente).not.toContain("Simulador de retorno objetivo");
      expect(textoPendiente).not.toContain("Composición del fondo");

      await verificarSinDesbordeHorizontal(pagePendiente);
      if (guardarCapturas) {
        await pagePendiente.screenshot({
          path: path.join(CAPTURAS_DIR, "issue-33-alta-pendiente-escritorio.png"),
          fullPage: true,
        });
      }

      await pagePendiente.setViewportSize({ width: 390, height: 844 });
      await verificarSinDesbordeHorizontal(pagePendiente);
      if (guardarCapturas) {
        await pagePendiente.screenshot({
          path: path.join(CAPTURAS_DIR, "issue-33-alta-pendiente-movil.png"),
          fullPage: true,
        });
      }

      // 4. Inversionista CON alta aprobada: ve catálogo, ficha completa, torta SVG, simulador, garantías, cronograma y docs
      const pageAprobado = await ctxAprobado.newPage();
      await iniciarSesion(pageAprobado, INV_APROBADO_EMAIL, INV_PWD);
      await pageAprobado.waitForURL(/\/inversionista/);

      await pageAprobado.getByRole("link", { name: "Nuevas inversiones" }).click();
      await pageAprobado.waitForURL(/\/inversionista\/nuevas-inversiones/);
      await expect(pageAprobado.getByText("Fondo Andino Renta Fija I")).toBeVisible();
      await expect(pageAprobado.getByText("Fondo Pacífico Inmobiliario II")).toBeVisible();

      await verificarSinDesbordeHorizontal(pageAprobado);
      if (guardarCapturas) {
        await pageAprobado.screenshot({
          path: path.join(CAPTURAS_DIR, "issue-33-catalogo-escritorio.png"),
          fullPage: true,
        });
      }

      await pageAprobado.setViewportSize({ width: 390, height: 844 });
      await verificarSinDesbordeHorizontal(pageAprobado);
      if (guardarCapturas) {
        await pageAprobado.screenshot({
          path: path.join(CAPTURAS_DIR, "issue-33-catalogo-movil.png"),
          fullPage: true,
        });
      }

      await pageAprobado.setViewportSize({ width: 1280, height: 800 });
      await pageAprobado.goto(`/inversionista/nuevas-inversiones/${FONDO_CODIGO}`);
      await expect(pageAprobado.locator("svg.lb-cat-pie-svg")).toBeVisible();
      await expect(pageAprobado.getByText("100.00 %")).toBeVisible();
      await expect(pageAprobado.getByText("Textil Valle Sur SAC")).toBeVisible();
      await expect(pageAprobado.getByText("Hipoteca inmueble industrial Ate")).toBeVisible();
      await expect(pageAprobado.getByText("Reglamento de participación FND-AND-01")).toBeVisible();
      await expect(
        pageAprobado.getByText("Las rentabilidades pasadas no garantizan resultados futuros."),
      ).toBeVisible();
      await expect(
        pageAprobado.getByText(
          "Cálculo referencial basado en rentabilidad objetivo. No constituye promesa ni garantía de rendimiento.",
        ),
      ).toBeVisible();

      const textoAprobado = await pageAprobado.locator("body").innerText();
      expect(textoAprobado).not.toContain("Informe interno reservado E2E");
      expect(textoAprobado).not.toContain("fondos privados");
      expect(textoAprobado).not.toContain("sin riesgo");

      // Simulador interactivo: probar validación y cronograma referencial
      await pageAprobado.locator("#simulador-monto").fill("1000");
      await expect(pageAprobado.locator("#simulador-error")).toContainText("monto mínimo");
      await pageAprobado.getByRole("button", { name: "S/ 50,000" }).click();
      await pageAprobado.getByRole("button", { name: /Ver cronograma referencial/i }).click();
      await expect(pageAprobado.getByRole("cell", { name: "Mes 3", exact: true })).toBeVisible();

      // Descarga segura de documento visible con headers correctos
      const respDoc = await pageAprobado.request.get(
        `/inversionista/nuevas-inversiones/${FONDO_CODIGO}/documentos/${DOC_VISIBLE_ID}/descargar`,
      );
      expect(respDoc.status()).toBe(200);
      expect(respDoc.headers()["x-content-type-options"]).toBe("nosniff");
      expect(respDoc.headers()["cache-control"]).toBe("private, no-store");

      await verificarSinDesbordeHorizontal(pageAprobado);
      if (guardarCapturas) {
        await pageAprobado.screenshot({
          path: path.join(CAPTURAS_DIR, "issue-33-ficha-escritorio.png"),
          fullPage: true,
        });
      }

      await pageAprobado.setViewportSize({ width: 390, height: 844 });
      await verificarSinDesbordeHorizontal(pageAprobado);
      if (guardarCapturas) {
        await pageAprobado.screenshot({
          path: path.join(CAPTURAS_DIR, "issue-33-ficha-movil.png"),
          fullPage: true,
        });
      }

      // Verificar AuditLog de publicación y descarga
      const logs = await prisma.auditLog.findMany({
        where: {
          action: { in: ["FICHA_PUBLICA_PUBLICADA", "CATALOGO_DOCUMENTO_DESCARGADO"] },
        },
      });
      const acciones = new Set(logs.map((l) => l.action));
      expect(acciones.has("FICHA_PUBLICA_PUBLICADA")).toBe(true);
      expect(acciones.has("CATALOGO_DOCUMENTO_DESCARGADO")).toBe(true);
    } finally {
      await ctxAnon.close();
      await ctxAdmin.close();
      await ctxPendiente.close();
      await ctxAprobado.close();
      await limpiarDatosE2e(prisma);
      await prisma.$disconnect();
    }
  });
});
