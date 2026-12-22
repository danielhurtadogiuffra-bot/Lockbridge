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
    if (!linea || linea.startsWith("#")) continue;
    const separador = linea.indexOf("=");
    if (separador === -1) continue;
    const clave = linea.slice(0, separador).trim();
    if (!clave || process.env[clave] !== undefined) continue;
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
const OP_PRUEBA = "opr-001";
const FONDO_PRUEBA = "fnd-and-01";
const FONDO_AJENO = "fnd-pac-02";

async function limpiarDatosSupervisionPrueba(prisma: PrismaClient) {
  await prisma.alertaSupervision.deleteMany({ where: { operacionId: OP_PRUEBA } });
  await prisma.comentarioSupervision.deleteMany({ where: { operacionId: OP_PRUEBA } });
  const reportes = await prisma.reporteOriginador.findMany({
    where: { operacionId: OP_PRUEBA },
    select: { documentoId: true },
  });
  await prisma.reporteOriginador.deleteMany({ where: { operacionId: OP_PRUEBA } });
  const docIds = reportes.map((r) => r.documentoId).filter((id): id is string => Boolean(id));
  if (docIds.length > 0) {
    await prisma.documento.deleteMany({ where: { id: { in: docIds } } });
  }
  await prisma.garantia.deleteMany({ where: { operacionId: OP_PRUEBA } });
  await prisma.cuotaProyecto.deleteMany({ where: { operacionId: OP_PRUEBA } });
  await prisma.configuracionSupervisionFondo.deleteMany({ where: { fondoId: FONDO_PRUEBA } });
}

async function ingresarCon2FA(page: Page, email: string) {
  await page.context().clearCookies();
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
    `Desborde horizontal en ${nombre}: scrollWidth=${info.scrollWidth} innerWidth=${info.innerWidth} offenders=${info.offenders.join(", ")}`,
  ).toBe(true);
}

async function guardarCaptura(page: Page, nombreArchivo: string) {
  if (!CAPTURAS_DIR) return;
  fs.mkdirSync(CAPTURAS_DIR, { recursive: true });
  await page.screenshot({
    path: path.join(CAPTURAS_DIR, nombreArchivo),
    fullPage: true,
  });
}

