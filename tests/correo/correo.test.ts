import { describe, expect, it, vi } from "vitest";
import {
  ProveedorCorreoResend,
  ProveedorCorreoSimulado,
  obtenerProveedorCorreo,
  resolverTipoProveedorActivo,
  type ProveedorCorreo,
} from "../../src/integrations/correo";
import {
  CATALOGO_PLANTILLAS,
  CODIGOS_PLANTILLA,
  obtenerDatosEjemploPlantilla,
  redactarTokenEnTexto,
  type PlantillaCorreoCodigo,
  type PreferenciasCorreoDTO,
} from "../../src/lib/correo";
import { obtenerPaletaCorreo } from "../../src/lib/correo/paleta";
import { renderizarCorreo } from "../../src/lib/correo/plantillas";
import {
  crearServicioCorreo,
  ejecutarTareasProgramadasCorreos,
  verificarAutorizacionCron,
  type ActorCorreo,
  type CandidatoAbono,
  type CandidatoDocumentoFondo,
  type CandidatoInactividad,
  type CandidatoOneSheet,
  type EnvioCorreoDb,
  type EventoAuditoriaCorreo,
  type ParticipeCorreoInfo,
  type RepositorioCorreo,
} from "../../src/server/correo";
import {
  crearServicioUsuarios,
  type InvitacionRegistroDb,
  type RepositorioUsuarios,
  type RepositorioUsuariosTx,
  type UsuarioRegistroDb,
} from "../../src/server/usuarios";

function crearRepositorioCorreoMemoria(opciones?: {
  participes?: ParticipeCorreoInfo[];
  oneSheets?: CandidatoOneSheet[];
  proximosAbonos?: CandidatoAbono[];
  confirmacionesAbono?: CandidatoAbono[];
  inactivos?: CandidatoInactividad[];
  documentos?: CandidatoDocumentoFondo[];
}) {
  const envios = new Map<string, EnvioCorreoDb>();
  const preferencias = new Map<string, PreferenciasCorreoDTO>();
  const auditoria: EventoAuditoriaCorreo[] = [];
  const participes = new Map<string, ParticipeCorreoInfo>(
    (opciones?.participes ?? []).map((p) => [p.id, p]),
  );
  let seq = 1;
  let reloj = new Date("2026-12-06T14:00:00.000Z");

  const repositorio: RepositorioCorreo = {
    async buscarEnvioPorId(id) {
      return envios.get(id) ?? null;
    },
    async buscarEnvioPorClaveIdempotencia(clave) {
      for (const envio of envios.values()) {
        if (envio.claveIdempotencia === clave) return envio;
      }
      return null;
    },
    async crearEnvio(input) {
      const id = input.id ?? `env-${seq++}`;
      const fila: EnvioCorreoDb = {
        id,
        plantilla: input.plantilla,
        destinatario: input.destinatario,
        asunto: input.asunto,
        proveedor: input.proveedor,
        estado: input.estado,
        claveIdempotencia: input.claveIdempotencia,
        esPrueba: input.esPrueba,
        participeId: input.participeId,
        usuarioId: input.usuarioId,
        fondoId: input.fondoId,
        proveedorMensajeId: input.proveedorMensajeId,
        html: input.html,
        texto: input.texto,
        errorDetalle: input.errorDetalle,
        enviadoEn: input.enviadoEn,
        abiertoEn: null,
        createdAt: new Date(reloj.getTime()),
      };
      envios.set(id, fila);
      return fila;
    },
    async listarEnviosRecientes(limite) {
      return Array.from(envios.values()).reverse().slice(0, limite);
    },
    async listarTodosLosEnviosResumen() {
      return Array.from(envios.values()).map((e) => ({
        plantilla: e.plantilla,
        estado: e.estado,
        esPrueba: e.esPrueba,
        enviadoEn: e.enviadoEn,
        abiertoEn: e.abiertoEn,
      }));
    },
    async marcarEnvioAbierto(id, abiertoEn) {
      const actual = envios.get(id);
      if (!actual) return null;
      const actualizado = actual.abiertoEn ? actual : { ...actual, abiertoEn };
      envios.set(id, actualizado);
      return actualizado;
    },
    async obtenerPreferenciasPorParticipeId(participeId) {
      return preferencias.get(participeId) ?? null;
    },
    async guardarPreferenciasPorParticipeId(participeId, prefs) {
      preferencias.set(participeId, { ...prefs });
      return { ...prefs };
    },
    async buscarParticipePorUsuarioId(usuarioId) {
      for (const p of participes.values()) {
        if (p.usuarioId === usuarioId) return p;
      }
      return null;
    },
    async obtenerEstadoReglasDesdeAuditoria() {
      const mapa: Partial<Record<PlantillaCorreoCodigo, boolean>> = {};
      for (let i = auditoria.length - 1; i >= 0; i -= 1) {
        const ev = auditoria[i]!;
        if (ev.action !== "CORREO_REGLA_ACTUALIZADA" || ev.entityType !== "regla_correo") continue;
        const codigo = ev.entityId as PlantillaCorreoCodigo;
        if (mapa[codigo] !== undefined) continue;
        if (typeof ev.metadata?.activa === "boolean") {
          mapa[codigo] = ev.metadata.activa;
        }
      }
      return mapa;
    },
    async registrarAuditoria(evento) {
      auditoria.push(evento);
    },
    async listarCandidatosOneSheet() {
      return opciones?.oneSheets ?? [];
    },
    async listarCandidatosProximoAbono() {
      return opciones?.proximosAbonos ?? [];
    },
    async listarCandidatosConfirmacionAbono() {
      return opciones?.confirmacionesAbono ?? [];
    },
    async listarCandidatosInactividad() {
      return opciones?.inactivos ?? [];
    },
    async listarCandidatosDocumentos() {
      return opciones?.documentos ?? [];
    },
  };

  return {
    repositorio,
    envios,
    preferencias,
    auditoria,
    reloj: () => new Date(reloj.getTime()),
    fijarReloj(fecha: Date) {
      reloj = fecha;
    },
  };
}

