import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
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

cargarVariablesEnv();

const REGISTRO_EMAIL = "ana.registro.e2e@ejemplo.pe";
const REGISTRO_PWD = "RegistroE2eSegura2026";
const CAPTURAS_DIR =
  process.env.CAPTURAS_ISSUE_31_DIR ??
  "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/e9aee7e2-4ff3-4236-a839-4f0af3e44279";

async function limpiarUsuarioE2e(prisma: PrismaClient): Promise<void> {
  const usuario = await prisma.user.findUnique({
    where: { email: REGISTRO_EMAIL },
    select: { id: true },
  });
  if (usuario) {
    await prisma.verification.deleteMany({
      where: { identifier: `registro-correo:${usuario.id}` },
    });
    await prisma.auditLog.deleteMany({
      where: { OR: [{ actorId: usuario.id }, { actorEmail: REGISTRO_EMAIL }] },
    });
    await prisma.user.delete({ where: { id: usuario.id } });
  }
  await prisma.auditLog.deleteMany({
    where: { actorEmail: REGISTRO_EMAIL },
  });
}

async function verificarSinDesbordeHorizontal(page: Page): Promise<void> {
  const resultado = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(resultado.scrollWidth).toBeLessThanOrEqual(resultado.clientWidth + 1);
}

test.describe("Registro de inversionistas, ficha de cliente y perfil (#31)", () => {
  test("flujo completo en escritorio: registro, verificación SHA-256, login, ficha, perfil, cuenta, sin Participe y AuditLog", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "desktop",
      "El flujo completo corre una sola vez en desktop.",
    );
    test.setTimeout(90_000);

    const prisma = new PrismaClient();
    await limpiarUsuarioE2e(prisma);
    const guardarCapturas = fs.existsSync(CAPTURAS_DIR);

    try {
      // 1. Portada -> Crear cuenta
      await page.goto("/");
      await page.getByRole("link", { name: "Crear cuenta" }).click();
      await expect(page).toHaveURL(/\/registro$/);
      await expect(page.getByRole("heading", { level: 1, name: "Crea tu cuenta" })).toBeVisible();
      await verificarSinDesbordeHorizontal(page);

      if (guardarCapturas) {
        await page.screenshot({
          path: path.join(CAPTURAS_DIR, "issue-31-registro-desktop.png"),
          fullPage: true,
        });
      }

      // 2. Enviar registro público
      await page.locator("#reg-nombres").fill("Ana Lucía");
      await page.locator("#reg-apellidos").fill("Torres Medina");
      await page.locator("#reg-email").fill(REGISTRO_EMAIL);
      await page.locator("#reg-telefono").fill("987654321");
      await page.locator("#reg-password").fill(REGISTRO_PWD);
      await page.locator("#reg-confirmacion").fill(REGISTRO_PWD);
      await page.locator("#reg-privacidad").check();
      await page.getByRole("button", { name: "Crear cuenta" }).click();

      await expect(
        page.getByRole("heading", { level: 1, name: "Revisa tu correo electrónico" }),
      ).toBeVisible({ timeout: 15_000 });

      // 3. Verificar en BD: token guardado SOLO como SHA-256 y NO existe Participe
      const usuarioCreado = await prisma.user.findUnique({
        where: { email: REGISTRO_EMAIL },
        include: { fichaCliente: true },
      });
      expect(usuarioCreado).not.toBeNull();
      expect(usuarioCreado?.emailVerified).toBe(false);
      expect(usuarioCreado?.fichaCliente?.estadoAlta).toBe("CORREO_PENDIENTE");

      const participeInicial = await prisma.participe.findFirst({
        where: { OR: [{ usuarioId: usuarioCreado!.id }, { correo: REGISTRO_EMAIL }] },
      });
      expect(participeInicial).toBeNull();

      const enlaceSimulado = page.getByRole("link", { name: "Confirmar correo de prueba" });
      await expect(enlaceSimulado).toBeVisible();
      const hrefVerificacion = await enlaceSimulado.getAttribute("href");
      expect(hrefVerificacion).toContain("/verificar-correo?token=");
      const tokenPlano = new URL(hrefVerificacion!, "http://localhost:3000").searchParams.get(
        "token",
      )!;
      const hashEsperado = crypto.createHash("sha256").update(tokenPlano, "utf8").digest("hex");

      const tokenDb = await prisma.verification.findFirst({
        where: { identifier: `registro-correo:${usuarioCreado!.id}` },
      });
      expect(tokenDb?.value).toBe(hashEsperado);
      expect(tokenDb?.value).not.toBe(tokenPlano);

      // 4. Confirmar correo (un solo uso)
      await enlaceSimulado.click();
      await expect(
        page.getByRole("heading", { level: 1, name: "Confirma tu correo electrónico" }),
      ).toBeVisible();
      await page.getByRole("button", { name: "Confirmar mi correo" }).click();
      await expect(page.getByRole("heading", { level: 1, name: "Correo confirmado" })).toBeVisible({
        timeout: 15_000,
      });

      // Reuso del enlace debe fallar
      await page.goto(hrefVerificacion!);
      await page.getByRole("button", { name: "Confirmar mi correo" }).click();
      await expect(page.getByText("No se pudo verificar el enlace")).toBeVisible();

      // 5. Enlace "Crear cuenta" presente en /ingresar y login hacia /inversionista/mis-datos
      await page.goto("/ingresar?destino=/inversionista/mis-datos");
      await expect(page.getByRole("link", { name: "Crear cuenta" })).toBeVisible();
      await page.getByLabel("Correo electrónico").fill(REGISTRO_EMAIL);
      await page.getByLabel("Contraseña").fill(REGISTRO_PWD);
      await page.getByRole("button", { name: "Ingresar" }).click();

      await expect(page).toHaveURL(/\/inversionista\/mis-datos$/, { timeout: 15_000 });
      await expect(page.getByRole("heading", { level: 1, name: "Mis datos" })).toBeVisible();

      // 6. Completar Ficha de registro de cliente
      await page.locator("#ficha-tipo-doc").selectOption("DNI");
      await page.locator("#ficha-num-doc").fill("45128976");
      await page.locator("#ficha-ocupacion").fill("Médica cirujana");
      await page.locator("#ficha-direccion").fill("Av. Primavera 1250, Surco");
      await page.locator("#ficha-distrito").fill("Santiago de Surco");
      await page.locator("#ficha-ciudad").fill("Lima");
      await page.locator("#ficha-origen").selectOption("INGRESOS_TRABAJO");
      await page.locator("#ficha-pep").selectOption("NO");
      await page.getByRole("button", { name: "Guardar ficha de cliente" }).click();
      await expect(page.getByText("Ficha actualizada")).toBeVisible({ timeout: 10_000 });

      // 7. Completar Perfil de inversionista
      await page.locator("#perfil-experiencia").selectOption("MAS_3_ANIOS");
      await page.locator("#perfil-reaccionCaida").selectOption("MANTENGO");
      await page.locator("#perfil-proporcionPatrimonio").selectOption("MENOS_20");
      await page.locator("#perfil-horizonte").selectOption("MEDIO");
      await page.locator("#perfil-objetivo").selectOption("EQUILIBRIO");
      await page.getByRole("button", { name: "Guardar perfil de inversionista" }).click();
      await expect(page.getByText("Perfil guardado").first()).toBeVisible({ timeout: 10_000 });

      // 8. Completar Cuenta de pagos
      await page.locator("#pago-banco").selectOption("BCP");
      await page.locator("#pago-tipo").selectOption("AHORROS");
      await page.locator("#pago-moneda").selectOption("USD");
      await page.locator("#pago-numero").fill("193-45872311-1-09");
      await page.locator("#pago-cci").fill("002-193-145872311109-12");
      await page.locator("#pago-titular").fill("Ana Lucía Torres Medina");
      await page.locator("#seccion-cuenta input[type='checkbox']").check();
      await page.getByRole("button", { name: "Guardar cuenta de pagos" }).click();
      await expect(page.getByText("Cuenta de pagos guardada")).toBeVisible({ timeout: 10_000 });

      await verificarSinDesbordeHorizontal(page);
      if (guardarCapturas) {
        await page.screenshot({
          path: path.join(CAPTURAS_DIR, "issue-31-mis-datos-desktop.png"),
          fullPage: true,
        });
        await page.setViewportSize({ width: 390, height: 844 });
        await verificarSinDesbordeHorizontal(page);
        await page.screenshot({
          path: path.join(CAPTURAS_DIR, "issue-31-mis-datos-mobile.png"),
          fullPage: true,
        });
        await page.setViewportSize({ width: 1280, height: 800 });
      }

      // 9. Enviar alta a revisión
      await page.getByRole("button", { name: "Enviar alta a revisión" }).click();
      await expect(page.getByText("Alta enviada a revisión")).toBeVisible({ timeout: 10_000 });
      await expect(page.getByText("Pendiente de verificación").first()).toBeVisible();

      // 10. Verificar en BD: NO existe Participe, sí FichaCliente + PerfilInversionista + AuditLog
      const usuarioFinal = await prisma.user.findUnique({
        where: { email: REGISTRO_EMAIL },
        include: { fichaCliente: true, perfilInversionista: true },
      });
      expect(usuarioFinal?.emailVerified).toBe(true);
      expect(usuarioFinal?.fichaCliente?.estadoAlta).toBe("PENDIENTE_VERIFICACION");
      expect(usuarioFinal?.fichaCliente?.vigenteHasta).not.toBeNull();
      expect(usuarioFinal?.fichaCliente?.bancoPago).toBe("BCP");
      expect(usuarioFinal?.perfilInversionista?.resultado).toBe("DINAMICO");

      const participeFinal = await prisma.participe.findFirst({
        where: { OR: [{ usuarioId: usuarioFinal!.id }, { correo: REGISTRO_EMAIL }] },
      });
      expect(participeFinal).toBeNull();

      const eventos = await prisma.auditLog.findMany({
        where: { actorId: usuarioFinal!.id },
        select: { action: true, metadata: true },
      });
      const acciones = eventos.map((e) => e.action);
      expect(acciones).toContain("REGISTRO_CUENTA_CREADA");
      expect(acciones).toContain("REGISTRO_CORREO_VERIFICADO");
      expect(acciones).toContain("FICHA_CLIENTE_GUARDADA");
      expect(acciones).toContain("PERFIL_INVERSIONISTA_GUARDADO");
      expect(acciones).toContain("CUENTA_PAGOS_GUARDADA");
      expect(acciones).toContain("ALTA_ENVIADA_REVISION");
      expect(JSON.stringify(eventos)).not.toContain(tokenPlano);
      expect(JSON.stringify(eventos)).not.toContain("45128976");
      expect(JSON.stringify(eventos)).not.toContain("193-45872311-1-09");
    } finally {
      await limpiarUsuarioE2e(prisma);
      await prisma.$disconnect();
    }
  });

  test("móvil (390×844): registro y verificación sin desborde horizontal", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "Solo corre en el proyecto mobile.");

    const guardarCapturas = fs.existsSync(CAPTURAS_DIR);
    await page.goto("/registro");
    await expect(page.getByRole("heading", { level: 1, name: "Crea tu cuenta" })).toBeVisible();
    await verificarSinDesbordeHorizontal(page);

    if (guardarCapturas) {
      await page.screenshot({
        path: path.join(CAPTURAS_DIR, "issue-31-registro-mobile.png"),
        fullPage: true,
      });
    }

    await page.goto("/ingresar");
    await expect(page.getByRole("link", { name: "Crear cuenta" })).toBeVisible();
    await verificarSinDesbordeHorizontal(page);
  });
});
