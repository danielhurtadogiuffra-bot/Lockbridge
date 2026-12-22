import { describe, expect, it } from "vitest";
import {
  DURACION_INVITACION_HORAS,
  crearServicioUsuarios,
  hashearTokenActivacion,
  parsearArgumentosCrearAdmin,
  type AsignacionUsuarioDb,
  type EventoAuditoriaNuevo,
  type FondoResumenUsuario,
  type InvitacionRegistroDb,
  type OriginadorResumenUsuario,
  type ParticipeResumenUsuario,
  type RepositorioUsuarios,
  type RepositorioUsuariosTx,
  type UsuarioRegistroDb,
} from "../../src/server/usuarios";

function crearEntornoMemoria() {
  const usuarios = new Map<string, UsuarioRegistroDb>();
  const passwords = new Map<string, string>();
  const asignaciones: Array<{ usuarioId: string } & AsignacionUsuarioDb> = [];
  const fondos: FondoResumenUsuario[] = [
    { id: "fnd-1", codigo: "FND-AND-01", nombre: "Fondo Andino I", moneda: "PEN" },
    { id: "fnd-2", codigo: "FND-PAC-02", nombre: "Fondo Pacífico II", moneda: "USD" },
  ];
  const participes = new Map<string, ParticipeResumenUsuario>([
    [
      "prt-1",
      {
        id: "prt-1",
        nombre: "Diego Morales",
        correo: "diego@ejemplo.pe",
        documentoEnmascarado: "DNI ····1234",
        usuarioId: null,
      },
    ],
    [
      "prt-2",
      {
        id: "prt-2",
        nombre: "Lucía Paredes",
        correo: "lucia@ejemplo.pe",
        documentoEnmascarado: "DNI ····5678",
        usuarioId: null,
      },
    ],
  ]);
  const originadores = new Map<string, OriginadorResumenUsuario>([
    [
      "orig-1",
      {
        id: "orig-1",
        razonSocial: "Constructora Ejemplo SAC",
        ruc: "20601234561",
        contactoNombre: "Martín Ríos",
        usuarioId: null,
      },
    ],
    [
      "orig-2",
      {
        id: "orig-2",
        razonSocial: "Logística Sur SAC",
        ruc: "20609876542",
        contactoNombre: "Ana Torres",
        usuarioId: null,
      },
    ],
  ]);
  const invitaciones = new Map<string, InvitacionRegistroDb>();
  const auditoria: EventoAuditoriaNuevo[] = [];

  let reloj = new Date("2026-12-21T15:00:00.000Z");
  let seq = 1;

  const tx: RepositorioUsuariosTx = {
    async buscarUsuarioPorEmail(email) {
      for (const u of usuarios.values()) {
        if (u.email === email) return u;
      }
      return null;
    },
    async buscarUsuarioPorId(id) {
      return usuarios.get(id) ?? null;
    },
    async crearUsuarioConCredencial(input) {
      const registro: UsuarioRegistroDb = {
        id: input.id,
        email: input.email,
        name: input.nombre,
        rol: input.rol,
        emailVerified: input.emailVerified,
        twoFactorEnabled: input.twoFactorEnabled,
        requiereCambioClave: input.requiereCambioClave,
        createdAt: new Date(reloj.getTime()),
      };
      usuarios.set(registro.id, registro);
      passwords.set(registro.id, input.passwordHash);
      return registro;
    },
    async obtenerPasswordHashCredencial(usuarioId) {
      return passwords.get(usuarioId) ?? null;
    },
    async actualizarPasswordYQuitarCambioObligatorio(input) {
      passwords.set(input.usuarioId, input.passwordHash);
      const u = usuarios.get(input.usuarioId);
      if (u) {
        usuarios.set(input.usuarioId, { ...u, requiereCambioClave: false });
      }
    },
    async crearAsignacionesFondo(input) {
      for (const fondoId of input.fondosIds) {
        asignaciones.push({ usuarioId: input.usuarioId, fondoId, rol: input.rol });
      }
    },
    async listarFondosPorIds(ids) {
      return fondos.filter((f) => ids.includes(f.id));
    },
    async buscarParticipePorId(id) {
      return participes.get(id) ?? null;
    },
    async buscarParticipePorUsuarioId(usuarioId) {
      for (const p of participes.values()) {
        if (p.usuarioId === usuarioId) return p;
      }
      return null;
    },
    async actualizarUsuarioIdParticipe(participeId, usuarioId) {
      const p = participes.get(participeId);
      if (p) {
        participes.set(participeId, { ...p, usuarioId });
      }
    },
    async buscarOriginadorPorId(id) {
      return originadores.get(id) ?? null;
    },
    async vincularOriginadorSiDisponible(originadorId, usuarioId) {
      const orig = originadores.get(originadorId);
      if (!orig || orig.usuarioId !== null) {
        return false;
      }
      originadores.set(originadorId, { ...orig, usuarioId });
      return true;
    },
    async buscarInvitacionPorId(id) {
      return invitaciones.get(id) ?? null;
    },
    async buscarInvitacionPorTokenHash(tokenHash) {
      for (const inv of invitaciones.values()) {
        if (inv.tokenHash === tokenHash) return inv;
      }
      return null;
    },
    async buscarInvitacionPendientePorParticipe(participeId, ahora) {
      for (const inv of invitaciones.values()) {
        if (
          inv.participeId === participeId &&
          !inv.usadaEn &&
          !inv.revocadaEn &&
          inv.expiraEn.getTime() > ahora.getTime()
        ) {
          return inv;
        }
      }
      return null;
    },
    async buscarInvitacionPendientePorOriginador(originadorId, ahora) {
      for (const inv of invitaciones.values()) {
        if (
          inv.originadorId === originadorId &&
          !inv.usadaEn &&
          !inv.revocadaEn &&
          inv.expiraEn.getTime() > ahora.getTime()
        ) {
          return inv;
        }
      }
      return null;
    },
    async revocarInvitacionesPendientesPorEmail(email, ahora) {
      let count = 0;
      for (const [id, inv] of invitaciones.entries()) {
        if (inv.email === email && !inv.usadaEn && !inv.revocadaEn) {
          invitaciones.set(id, { ...inv, revocadaEn: ahora });
          count += 1;
        }
      }
      return count;
    },
    async crearInvitacion(input) {
      const inv: InvitacionRegistroDb = {
        ...input,
        usadaEn: null,
        revocadaEn: null,
        usuarioCreadoId: null,
        createdAt: new Date(reloj.getTime()),
      };
      invitaciones.set(inv.id, inv);
      return inv;
    },
    async marcarInvitacionUsada(input) {
      const inv = invitaciones.get(input.invitacionId);
      if (inv) {
        invitaciones.set(input.invitacionId, {
          ...inv,
          usadaEn: input.usadaEn,
          usuarioCreadoId: input.usuarioCreadoId,
        });
      }
    },
    async marcarInvitacionRevocada(invitacionId, revocadaEn) {
      const inv = invitaciones.get(invitacionId);
      if (inv) {
        invitaciones.set(invitacionId, { ...inv, revocadaEn });
      }
    },
    async registrarAuditoria(evento) {
      auditoria.push(evento);
    },
  };

  const repositorio: RepositorioUsuarios = {
    async enTransaccion(fn) {
      return fn(tx);
    },
    async listarUsuariosConRelaciones() {
      return Array.from(usuarios.values()).map((u) => ({
        ...u,
        asignaciones: asignaciones
          .filter((a) => a.usuarioId === u.id)
          .map(({ fondoId, rol }) => ({ fondoId, rol })),
        participe: Array.from(participes.values()).find((p) => p.usuarioId === u.id) ?? null,
        originador: Array.from(originadores.values()).find((o) => o.usuarioId === u.id) ?? null,
      }));
    },
    async listarInvitaciones() {
      return Array.from(invitaciones.values());
    },
    async listarFondos() {
      return fondos;
    },
    async listarParticipes() {
      return Array.from(participes.values());
    },
    async listarOriginadores() {
      return Array.from(originadores.values());
    },
    async buscarInvitacionPorTokenHash(tokenHash) {
      return tx.buscarInvitacionPorTokenHash(tokenHash);
    },
  };

  const servicio = crearServicioUsuarios({
    repositorio,
    ahora: () => new Date(reloj.getTime()),
    hashClave: async (pwd) => `hashed:${pwd}`,
    verificarClave: async ({ hash, password }) => hash === `hashed:${password}`,
    generarId: () => String(seq++),
  });

  const adminActor = {
    id: "admin-1",
    email: "admin@lockbridge.pe",
    rol: "ADMIN" as const,
    twoFactorEnabled: true,
    requiereCambioClave: false,
  };

  return {
    servicio,
    usuarios,
    passwords,
    asignaciones,
    participes,
    originadores,
    invitaciones,
    auditoria,
    adminActor,
    avanzarHoras(horas: number) {
      reloj = new Date(reloj.getTime() + horas * 60 * 60 * 1000);
    },
  };
}