const ACTOR_ADMIN: ActorCorreo = {
  id: "usr-admin",
  email: "admin@ejemplo.pe",
  rol: "ADMIN",
  twoFactorEnabled: true,
};

const ACTOR_INV: ActorCorreo = {
  id: "usr-inv-1",
  email: "ana@ejemplo.pe",
  rol: "INVERSIONISTA",
  twoFactorEnabled: false,
};

describe("plantillas HTML y marca de correo", () => {
  it("carga la paleta inline desde src/styles/tokens.css", () => {
    const paleta = obtenerPaletaCorreo();
    expect(paleta.navy.toUpperCase()).toBe("#213242");
    expect(paleta.blue.toUpperCase()).toBe("#00337C");
    expect(paleta.gold.toUpperCase()).toBe("#F3CA4C");
  });

  it("renderiza las 8 plantillas con CTA al portal, voz sobria y sin términos prohibidos", () => {
    expect(CATALOGO_PLANTILLAS).toHaveLength(8);

    const terminosProhibidos = [
      /fondos?\s+privados?/i,
      /no\s+supervisado/i,
      /oferta\s+privada/i,
      /rentabilidad\s+garantizada/i,
      /sin\s+riesgo/i,
      /inversi[oó]n\s+segura/i,
      /asamblea/i,
      /factoring/i,
    ];

    for (const codigo of CODIGOS_PLANTILLA) {
      const datos = obtenerDatosEjemploPlantilla(codigo, "https://app.lockbridge.pe");
      const correo = renderizarCorreo(codigo, datos, {
        urlBase: "https://app.lockbridge.pe",
        usarLogoDataUri: true,
      });

      expect(correo.asunto.length).toBeGreaterThan(8);
      expect(correo.html).toContain("https://app.lockbridge.pe/");
      expect(correo.html).toContain("data:image/svg+xml;base64,");
      expect(correo.html).toContain("Lockbridge Capital");
      const textoVisibleHtml = correo.html
        .replace(/^<!DOCTYPE html>/i, "")
        .replace(/<[^>]+>/g, " ");
      expect(textoVisibleHtml).not.toContain("!");
      expect(correo.texto).not.toContain("!");

      if (codigo !== "INVITACION_USUARIO") {
        expect(correo.html).toContain("Gestiona qué correos recibes");
        expect(correo.texto).toContain("Gestiona qué correos recibes");
      }

      if (codigo === "ONE_SHEET_MENSUAL" || codigo === "INVITACION_ENTRAR") {
        expect(correo.html).toContain(
          "Las rentabilidades pasadas no garantizan resultados futuros.",
        );
      }

      for (const patron of terminosProhibidos) {
        expect(correo.asunto).not.toMatch(patron);
        expect(correo.texto).not.toMatch(patron);
      }
    }
  });

  it("escapa HTML en datos dinámicos y redacta tokens en enlaces de invitación", () => {
    const correo = renderizarCorreo(
      "HECHO_RELEVANTE",
      {
        nombre: "<script>alert(1)</script>",
        fondoNombre: "Fondo <b>Test</b>",
        tituloHecho: "Aviso importante",
        resumen: "Resumen & detalle",
        fechaPublicacion: "08 oct 2026",
      },
      { urlBase: "https://app.lockbridge.pe" },
    );

    expect(correo.html).not.toContain("<script>");
    expect(correo.html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(correo.html).toContain("Resumen &amp; detalle");

    const redactado = redactarTokenEnTexto(
      "Haz clic en https://app.lockbridge.pe/activar?token=secreto-super-largo&otro=1",
    );
    expect(redactado).not.toContain("secreto-super-largo");
    expect(redactado).toContain("token=[protegido]&otro=1");
  });
});

describe("adaptador ProveedorCorreo", () => {
  it("siempre usa el proveedor simulado en pruebas incluso si Resend está configurado", () => {
    const env = {
      NODE_ENV: "test",
      CORREO_PROVEEDOR: "resend",
      RESEND_API_KEY: "re_ficticia_test",
    } as unknown as NodeJS.ProcessEnv;

    expect(resolverTipoProveedorActivo(env)).toBe("SIMULADO");
    expect(obtenerProveedorCorreo(env)).toBeInstanceOf(ProveedorCorreoSimulado);
  });

  it("activa Resend fuera de pruebas solo cuando CORREO_PROVEEDOR=resend y existe API key", () => {
    expect(
      resolverTipoProveedorActivo({
        NODE_ENV: "production",
        CORREO_PROVEEDOR: "resend",
        RESEND_API_KEY: "re_ficticia_prod",
      } as unknown as NodeJS.ProcessEnv),
    ).toBe("RESEND");

    expect(
      resolverTipoProveedorActivo({
        NODE_ENV: "production",
        CORREO_PROVEEDOR: "resend",
        RESEND_API_KEY: "",
      } as unknown as NodeJS.ProcessEnv),
    ).toBe("SIMULADO");
  });

  it("envía por fetch nativo a Resend y sanitiza la API key si hay error", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: "msg-123" }), { status: 200 }));
    const resend = new ProveedorCorreoResend({
      apiKey: "re_clave_secreta_demo",
      remitentePorDefecto: "Lockbridge <no-reply@ejemplo.pe>",
      fetchImpl: fetchMock,
    });

    const okRes = await resend.enviar({
      para: "ana@ejemplo.pe",
      asunto: "Prueba",
      html: "<p>Hola</p>",
      texto: "Hola",
      idempotencia: "clave-1",
    });
    expect(okRes).toEqual({ ok: true, proveedor: "RESEND", mensajeId: "msg-123" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0]!;
    expect((init?.headers as Record<string, string>)["Authorization"]).toBe(
      "Bearer re_clave_secreta_demo",
    );
    expect((init?.headers as Record<string, string>)["Idempotency-Key"]).toBe("clave-1");

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ message: "Fallo con re_clave_secreta_demo" }), { status: 401 }),
    );
    const failRes = await resend.enviar({
      para: "ana@ejemplo.pe",
      asunto: "Prueba",
      html: "<p>Hola</p>",
      texto: "Hola",
    });
    expect(failRes.ok).toBe(false);
    if (!failRes.ok) {
      expect(failRes.error).not.toContain("re_clave_secreta_demo");
      expect(failRes.error).toContain("[protegido]");
    }
  });
});