test.describe
  .serial("Supervisión por proyecto: cronograma, garantías, LTV y alertas (Issue #26)", () => {
  const prisma = new PrismaClient();

  test.beforeAll(async () => {
    await limpiarDatosSupervisionPrueba(prisma);
  });

  test.afterAll(async () => {
    await limpiarDatosSupervisionPrueba(prisma);
    await prisma.$disconnect();
  });

  test("escritorio: BACKOFFICE configura umbrales, INVERSIONES opera proyecto, alertas automáticas y capturas", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "Solo se ejecuta en perfil escritorio");

    // 1. BACKOFFICE entra por /backoffice/supervision y edita umbrales LTV del fondo asignado
    await ingresarCon2FA(page, "backoffice@ejemplo.pe");
    await page.getByRole("link", { name: "Supervisión" }).click();
    await expect(page).toHaveURL(/\/backoffice\/supervision/);
    await expect(page.getByRole("heading", { name: "Supervisión por proyecto" })).toBeVisible();
    await expect(page.getByText("Colocado")).toBeVisible();
    await expect(page.getByText("Caja del fondo")).toBeVisible();
    await expect(page.getByText("Rentabilidad objetivo / TIR")).toBeVisible();
    await expect(page.getByText("Próximo pago a partícipes")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Proyectos del fondo" })).toBeVisible();
    await verificarSinDesborde(page, "backoffice-resumen-escritorio");
    await guardarCaptura(page, "issue-26-resumen-escritorio.png");

    // BACKOFFICE no asignado a fnd-pac-02 no puede verlo
    await page.goto(`/backoffice/supervision?fondo=${FONDO_AJENO}`);
    await expect(page).toHaveURL(/\/acceso-denegado/);

    // Vuelve a su fondo asignado y cambia umbrales LTV a 62 % / 72 %
    await page.goto(`/backoffice/supervision?fondo=${FONDO_PRUEBA}`);
    await page.getByLabel("Umbral de alerta (%)").fill("62.00");
    await page.getByLabel("Tope máximo (%)").fill("72.00");
    await page.getByRole("button", { name: "Guardar umbrales" }).click();
    await expect(page.getByText(/Umbrales de LTV actualizados/)).toBeVisible();

    // 2. INVERSIONES entra por /equipo/supervision, verifica que el placeholder desapareció y umbrales son solo lectura
    await ingresarCon2FA(page, "inversiones@ejemplo.pe");
    await expect(page.getByText("Supervisión y tesorería")).toHaveCount(0);
    await page.getByRole("link", { name: "Supervisión" }).click();
    await expect(page).toHaveURL(/\/equipo\/supervision/);
    await expect(page.getByText("Solo lectura")).toBeVisible();
    await expect(page.getByRole("button", { name: "Guardar umbrales" })).toHaveCount(0);

    // Abre proyecto opr-001
    await page
      .locator(".lb-sp-rail")
      .getByRole("link", { name: /Capital de trabajo Textil Valle Sur/ })
      .click();
    await expect(page).toHaveURL(new RegExp(`operacion=${OP_PRUEBA}`));
    await expect(
      page.getByRole("heading", { name: "Capital de trabajo Textil Valle Sur" }),
    ).toBeVisible();

    // 3. Cronograma: agrega cuota atrasada y cuota que se paga
    await page.getByRole("tab", { name: "Cronograma de pagos" }).click();
    await page.getByLabel("Número de cuota").fill("1");
    await page.getByLabel("Fecha de vencimiento").fill("2026-12-01");
    await page.getByLabel(/Capital \(PEN\)/).fill("150000.00");
    await page.getByLabel(/Interés \(PEN\)/).fill("18000.00");
    await page.getByRole("button", { name: "Agregar cuota" }).click();
    await expect(page.getByText("Cuota agregada al cronograma de pagos.")).toBeVisible();
    await expect(
      page.locator("tr", { hasText: "Cuota 1" }).getByText(/días de atraso/),
    ).toBeVisible();

    await page.getByLabel("Número de cuota").fill("2");
    await page.getByLabel("Fecha de vencimiento").fill("2026-12-05");
    await page.getByLabel(/Capital \(PEN\)/).fill("100000.00");
    await page.getByLabel(/Interés \(PEN\)/).fill("12000.00");
    await page.getByRole("button", { name: "Agregar cuota" }).click();
    await expect(page.getByRole("cell", { name: "Cuota 2", exact: true })).toBeVisible();

    // Registra pago recibido de la cuota 2 (saldo baja de 1,200,000 a 1,100,000)
    await page
      .locator("tr", { hasText: "Cuota 2" })
      .getByRole("button", { name: "Registrar pago recibido" })
      .click();
    await page.getByLabel("Fecha de pago").fill("2026-12-15");
    await page.getByLabel(/Referencia bancaria/).fill("OP-PRUEBA-26");
    await page.getByRole("button", { name: "Confirmar pago recibido" }).click();
    await expect(page.getByText("Pago recibido registrado para la cuota 2.")).toBeVisible();

    // 4. Garantías y LTV: registra garantía con tasación 1,650,000 (1,100,000 / 1,650,000 = 66.67 % > 62 %)
    // y póliza por vencer en 12 días
    const fechaEn12Dias = new Date(Date.now() + 12 * 86_400_000).toISOString().slice(0, 10);
    await page.getByRole("tab", { name: "Garantías y LTV" }).click();
    await page.getByLabel("Título").fill("Hipoteca 1er rango planta sur");
    await page.getByLabel("Detalle").fill("Partida registral 12345678, Lima");
    await page.getByLabel(/Tasación vigente/).fill("1650000.00");
    await page.getByLabel(/Fecha de tasación/).fill("2026-10-15");
    await page.getByLabel(/Vence o renueva póliza/).fill(fechaEn12Dias);
    await page.getByRole("button", { name: "Registrar garantía" }).click();
    await expect(page.getByText("Garantía registrada. LTV actualizado.")).toBeVisible();
    await expect(page.locator(".lb-sp-ltv-value")).toHaveText("66.67 %");
    await expect(page.getByText("Sobre alerta")).toBeVisible();
    await verificarSinDesborde(page, "proyecto-garantias-escritorio");
    await guardarCaptura(page, "issue-26-proyecto-escritorio.png");

    // 5. Reportes del originador: sube PDF interno (visibleParaInversionistas: false) y lo aprueba
    await page.getByRole("tab", { name: "Reportes del originador" }).click();
    await page.getByLabel("Nombre del reporte").fill("Estados financieros noviembre");
    await page.getByLabel(/Archivo \(opcional/).setInputFiles({
      name: "eeff-noviembre.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4 Reporte ficticio de supervisión"),
    });
    await page.getByRole("button", { name: "Registrar reporte" }).click();
    await expect(
      page.getByText("Reporte registrado como documento interno (no visible para inversionistas)."),
    ).toBeVisible();

    const docCreado = await prisma.documento.findFirst({
      where: { nombreArchivo: "eeff-noviembre.pdf" },
      orderBy: { createdAt: "desc" },
    });
    expect(docCreado?.visibleParaInversionistas).toBe(false);

    await page
      .locator("tr", { hasText: "Estados financieros noviembre" })
      .getByRole("button", { name: "Revisar" })
      .click();
    await page.getByLabel("Estado de revisión").selectOption("APROBADO");
    await page.getByRole("button", { name: "Guardar revisión" }).click();
    await expect(page.getByText("Revisión del reporte actualizada.")).toBeVisible();

    // 6. Seguimiento: comentario mensual marcado como hecho relevante publicable
    await page.getByRole("tab", { name: "Seguimiento" }).click();
    await page
      .getByLabel("Comentario de supervisión")
      .fill("Cuota 1 vencida. Se coordinó plan de regularización y la garantía sigue vigente.");
    await page.getByLabel(/Marcar como hecho relevante publicable/).check();
    await page.getByLabel(/Título del hecho relevante/).fill("Seguimiento de cobranza cuota 1");
    await page.getByRole("button", { name: "Guardar comentario" }).click();
    await expect(
      page.getByText("Comentario registrado y hecho relevante marcado como publicable."),
    ).toBeVisible();
    await expect(
      page.locator(".lb-sp-comment-item").getByText("Hecho relevante publicable"),
    ).toBeVisible();

    // 7. Alertas automáticas: verifica las alertas activas, captura y marca una como atendida
    await page.getByRole("link", { name: /Alertas de supervisión/ }).click();
    await expect(page).toHaveURL(/vista=alertas/);
    await expect(page.getByRole("heading", { name: "Alertas de supervisión" })).toBeVisible();
    await expect(page.getByText(/Cuota 1 con/).first()).toBeVisible();
    await expect(page.getByText(/LTV en 66.67 %/).first()).toBeVisible();
    await expect(page.getByText(/Póliza o renovación/).first()).toBeVisible();
    await verificarSinDesborde(page, "alertas-escritorio");
    await guardarCaptura(page, "issue-26-alertas-escritorio.png");

    await page
      .locator("tr", { hasText: "Póliza o renovación" })
      .getByRole("button", { name: "Marcar atendida" })
      .click();
    await expect(page.getByText("Alerta marcada como atendida.")).toBeVisible();
  });

  test("móvil 390×844: sin desborde horizontal en resumen, proyecto y alertas + capturas", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "Solo se ejecuta en perfil móvil");

    // Prepara datos ficticios realistas para validar tarjetas apiladas en móvil
    await prisma.cuotaProyecto.createMany({
      data: [
        {
          operacionId: OP_PRUEBA,
          numero: 1,
          fechaVencimiento: new Date("2026-12-01T00:00:00.000Z"),
          capital: "150000.00",
          interes: "18000.00",
          moneda: "PEN",
          estado: "ATRASADA",
        },
        {
          operacionId: OP_PRUEBA,
          numero: 2,
          fechaVencimiento: new Date("2026-12-05T00:00:00.000Z"),
          capital: "100000.00",
          interes: "12000.00",
          moneda: "PEN",
          montoPagado: "112000.00",
          pagadoEn: new Date("2026-12-04T00:00:00.000Z"),
          estado: "PAGADA",
        },
      ],
    });
    await prisma.garantia.create({
      data: {
        operacionId: OP_PRUEBA,
        tipo: "HIPOTECA",
        titulo: "Hipoteca 1er rango planta sur",
        detalle: "Partida registral 12345678, Lima",
        moneda: "PEN",
        tasacionVigente: "1600000.00",
        fechaTasacion: new Date("2026-10-15T00:00:00.000Z"),
        vencePolizaORenuevaEn: new Date(Date.now() + 12 * 86_400_000),
        estado: "INSCRITA_SUNARP",
        computaEnLtv: true,
      },
    });

    await ingresarCon2FA(page, "inversiones@ejemplo.pe");
    await page.goto(`/equipo/supervision?fondo=${FONDO_PRUEBA}`);
    await expect(page.getByRole("heading", { name: "Supervisión por proyecto" })).toBeVisible();
    await verificarSinDesborde(page, "resumen-movil");
    await guardarCaptura(page, "issue-26-resumen-movil.png");

    await page.goto(
      `/equipo/supervision?fondo=${FONDO_PRUEBA}&operacion=${OP_PRUEBA}&tab=garantias`,
    );
    await expect(
      page.getByRole("heading", { name: "Capital de trabajo Textil Valle Sur" }),
    ).toBeVisible();
    await verificarSinDesborde(page, "proyecto-garantias-movil");
    await guardarCaptura(page, "issue-26-proyecto-movil.png");

    await page.getByRole("tab", { name: "Cronograma de pagos" }).click();
    await verificarSinDesborde(page, "proyecto-cronograma-movil");

    await page.getByRole("tab", { name: "Reportes del originador" }).click();
    await verificarSinDesborde(page, "proyecto-reportes-movil");

    await page.goto(`/equipo/supervision?vista=alertas&fondo=${FONDO_PRUEBA}`);
    await expect(page.getByRole("heading", { name: "Alertas de supervisión" })).toBeVisible();
    await verificarSinDesborde(page, "alertas-movil");
    await guardarCaptura(page, "issue-26-alertas-movil.png");
  });
});
