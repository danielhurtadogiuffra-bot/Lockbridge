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
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 1,
  );
  expect(overflow, `Desborde horizontal detectado en ${nombre}`).toBe(false);
}

test.describe.serial("Comité de inversiones (Issue #24)", () => {
  test("presentación versionada, reinicio de votos, quórum, votación por mayoría, acta, rechazo y formalización", async ({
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
    const opAprobarId = `e2e-cm-apr-${sufijo}`;
    const opRechazarId = `e2e-cm-rej-${sufijo}`;
    const userCom2Id = `e2e-cm-u2-${sufijo}`;
    const userCom3Id = `e2e-cm-u3-${sufijo}`;
    const docIdsCreados: string[] = [];
    const sesionIdsCreados: string[] = [];

    try {
      const baseComite = await prisma.user.findUniqueOrThrow({
        where: { email: "comite@ejemplo.pe" },
        include: { accounts: true, twoFactors: true },
      });
      const baseCred = baseComite.accounts.find((a) => a.providerId === "credential");
      const baseTf = baseComite.twoFactors[0];
      if (!baseCred?.password || !baseTf) {
        throw new Error("El usuario seed comite@ejemplo.pe no tiene credenciales o 2FA.");
      }

      for (const [id, email, name] of [
        [userCom2Id, `comite2-${sufijo}@ejemplo.pe`, "Elena Ríos E2E"],
        [userCom3Id, `comite3-${sufijo}@ejemplo.pe`, "Martín Cáceres E2E"],
      ] as const) {
        await prisma.user.create({
          data: {
            id,
            email,
            name,
            rol: "COMITE",
            emailVerified: true,
            twoFactorEnabled: true,
          },
        });
        await prisma.account.create({
          data: {
            id: `${id}-cred`,
            accountId: id,
            providerId: "credential",
            userId: id,
            password: baseCred.password,
          },
        });
        await prisma.twoFactor.create({
          data: {
            id: `${id}-tf`,
            userId: id,
            secret: baseTf.secret,
            backupCodes: baseTf.backupCodes,
            verified: true,
          },
        });
        await prisma.asignacionFondo.create({
          data: {
            usuarioId: id,
            fondoId: "fnd-and-01",
            rol: "COMITE",
          },
        });
      }

      await prisma.operacion.create({
        data: {
          id: opAprobarId,
          fondoId: "fnd-and-01",
          nombre: "Torre Comité E2E",
          tipo: "TITULIZACION_VARIABLE_CASCADA",
          monto: new Prisma.Decimal("2500000.00"),
          moneda: "USD",
          estado: "EN_COMITE",
          etapa: "COMITE",
          proximaAccion: "Subir presentación a comité",
        },
      });
      await prisma.operacion.create({
        data: {
          id: opRechazarId,
          fondoId: "fnd-and-01",
          nombre: "Mutuo Rechazo E2E",
          tipo: "PRESTAMO",
          monto: new Prisma.Decimal("600000.00"),
          moneda: "PEN",
          estado: "EN_COMITE",
          etapa: "COMITE",
          proximaAccion: "Subir presentación a comité",
        },
      });

      // 1. INVERSIONES abre /equipo/comite desde el menú lateral y valida bloqueo sin presentación
      await ingresarCon2FA(page, "inversiones@ejemplo.pe");
      await page.getByRole("link", { name: "Comités" }).click();
      await expect(page).toHaveURL(/\/equipo\/comite/, { timeout: 15000 });
      await expect(page.getByRole("heading", { name: "Sesiones de comité" })).toBeVisible();

      await page.setViewportSize({ width: 1280, height: 800 });
      await verificarSinDesborde(page, "comite-sesiones-escritorio");
      if (CAPTURAS_DIR) {
        fs.mkdirSync(CAPTURAS_DIR, { recursive: true });
        await page.screenshot({
          path: path.join(CAPTURAS_DIR, "issue-24-sesiones-escritorio.png"),
          fullPage: true,
        });
      }
      await page.setViewportSize({ width: 390, height: 844 });
      await verificarSinDesborde(page, "comite-sesiones-movil");
      if (CAPTURAS_DIR) {
        await page.screenshot({
          path: path.join(CAPTURAS_DIR, "issue-24-sesiones-movil.png"),
          fullPage: true,
        });
      }
      await page.setViewportSize({ width: 1280, height: 800 });

      // Verificar que operación sin presentación aparece deshabilitada en la agenda
      await page.getByRole("button", { name: "Programar sesión" }).click();
      await page.locator("#ses-fondo").selectOption("fnd-and-01");
      const filaSinPres = page.locator("label", { hasText: "Torre Comité E2E" });
      await expect(filaSinPres).toContainText("Sin presentación (no convocable)");
      await expect(filaSinPres.locator('input[type="checkbox"]')).toBeDisabled();

      // 2. Ir a pestaña Comité de Torre Comité E2E y subir v1 PPTX
      await page.goto(`/equipo/operaciones/${opAprobarId}?tab=comite`);
      await expect(
        page.getByRole("heading", { name: /Presentación a comité · Torre Comité E2E/ }),
      ).toBeVisible();
      await expect(
        page.getByText("Sin presentación no se puede convocar la votación."),
      ).toBeVisible();

      // Probar que evaluación (documento general) rechaza .html
      const htmlGeneralRes = await page.request.post(
        `/equipo/api/operaciones/${opAprobarId}/evaluacion/archivos`,
        {
          multipart: {
            categoria: "Otros",
            archivo: {
              name: "invalido.html",
              mimeType: "text/html",
              buffer: Buffer.from("<html><body>No permitido</body></html>"),
            },
          },
        },
      );
      expect(htmlGeneralRes.status()).toBe(415);

      await page.getByLabel(/Subir presentación a comité/).setInputFiles({
        name: "torre-comite-v1.pptx",
        mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        buffer: Buffer.from("PK\x03\x04pptx-ficticio-v1"),
      });
      await page.getByRole("button", { name: "Subir presentación", exact: true }).click();
      await expect(page.getByText("Presentación v1 cargada correctamente.")).toBeVisible({
        timeout: 15000,
      });

      // Subir presentación PDF para Mutuo Rechazo E2E
      await page.goto(`/equipo/operaciones/${opRechazarId}?tab=comite`);
      await page.getByLabel(/Subir presentación a comité/).setInputFiles({
        name: "mutuo-rechazo-v1.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from("%PDF-1.4 mutuo rechazo ficticio"),
      });
      await page.getByRole("button", { name: "Subir presentación", exact: true }).click();
      await expect(page.getByText("Presentación v1 cargada correctamente.")).toBeVisible({
        timeout: 15000,
      });

      // 3. Crear sesión con ambas operaciones y confirmar quórum (2 de 3)
      await page.goto("/equipo/comite");
      await page.getByRole("button", { name: "Programar sesión" }).click();
      await page.locator("#ses-fondo").selectOption("fnd-and-01");
      await page.getByLabel("Título de la sesión").fill("Sesión ordinaria E2E");
      await page.locator("label", { hasText: "Torre Comité E2E" }).click();
      await page.locator("label", { hasText: "Mutuo Rechazo E2E" }).click();
      await page.getByRole("button", { name: "Crear sesión" }).click();
      await expect(page.getByText("Sesión de comité programada correctamente.")).toBeVisible({
        timeout: 15000,
      });

      const sesionCard = page.locator("article", { hasText: "Sesión ordinaria E2E" });
      await sesionCard.getByRole("button", { name: "Confirmar quórum" }).click();
      await sesionCard.locator("label", { hasText: "Jorge Salazar" }).click();
      await sesionCard.locator("label", { hasText: "Elena Ríos E2E" }).click();
      await sesionCard.getByRole("button", { name: "Guardar quórum" }).click();
      await expect(sesionCard.getByText("Quórum confirmado")).toBeVisible({ timeout: 15000 });

      const sesionDb = await prisma.sesionComite.findFirst({
        where: { titulo: "Sesión ordinaria E2E" },
        select: { id: true },
      });
      if (sesionDb) sesionIdsCreados.push(sesionDb.id);

      // INVERSIONES no puede votar (403)
      const votoInv = await page.request.post(
        `/equipo/comite/api/operaciones/${opAprobarId}/votos`,
        { data: { decision: "APROBAR" } },
      );
      expect(votoInv.status()).toBe(403);

      // Captura de pestaña Comité lista para votación
      await page.goto(`/equipo/operaciones/${opAprobarId}?tab=comite`);
      await expect(page.getByRole("heading", { name: /Votación · 0 de 3 votos/ })).toBeVisible();
      await page.setViewportSize({ width: 1280, height: 800 });
      await verificarSinDesborde(page, "comite-tab-escritorio");
      if (CAPTURAS_DIR) {
        await page.screenshot({
          path: path.join(CAPTURAS_DIR, "issue-24-tab-comite-escritorio.png"),
          fullPage: true,
        });
      }
      await page.setViewportSize({ width: 390, height: 844 });
      await verificarSinDesborde(page, "comite-tab-movil");
      if (CAPTURAS_DIR) {
        await page.screenshot({
          path: path.join(CAPTURAS_DIR, "issue-24-tab-comite-movil.png"),
          fullPage: true,
        });
      }
      await page.setViewportSize({ width: 1280, height: 800 });

      await page.goto("/salir");
      await expect(page).toHaveURL(/\/ingresar$/, { timeout: 15000 });

      // 4. Jorge (COMITE) vota en v1
      await ingresarCon2FA(page, "comite@ejemplo.pe");
      await page.goto(`/equipo/operaciones/${opAprobarId}?tab=comite`);
      await page.getByRole("button", { name: "Aprobar", exact: true }).click();
      await expect(page.getByRole("heading", { name: /Votación · 1 de 3 votos/ })).toBeVisible({
        timeout: 15000,
      });
      await page.goto("/salir");
      await expect(page).toHaveURL(/\/ingresar$/, { timeout: 15000 });

      // 5. INVERSIONES sube v2 en HTML -> reinicia los votos y verifica headers CSP sandbox
      await ingresarCon2FA(page, "inversiones@ejemplo.pe");
      await page.goto(`/equipo/operaciones/${opAprobarId}?tab=comite`);
      await page.getByLabel(/Subir nueva versión/).setInputFiles({
        name: "torre-comite-v2.html",
        mimeType: "text/html",
        buffer: Buffer.from("<!doctype html><html><body><h1>Presentación v2</h1></body></html>"),
      });
      await page.getByLabel(/Notas de la versión/).fill("Actualización de tasación.");
      await page.getByRole("button", { name: "Subir nueva versión", exact: true }).click();
      await expect(page.getByText(/Los votos de la versión anterior se reiniciaron/)).toBeVisible({
        timeout: 15000,
      });
      await expect(page.getByRole("heading", { name: /Votación · 0 de 3 votos/ })).toBeVisible();

      const presDocs = await prisma.presentacionComite.findMany({
        where: { operacionId: opAprobarId },
        orderBy: { version: "asc" },
        select: { documentoId: true, version: true },
      });
      const presRechazo = await prisma.presentacionComite.findMany({
        where: { operacionId: opRechazarId },
        select: { documentoId: true },
      });
      docIdsCreados.push(
        ...presDocs.map((p) => p.documentoId),
        ...presRechazo.map((p) => p.documentoId),
      );
      const docV2Id = presDocs.find((p) => p.version === 2)!.documentoId;
      const dlHtml = await page.request.get(`/equipo/comite/api/documentos/${docV2Id}/descargar`);
      expect(dlHtml.status()).toBe(200);
      expect(dlHtml.headers()["content-disposition"]).toContain("attachment;");
      expect(dlHtml.headers()["x-content-type-options"]).toBe("nosniff");
      expect(dlHtml.headers()["content-security-policy"]).toBe("sandbox");

      await page.goto("/salir");
      await expect(page).toHaveURL(/\/ingresar$/, { timeout: 15000 });

      // 6. Jorge vota Aprobar con condiciones en v2 y Rechazar en Mutuo Rechazo E2E
      await ingresarCon2FA(page, "comite@ejemplo.pe");
      await page.goto(`/equipo/operaciones/${opAprobarId}?tab=comite`);
      await page.getByRole("button", { name: "Aprobar con condiciones" }).click();
      await page
        .getByLabel("Condición obligatoria para la aprobación")
        .fill("Tasación actualizada antes del desembolso.");
      await page.getByRole("button", { name: "Confirmar aprobación con condiciones" }).click();
      await expect(page.getByRole("heading", { name: /Votación · 1 de 3 votos/ })).toBeVisible({
        timeout: 15000,
      });

      await page.goto(`/equipo/operaciones/${opRechazarId}?tab=comite`);
      await page.getByRole("button", { name: "Rechazar" }).click();
      await expect(page.getByRole("heading", { name: /Votación · 1 de 3 votos/ })).toBeVisible({
        timeout: 15000,
      });

      await page.goto("/salir");
      await expect(page).toHaveURL(/\/ingresar$/, { timeout: 15000 });

      // 7. Elena (COMITE 2) da mayoría de aprobación con condiciones y mayoría de rechazo
      await ingresarCon2FA(page, `comite2-${sufijo}@ejemplo.pe`);
      await page.goto(`/equipo/operaciones/${opAprobarId}?tab=comite`);
      await page.getByRole("button", { name: "Aprobar", exact: true }).click();
      await expect(page.getByText(/Aprobado con condiciones por mayoría/)).toBeVisible({
        timeout: 15000,
      });
      await expect(
        page.getByText(/Tasación actualizada antes del desembolso/).first(),
      ).toBeVisible();

      await page.setViewportSize({ width: 1280, height: 800 });
      await verificarSinDesborde(page, "comite-acta-escritorio");
      if (CAPTURAS_DIR) {
        await page.screenshot({
          path: path.join(CAPTURAS_DIR, "issue-24-acta-aprobada-escritorio.png"),
          fullPage: true,
        });
      }
      await page.setViewportSize({ width: 390, height: 844 });
      await verificarSinDesborde(page, "comite-acta-movil");
      if (CAPTURAS_DIR) {
        await page.screenshot({
          path: path.join(CAPTURAS_DIR, "issue-24-acta-aprobada-movil.png"),
          fullPage: true,
        });
      }
      await page.setViewportSize({ width: 1280, height: 800 });

      // Descargar acta HTML con attachment + nosniff + sandbox
      const actaApr = await prisma.actaComite.findFirstOrThrow({
        where: { operacionId: opAprobarId, esVigente: true },
      });
      const dlActa = await page.request.get(`/equipo/comite/api/actas/${actaApr.id}/descargar`);
      expect(dlActa.status()).toBe(200);
      expect(dlActa.headers()["content-disposition"]).toContain("attachment;");
      expect(dlActa.headers()["x-content-type-options"]).toBe("nosniff");
      expect(dlActa.headers()["content-security-policy"]).toBe("sandbox");
      const actaText = await dlActa.text();
      expect(actaText).toContain("Tasación actualizada antes del desembolso.");
      expect(actaText).toContain("v2");

      // Rechazar segunda operación por mayoría
      await page.goto(`/equipo/operaciones/${opRechazarId}?tab=comite`);
      await page.getByRole("button", { name: "Rechazar" }).click();
      await expect(page.getByText("Operación cerrada · rechazada por el comité")).toBeVisible({
        timeout: 15000,
      });

      await page.goto("/salir");
      await expect(page).toHaveURL(/\/ingresar$/, { timeout: 15000 });

      // 8. INVERSIONES pasa la aprobada a formalización y confirma que la rechazada está cerrada
      await ingresarCon2FA(page, "inversiones@ejemplo.pe");
      const rejFormalizar = await page.request.post(
        `/equipo/comite/api/operaciones/${opRechazarId}/pasar-formalizacion`,
      );
      expect(rejFormalizar.status()).toBe(409);

      await page.goto(`/equipo/operaciones/${opAprobarId}?tab=comite`);
      await page.getByRole("button", { name: "Pasar a formalización" }).click();
      await expect(page.getByText("En formalización", { exact: true })).toBeVisible({
        timeout: 15000,
      });

      const opFinal = await prisma.operacion.findUniqueOrThrow({ where: { id: opAprobarId } });
      expect(opFinal.etapa).toBe("FORMALIZACION");

      // 9. Verificar registros AuditLog
      const logs = await prisma.auditLog.findMany({
        where: { createdAt: { gte: inicioPrueba } },
        select: { action: true },
      });
      const acciones = logs.map((l) => l.action);
      expect(acciones).toContain("COMITE_PRESENTACION_SUBIDA");
      expect(acciones).toContain("COMITE_VOTOS_REINICIADOS");
      expect(acciones).toContain("COMITE_SESION_CREADA");
      expect(acciones).toContain("COMITE_QUORUM_CONFIRMADO");
      expect(acciones).toContain("COMITE_VOTO_EMITIDO");
      expect(acciones).toContain("COMITE_ACTA_GENERADA");
      expect(acciones).toContain("COMITE_ACTA_DESCARGADA");
      expect(acciones).toContain("OPERACION_RECHAZADA_COMITE");
      expect(acciones).toContain("OPERACION_PASADA_A_FORMALIZACION");
    } finally {
      await prisma.actaComite.deleteMany({
        where: { operacionId: { in: [opAprobarId, opRechazarId] } },
      });
      await prisma.votoComite.deleteMany({
        where: { operacionId: { in: [opAprobarId, opRechazarId] } },
      });
      if (sesionIdsCreados.length > 0) {
        await prisma.sesionComite.deleteMany({ where: { id: { in: sesionIdsCreados } } });
      }
      await prisma.presentacionComite.deleteMany({
        where: { operacionId: { in: [opAprobarId, opRechazarId] } },
      });
      await prisma.operacion.deleteMany({
        where: { id: { in: [opAprobarId, opRechazarId] } },
      });
      if (docIdsCreados.length > 0) {
        await prisma.documento.deleteMany({ where: { id: { in: docIdsCreados } } });
      }
      await prisma.asignacionFondo.deleteMany({
        where: { usuarioId: { in: [userCom2Id, userCom3Id] } },
      });
      await prisma.twoFactor.deleteMany({
        where: { userId: { in: [userCom2Id, userCom3Id] } },
      });
      await prisma.account.deleteMany({
        where: { userId: { in: [userCom2Id, userCom3Id] } },
      });
      await prisma.session.deleteMany({
        where: { userId: { in: [userCom2Id, userCom3Id] } },
      });
      await prisma.user.deleteMany({
        where: { id: { in: [userCom2Id, userCom3Id] } },
      });
      await prisma.$disconnect();
    }
  });
});