describe("servicio de correo, preferencias, idempotencia y auditoría", () => {
  it("respeta preferencias opcionales y siempre envía correos obligatorios", async () => {
    const env = crearRepositorioCorreoMemoria({
      participes: [
        {
          id: "prt-1",
          nombre: "Ana Torres",
          correo: "ana@ejemplo.pe",
          usuarioId: "usr-inv-1",
        },
      ],
    });
    const servicio = crearServicioCorreo({
      repositorio: env.repositorio,
      proveedor: new ProveedorCorreoSimulado(),
      remitente: "Lockbridge <notificaciones@ejemplo.pe>",
      ahora: env.reloj,
    });

    await servicio.guardarPreferenciasParticipe({
      actor: ACTOR_INV,
      preferencias: {
        oneSheetMensual: false,
        avisoProximoAbono: false,
        invitacionEntrar: false,
        sesionSeguimiento: false,
        nuevasOportunidades: false,
      },
    });

    const opcional = await servicio.enviarCorreoPlantilla({
      plantilla: "ONE_SHEET_MENSUAL",
      destinatario: "ana@ejemplo.pe",
      datos: obtenerDatosEjemploPlantilla("ONE_SHEET_MENSUAL", "https://app.lockbridge.pe"),
      participeId: "prt-1",
      claveIdempotencia: "OS:rep-1:prt-1",
    });
    expect(opcional.estado).toBe("OMITIDO");

    const obligatorio = await servicio.enviarCorreoPlantilla({
      plantilla: "CONFIRMACION_ABONO",
      destinatario: "ana@ejemplo.pe",
      datos: obtenerDatosEjemploPlantilla("CONFIRMACION_ABONO", "https://app.lockbridge.pe"),
      participeId: "prt-1",
      claveIdempotencia: "CA:abo-1:prt-1",
    });
    expect(obligatorio.estado).toBe("ENVIADO");

    // Reintento con la misma clave -> duplicado sin reenviar.
    const dup = await servicio.enviarCorreoPlantilla({
      plantilla: "CONFIRMACION_ABONO",
      destinatario: "ana@ejemplo.pe",
      datos: obtenerDatosEjemploPlantilla("CONFIRMACION_ABONO", "https://app.lockbridge.pe"),
      participeId: "prt-1",
      claveIdempotencia: "CA:abo-1:prt-1",
    });
    expect(dup.estado).toBe("DUPLICADO");

    expect(env.auditoria.map((a) => a.action)).toEqual([
      "CORREO_PREFERENCIAS_ACTUALIZADAS",
      "CORREO_OMITIDO",
      "CORREO_ENVIADO",
    ]);
  });

  it("impide desactivar reglas obligatorias y vincula preferencias solo por usuarioId", async () => {
    const env = crearRepositorioCorreoMemoria({
      participes: [
        {
          id: "prt-ajeno",
          nombre: "Otro Partícipe",
          correo: "mismo-correo@ejemplo.pe",
          usuarioId: null,
        },
      ],
    });
    const servicio = crearServicioCorreo({
      repositorio: env.repositorio,
      proveedor: new ProveedorCorreoSimulado(),
      remitente: "Lockbridge <notificaciones@ejemplo.pe>",
      ahora: env.reloj,
    });

    await expect(
      servicio.actualizarEstadoRegla({
        actor: ACTOR_ADMIN,
        plantilla: "CONFIRMACION_ABONO",
        activa: false,
      }),
    ).rejects.toThrow("no pueden desactivarse");

    const sinVinculo = await servicio.obtenerPreferenciasParticipePorUsuario("usr-sin-vinculo");
    expect(sinVinculo).toBeNull();

    await expect(
      servicio.guardarPreferenciasParticipe({
        actor: {
          id: "usr-sin-vinculo",
          email: "mismo-correo@ejemplo.pe",
          rol: "INVERSIONISTA",
          twoFactorEnabled: false,
        },
        preferencias: {
          oneSheetMensual: true,
          avisoProximoAbono: true,
          invitacionEntrar: true,
          sesionSeguimiento: true,
          nuevasOportunidades: false,
        },
      }),
    ).rejects.toThrow("no está vinculado");
  });

  it("oculta el token de invitación al persistir EnvioCorreo pero lo entrega al proveedor", async () => {
    const enviadoAlProveedor: string[] = [];
    const proveedorEspia: ProveedorCorreo = {
      tipo: "SIMULADO",
      async enviar(msg) {
        enviadoAlProveedor.push(msg.html, msg.texto);
        return { ok: true, proveedor: "SIMULADO", mensajeId: "sim-1" };
      },
    };
    const env = crearRepositorioCorreoMemoria();
    const servicio = crearServicioCorreo({
      repositorio: env.repositorio,
      proveedor: proveedorEspia,
      remitente: "Lockbridge <notificaciones@ejemplo.pe>",
      ahora: env.reloj,
    });

    const tokenSecreto = "tok-real-muy-secreto-123456";
    const res = await servicio.enviarCorreoPlantilla({
      plantilla: "INVITACION_USUARIO",
      destinatario: "nuevo@ejemplo.pe",
      datos: {
        nombre: "Mateo Salgado",
        rolLabel: "Inversionista",
        enlaceActivacion: `https://app.lockbridge.pe/activar?token=${tokenSecreto}`,
        expiraEnTexto: "24 dic 2026, 18:00 (hora de Lima)",
      },
      claveIdempotencia: "INVITACION_USUARIO:inv-1",
    });

    expect(res.estado).toBe("ENVIADO");
    expect(enviadoAlProveedor[0]).toContain(tokenSecreto);
    const guardado = env.envios.get(res.envioId!);
    expect(guardado?.html).not.toContain(tokenSecreto);
    expect(guardado?.texto).not.toContain(tokenSecreto);
    expect(guardado?.html).toContain("token=[protegido]");
  });

  it("registra apertura simulada y actualiza el panel de estadísticas", async () => {
    const env = crearRepositorioCorreoMemoria();
    const servicio = crearServicioCorreo({
      repositorio: env.repositorio,
      proveedor: new ProveedorCorreoSimulado(),
      remitente: "Lockbridge <notificaciones@ejemplo.pe>",
      ahora: env.reloj,
    });

    const prueba = await servicio.enviarCorreoPrueba({
      actor: ACTOR_ADMIN,
      plantilla: "ONE_SHEET_MENSUAL",
      destinatario: "admin@ejemplo.pe",
    });
    expect(prueba.estado).toBe("ENVIADO");

    await servicio.marcarEnvioAbiertoSimulado({
      actor: ACTOR_ADMIN,
      envioId: prueba.envioId!,
    });

    const panel = await servicio.obtenerPanelCorreos(ACTOR_ADMIN);
    expect(panel.totalEnviados).toBe(1);
    expect(panel.totalAbiertos).toBe(1);
    expect(panel.tasaAperturaGlobalPct).toBe(100);
    expect(env.auditoria.map((a) => a.action)).toEqual([
      "CORREO_PRUEBA_ENVIADO",
      "CORREO_APERTURA_SIMULADA",
    ]);
  });
});