describe("servicio de usuarios, primer admin e invitaciones del piloto", () => {
  it("parsea argumentos de admin:crear en ambos formatos", () => {
    expect(
      parsearArgumentosCrearAdmin([
        "--",
        "--correo",
        "Admin@Ejemplo.pe",
        "--nombre",
        " Elena  Vargas ",
      ]),
    ).toEqual({
      correo: "admin@ejemplo.pe",
      nombre: "Elena Vargas",
    });

    expect(
      parsearArgumentosCrearAdmin(["--correo=ops@ejemplo.pe", "--nombre=Carlos Ruiz"]),
    ).toEqual({
      correo: "ops@ejemplo.pe",
      nombre: "Carlos Ruiz",
    });
  });

  it("crea solo el administrador inicial con requiereCambioClave=true y auditoría", async () => {
    const env = crearEntornoMemoria();
    const res = await env.servicio.crearPrimerAdmin({
      correo: "Admin@Lockbridge.pe",
      nombre: "Elena Vargas",
      passwordTemporal: "ClaveTemporal2026",
    });

    expect(res.rol).toBe("ADMIN");
    expect(res.requiereCambioClave).toBe(true);
    expect(env.usuarios.size).toBe(1);
    expect(env.passwords.get(res.id)).toBe("hashed:ClaveTemporal2026");
    expect(env.auditoria.map((e) => e.action)).toEqual(["ADMIN_INICIAL_CREADO"]);
    expect(JSON.stringify(env.auditoria)).not.toContain("ClaveTemporal2026");

    await expect(
      env.servicio.crearPrimerAdmin({
        correo: "admin@lockbridge.pe",
        nombre: "Otra Cuenta",
        passwordTemporal: "OtraClaveSegura2026",
      }),
    ).rejects.toThrow("Ya existe una cuenta registrada");
  });

  it("exige contraseña temporal distinta y limpia requiereCambioClave con auditoría", async () => {
    const env = crearEntornoMemoria();
    const admin = await env.servicio.crearPrimerAdmin({
      correo: "admin@lockbridge.pe",
      nombre: "Elena Vargas",
      passwordTemporal: "ClaveTemporal2026",
    });

    await expect(
      env.servicio.cambiarClaveTemporal({
        usuarioId: admin.id,
        claveActual: "Incorrecta",
        claveNueva: "NuevaClaveSegura1",
      }),
    ).rejects.toThrow("no coincide");

    await expect(
      env.servicio.cambiarClaveTemporal({
        usuarioId: admin.id,
        claveActual: "ClaveTemporal2026",
        claveNueva: "ClaveTemporal2026",
      }),
    ).rejects.toThrow("distinta");

    await env.servicio.cambiarClaveTemporal({
      usuarioId: admin.id,
      claveActual: "ClaveTemporal2026",
      claveNueva: "NuevaClaveSegura1",
    });

    expect(env.usuarios.get(admin.id)?.requiereCambioClave).toBe(false);
    expect(env.auditoria.map((e) => e.action)).toContain("USUARIO_CLAVE_TEMPORAL_CAMBIADA");
  });

  it("genera invitación con hash SHA-256 (sin token plano), activa un solo uso y vincula partícipe", async () => {
    const env = crearEntornoMemoria();
    const { invitacion, enlaceActivacion } = await env.servicio.invitarUsuario({
      actor: env.adminActor,
      email: "diego@ejemplo.pe",
      nombre: "Diego Morales",
      rol: "INVERSIONISTA",
      participeId: "prt-1",
      baseUrl: "https://app.lockbridge.pe/",
    });

    const token = new URL(enlaceActivacion).searchParams.get("token") ?? "";
    expect(token.length).toBeGreaterThanOrEqual(32);

    const guardada = env.invitaciones.get(invitacion.id);
    expect(guardada?.tokenHash).toBe(hashearTokenActivacion(token));
    expect(guardada?.tokenHash).not.toBe(token);
    expect(JSON.stringify(env.auditoria)).not.toContain(token);

    const consultaValida = await env.servicio.consultarInvitacionPorToken(token);
    expect(consultaValida.valida).toBe(true);

    const activacion = await env.servicio.activarInvitacion({
      token,
      password: "ClaveInversionista1",
    });

    expect(activacion.participeVinculadoId).toBe("prt-1");
    expect(env.participes.get("prt-1")?.usuarioId).toBe(activacion.usuarioId);
    expect(env.auditoria.map((e) => e.action)).toEqual([
      "USUARIO_INVITADO",
      "USUARIO_ACTIVADO",
      "PARTICIPE_VINCULADO",
    ]);

    const consultaReusada = await env.servicio.consultarInvitacionPorToken(token);
    expect(consultaReusada).toMatchObject({ valida: false, motivo: "USADA" });

    await expect(
      env.servicio.activarInvitacion({ token, password: "ClaveInversionista2" }),
    ).rejects.toThrow("ya fue utilizado");
  });

  it("invalida el enlace anterior al reenviar y vence invitaciones a las 72 horas", async () => {
    const env = crearEntornoMemoria();
    const primera = await env.servicio.invitarUsuario({
      actor: env.adminActor,
      email: "ops@ejemplo.pe",
      nombre: "Carlos Paredes",
      rol: "BACKOFFICE",
      fondosIds: ["fnd-1"],
      baseUrl: "https://app.lockbridge.pe",
    });
    const token1 = new URL(primera.enlaceActivacion).searchParams.get("token") ?? "";

    const segunda = await env.servicio.invitarUsuario({
      actor: env.adminActor,
      email: "ops@ejemplo.pe",
      nombre: "Carlos Paredes",
      rol: "BACKOFFICE",
      fondosIds: ["fnd-1", "fnd-2"],
      baseUrl: "https://app.lockbridge.pe",
    });
    const token2 = new URL(segunda.enlaceActivacion).searchParams.get("token") ?? "";

    expect(await env.servicio.consultarInvitacionPorToken(token1)).toMatchObject({
      valida: false,
      motivo: "REVOCADA",
    });

    env.avanzarHoras(DURACION_INVITACION_HORAS + 1);
    expect(await env.servicio.consultarInvitacionPorToken(token2)).toMatchObject({
      valida: false,
      motivo: "VENCIDA",
    });
    await expect(
      env.servicio.activarInvitacion({ token: token2, password: "ClaveBackoffice1" }),
    ).rejects.toThrow("72 horas");
  });

  it("impide vincular un mismo partícipe a dos usuarios distintos", async () => {
    const env = crearEntornoMemoria();
    const inv1 = await env.servicio.invitarUsuario({
      actor: env.adminActor,
      email: "uno@ejemplo.pe",
      nombre: "Inversionista Uno",
      rol: "INVERSIONISTA",
      baseUrl: "https://app.lockbridge.pe",
    });
    const inv2 = await env.servicio.invitarUsuario({
      actor: env.adminActor,
      email: "dos@ejemplo.pe",
      nombre: "Inversionista Dos",
      rol: "INVERSIONISTA",
      baseUrl: "https://app.lockbridge.pe",
    });

    const u1 = await env.servicio.activarInvitacion({
      token: new URL(inv1.enlaceActivacion).searchParams.get("token") ?? "",
      password: "ClaveUsuarioUno1",
    });
    const u2 = await env.servicio.activarInvitacion({
      token: new URL(inv2.enlaceActivacion).searchParams.get("token") ?? "",
      password: "ClaveUsuarioDos1",
    });

    await env.servicio.vincularParticipeAUsuario({
      actor: env.adminActor,
      usuarioId: u1.usuarioId,
      participeId: "prt-1",
    });

    await expect(
      env.servicio.vincularParticipeAUsuario({
        actor: env.adminActor,
        usuarioId: u2.usuarioId,
        participeId: "prt-1",
      }),
    ).rejects.toThrow("ya está vinculado a otra cuenta");

    await env.servicio.vincularParticipeAUsuario({
      actor: env.adminActor,
      usuarioId: u1.usuarioId,
      participeId: "prt-2",
    });

    expect(env.participes.get("prt-1")?.usuarioId).toBeNull();
    expect(env.participes.get("prt-2")?.usuarioId).toBe(u1.usuarioId);
    expect(env.auditoria.map((e) => e.action)).toContain("PARTICIPE_DESVINCULADO");
  });

  it("exige originador al invitar rol EMPRESA, vincula Originador.usuarioId al activar y rechaza colisión con 409", async () => {
    const env = crearEntornoMemoria();

    // Rechaza invitación EMPRESA sin originadorId
    await expect(
      env.servicio.invitarUsuario({
        actor: env.adminActor,
        email: "sinorig@norte.pe",
        nombre: "Martín Ríos",
        rol: "EMPRESA",
        baseUrl: "https://app.lockbridge.pe",
      }),
    ).rejects.toMatchObject({ status: 400, codigo: "ORIGINADOR_REQUERIDO" });

    // Invitación válida con originadorId (ignora fondosIds)
    const { enlaceActivacion } = await env.servicio.invitarUsuario({
      actor: env.adminActor,
      email: "martin@norte.pe",
      nombre: "Martín Ríos",
      rol: "EMPRESA",
      fondosIds: ["fnd-1"],
      originadorId: "orig-1",
      baseUrl: "https://app.lockbridge.pe",
    });

    const token = new URL(enlaceActivacion).searchParams.get("token") ?? "";

    // Impide reservar el mismo originador en otra invitación pendiente
    await expect(
      env.servicio.invitarUsuario({
        actor: env.adminActor,
        email: "otro@norte.pe",
        nombre: "Otro Contacto",
        rol: "EMPRESA",
        originadorId: "orig-1",
        baseUrl: "https://app.lockbridge.pe",
      }),
    ).rejects.toMatchObject({ status: 409, codigo: "ORIGINADOR_RESERVADO" });

    // Activación vincula Originador.usuarioId atómicamente y registra auditoría
    const activacion = await env.servicio.activarInvitacion({
      token,
      password: "ClaveEmpresaSegura1",
    });

    expect(activacion.rol).toBe("EMPRESA");
    expect(activacion.requiereSegundoFactor).toBe(false);
    expect(activacion.originadorVinculadoId).toBe("orig-1");
    expect(env.originadores.get("orig-1")?.usuarioId).toBe(activacion.usuarioId);
    expect(env.asignaciones).toHaveLength(0);
    expect(env.auditoria.map((e) => e.action)).toContain("ORIGINADOR_VINCULADO");

    // Impide invitar un segundo usuario al originador ya vinculado
    await expect(
      env.servicio.invitarUsuario({
        actor: env.adminActor,
        email: "segundo@norte.pe",
        nombre: "Segundo Contacto",
        rol: "EMPRESA",
        originadorId: "orig-1",
        baseUrl: "https://app.lockbridge.pe",
      }),
    ).rejects.toMatchObject({ status: 409, codigo: "ORIGINADOR_YA_VINCULADO" });

    // Carrera en activación: si el originador se vincula antes de activar, devuelve 409
    const invCarrera = await env.servicio.invitarUsuario({
      actor: env.adminActor,
      email: "sofia@sur.pe",
      nombre: "Sofía Vega",
      rol: "EMPRESA",
      originadorId: "orig-2",
      baseUrl: "https://app.lockbridge.pe",
    });
    const tokenCarrera = new URL(invCarrera.enlaceActivacion).searchParams.get("token") ?? "";
    const orig2 = env.originadores.get("orig-2")!;
    env.originadores.set("orig-2", { ...orig2, usuarioId: "usr-otro" });

    await expect(
      env.servicio.activarInvitacion({
        token: tokenCarrera,
        password: "ClaveEmpresaSegura2",
      }),
    ).rejects.toMatchObject({ status: 409, codigo: "ORIGINADOR_YA_VINCULADO" });
  });
});