describe("cron de correos y verificación CRON_SECRET", () => {
  it("valida Authorization: Bearer con comparación en tiempo constante y falla cerrado sin secreto", () => {
    const secreto = "clave-cron-ficticia-de-32-caracteres-minimo";
    const reqValida = new Request("https://app.lockbridge.pe/api/correos/cron", {
      method: "POST",
      headers: { Authorization: `Bearer ${secreto}` },
    });
    const reqInvalida = new Request("https://app.lockbridge.pe/api/correos/cron", {
      method: "POST",
      headers: { Authorization: "Bearer otra-clave" },
    });
    const reqCorta = new Request("https://app.lockbridge.pe/api/correos/cron", {
      method: "POST",
      headers: { Authorization: "Bearer x" },
    });
    const reqSinHeader = new Request("https://app.lockbridge.pe/api/correos/cron", {
      method: "POST",
    });

    expect(verificarAutorizacionCron(reqValida, secreto)).toBe(true);
    expect(verificarAutorizacionCron(reqInvalida, secreto)).toBe(false);
    expect(verificarAutorizacionCron(reqCorta, secreto)).toBe(false);
    expect(verificarAutorizacionCron(reqSinHeader, secreto)).toBe(false);
    expect(verificarAutorizacionCron(reqValida, "")).toBe(false);
    expect(verificarAutorizacionCron(reqValida, undefined)).toBe(false);
  });

  it("ejecuta tareas programadas de forma idempotente en corridas repetidas", async () => {
    const fecha = new Date("2026-12-06T14:00:00.000Z");
    const env = crearRepositorioCorreoMemoria({
      oneSheets: [
        {
          reporteId: "rep-nov",
          fondoId: "fnd-1",
          fondoNombre: "Fondo Andino I",
          mes: "2026-11",
          participeId: "prt-1",
          participeNombre: "Ana Torres",
          participeCorreo: "ana@ejemplo.pe",
          usuarioId: "usr-inv-1",
        },
      ],
      proximosAbonos: [
        {
          abonoId: "abo-prox",
          fondoId: "fnd-1",
          fondoNombre: "Fondo Andino I",
          participeId: "prt-1",
          participeNombre: "Ana Torres",
          participeCorreo: "ana@ejemplo.pe",
          usuarioId: "usr-inv-1",
          fechaProgramada: new Date("2026-12-09T00:00:00.000Z"),
          fechaPagada: null,
          tipo: "INTERES",
          moneda: "PEN",
          montoTexto: "1250.00",
        },
      ],
      confirmacionesAbono: [
        {
          abonoId: "abo-pag",
          fondoId: "fnd-1",
          fondoNombre: "Fondo Andino I",
          participeId: "prt-1",
          participeNombre: "Ana Torres",
          participeCorreo: "ana@ejemplo.pe",
          usuarioId: "usr-inv-1",
          fechaProgramada: new Date("2026-12-01T00:00:00.000Z"),
          fechaPagada: new Date("2026-12-02T00:00:00.000Z"),
          tipo: "INTERES",
          moneda: "PEN",
          montoTexto: "1250.00",
        },
      ],
      inactivos: [
        {
          participeId: "prt-1",
          participeNombre: "Ana Torres",
          participeCorreo: "ana@ejemplo.pe",
          usuarioId: "usr-inv-1",
          ultimaActividadEn: new Date("2026-09-20T00:00:00.000Z"),
        },
      ],
      documentos: [
        {
          documentoId: "doc-hr",
          fondoId: "fnd-1",
          fondoNombre: "Fondo Andino I",
          tipo: "OTRO",
          codigoDocumento: "HR-001",
          nombre: "Hecho relevante de licencia",
          createdAt: new Date("2026-12-04T00:00:00.000Z"),
          participeId: "prt-1",
          participeNombre: "Ana Torres",
          participeCorreo: "ana@ejemplo.pe",
          usuarioId: "usr-inv-1",
        },
        {
          documentoId: "doc-ses",
          fondoId: "fnd-1",
          fondoNombre: "Fondo Andino I",
          tipo: "SESION_SEGUIMIENTO",
          codigoDocumento: "SS-001",
          nombre: "Sesión trimestral diciembre 2026",
          createdAt: new Date("2026-12-05T00:00:00.000Z"),
          participeId: "prt-1",
          participeNombre: "Ana Torres",
          participeCorreo: "ana@ejemplo.pe",
          usuarioId: "usr-inv-1",
        },
      ],
    });
    const proveedor = new ProveedorCorreoSimulado();
    const servicio = crearServicioCorreo({
      repositorio: env.repositorio,
      proveedor,
      remitente: "Lockbridge <notificaciones@ejemplo.pe>",
      ahora: () => fecha,
    });

    const primera = await ejecutarTareasProgramadasCorreos({
      repositorio: env.repositorio,
      servicio,
      proveedorTipo: proveedor.tipo,
      ahora: () => fecha,
      urlBase: "https://app.lockbridge.pe",
    });
    expect(primera.tareas.ONE_SHEET_MENSUAL?.enviados).toBe(1);
    expect(primera.tareas.AVISO_PROXIMO_ABONO?.enviados).toBe(1);
    expect(primera.tareas.CONFIRMACION_ABONO?.enviados).toBe(1);
    expect(primera.tareas.INVITACION_ENTRAR?.enviados).toBe(1);
    expect(primera.tareas.HECHO_RELEVANTE?.enviados).toBe(1);
    expect(primera.tareas.SESION_SEGUIMIENTO?.enviados).toBe(1);
    expect(primera.tareas.ACTUALIZAR_DATOS?.enviados).toBe(0);

    const segunda = await ejecutarTareasProgramadasCorreos({
      repositorio: env.repositorio,
      servicio,
      proveedorTipo: proveedor.tipo,
      ahora: () => fecha,
      urlBase: "https://app.lockbridge.pe",
    });
    expect(segunda.tareas.ONE_SHEET_MENSUAL?.enviados).toBe(0);
    expect(segunda.tareas.AVISO_PROXIMO_ABONO?.enviados).toBe(0);
    expect(segunda.tareas.CONFIRMACION_ABONO?.enviados).toBe(0);
    expect(segunda.tareas.INVITACION_ENTRAR?.enviados).toBe(0);
    expect(segunda.tareas.HECHO_RELEVANTE?.enviados).toBe(0);
    expect(segunda.tareas.SESION_SEGUIMIENTO?.enviados).toBe(0);
    expect(env.envios.size).toBe(6);
  });
});

describe("integración con servicio de usuarios", () => {
  it("crea la invitación y devuelve el enlace aunque falle el envío del correo", async () => {
    const invitaciones = new Map<string, InvitacionRegistroDb>();
    const usuarios = new Map<string, UsuarioRegistroDb>();
    const tx: RepositorioUsuariosTx = {
      async buscarUsuarioPorEmail() {
        return null;
      },
      async buscarUsuarioPorId(id) {
        return usuarios.get(id) ?? null;
      },
      async crearUsuarioConCredencial(input) {
        const u: UsuarioRegistroDb = {
          id: input.id,
          email: input.email,
          name: input.nombre,
          rol: input.rol,
          emailVerified: input.emailVerified,
          twoFactorEnabled: input.twoFactorEnabled,
          requiereCambioClave: input.requiereCambioClave,
          createdAt: new Date(),
        };
        usuarios.set(u.id, u);
        return u;
      },
      async obtenerPasswordHashCredencial() {
        return null;
      },
      async actualizarPasswordYQuitarCambioObligatorio() {},
      async crearAsignacionesFondo() {},
      async listarFondosPorIds() {
        return [];
      },
      async buscarParticipePorId() {
        return null;
      },
      async buscarParticipePorUsuarioId() {
        return null;
      },
      async actualizarUsuarioIdParticipe() {},
      async buscarOriginadorPorId() {
        return null;
      },
      async vincularOriginadorSiDisponible() {
        return false;
      },
      async buscarInvitacionPorId(id) {
        return invitaciones.get(id) ?? null;
      },
      async buscarInvitacionPorTokenHash() {
        return null;
      },
      async buscarInvitacionPendientePorParticipe() {
        return null;
      },
      async buscarInvitacionPendientePorOriginador() {
        return null;
      },
      async revocarInvitacionesPendientesPorEmail() {
        return 0;
      },
      async crearInvitacion(input) {
        const inv: InvitacionRegistroDb = {
          ...input,
          usadaEn: null,
          revocadaEn: null,
          usuarioCreadoId: null,
          createdAt: new Date(),
        };
        invitaciones.set(inv.id, inv);
        return inv;
      },
      async marcarInvitacionUsada() {},
      async marcarInvitacionRevocada() {},
      async registrarAuditoria() {},
    };
    const repositorio: RepositorioUsuarios = {
      async enTransaccion(fn) {
        return fn(tx);
      },
      async listarUsuariosConRelaciones() {
        return [];
      },
      async listarInvitaciones() {
        return Array.from(invitaciones.values());
      },
      async listarFondos() {
        return [];
      },
      async listarParticipes() {
        return [];
      },
      async listarOriginadores() {
        return [];
      },
      async buscarInvitacionPorTokenHash() {
        return null;
      },
    };

    const enviarCorreoInvitacion = vi.fn().mockRejectedValueOnce(new Error("Proveedor caído"));
    const servicio = crearServicioUsuarios({
      repositorio,
      enviarCorreoInvitacion,
    });

    const resultado = await servicio.invitarUsuario({
      actor: ACTOR_ADMIN,
      email: "invitado@ejemplo.pe",
      nombre: "Sofía Herrera",
      rol: "INVERSIONISTA",
      baseUrl: "https://app.lockbridge.pe",
    });

    expect(enviarCorreoInvitacion).toHaveBeenCalledTimes(1);
    expect(resultado.enlaceActivacion).toContain("/activar?token=");
    expect(resultado.correoInvitacion?.enviado).toBe(false);
  });
});
