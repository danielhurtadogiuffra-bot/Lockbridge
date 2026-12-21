import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  ProveedorCorreoSimulado,
  type MensajeCorreo,
  type ProveedorCorreo,
} from "../../src/integrations/correo";
import {
  calcularPerfilInversionista,
  calcularProgresoAlta,
  calcularVigenciaHasta,
  enmascararCuentaRegistro,
  enmascararDocumentoRegistro,
  ErrorRegistro,
  formatearFechaCortaRegistro,
  validarCuentaPagosEntrada,
  validarFichaClienteEntrada,
  validarRegistroEntrada,
} from "../../src/lib/registro";
import {
  crearServicioRegistro,
  hashearTokenVerificacion,
  renderizarCorreoVerificacion,
  type AuditoriaRegistroInput,
  type FichaClienteDb,
  type PerfilInversionistaDb,
  type RepositorioRegistro,
  type RepositorioRegistroTx,
  type UsuarioRegistroDb,
  type VerificacionCorreoDb,
} from "../../src/server/registro";

const PALABRAS_PROHIBIDAS = [
  "fondos privados",
  "fondo privado",
  "no supervisado",
  "oferta privada",
  "rentabilidad garantizada",
  "sin riesgo",
  "inversión segura",
  "capital protegido",
  "asamblea",
  "factoring",
];

function crearProveedorEspia(): { proveedor: ProveedorCorreo; enviados: MensajeCorreo[] } {
  const enviados: MensajeCorreo[] = [];
  const base = new ProveedorCorreoSimulado();
  return {
    enviados,
    proveedor: {
      tipo: "SIMULADO",
      async enviar(mensaje) {
        enviados.push(mensaje);
        return base.enviar(mensaje);
      },
    },
  };
}

function crearRepoEnMemoria() {
  const usuarios = new Map<string, UsuarioRegistroDb>();
  const fichas = new Map<string, FichaClienteDb>();
  const perfiles = new Map<string, PerfilInversionistaDb>();
  const tokens = new Map<string, VerificacionCorreoDb>();
  const auditoria: AuditoriaRegistroInput[] = [];
  let seq = 1;

  const tx: RepositorioRegistroTx = {
    async buscarUsuarioPorEmail(email) {
      for (const u of usuarios.values()) {
        if (u.email === email) return { ...u };
      }
      return null;
    },
    async buscarUsuarioPorId(id) {
      const u = usuarios.get(id);
      return u ? { ...u } : null;
    },
    async crearUsuarioInversionista(input) {
      const nuevo: UsuarioRegistroDb = {
        id: input.id,
        email: input.email,
        name: input.nombre,
        rol: "INVERSIONISTA",
        emailVerified: false,
      };
      usuarios.set(nuevo.id, nuevo);
      return { ...nuevo };
    },
    async actualizarNombreUsuario(usuarioId, nombre) {
      const u = usuarios.get(usuarioId);
      if (u) u.name = nombre;
    },
    async marcarCorreoVerificado(usuarioId) {
      const u = usuarios.get(usuarioId);
      if (!u) throw new Error("usuario no encontrado");
      u.emailVerified = true;
      return { ...u };
    },
    async reemplazarTokenVerificacion(input) {
      for (const [key, value] of tokens.entries()) {
        if (value.identifier === input.identifier) {
          tokens.delete(key);
        }
      }
      tokens.set(input.id, {
        id: input.id,
        identifier: input.identifier,
        value: input.tokenHash,
        expiresAt: input.expiraEn,
      });
    },
    async buscarTokenVerificacionPorHash(tokenHash) {
      for (const t of tokens.values()) {
        if (t.value === tokenHash && t.identifier.startsWith("registro-correo:")) {
          return { ...t };
        }
      }
      return null;
    },
    async consumirTokenVerificacion(id, tokenHash) {
      const t = tokens.get(id);
      if (!t || t.value !== tokenHash) return false;
      tokens.delete(id);
      return true;
    },
    async buscarFichaPorUsuarioId(usuarioId) {
      const f = fichas.get(usuarioId);
      return f ? { ...f } : null;
    },
    async buscarPerfilPorUsuarioId(usuarioId) {
      const p = perfiles.get(usuarioId);
      return p ? { ...p } : null;
    },
    async crearFichaInicial(input) {
      const ficha: FichaClienteDb = {
        id: `fic-${seq++}`,
        usuarioId: input.usuarioId,
        estadoAlta: "CORREO_PENDIENTE",
        tipoDocumento: null,
        numeroDocumento: null,
        nombres: input.nombres,
        apellidos: input.apellidos,
        razonSocial: null,
        telefono: input.telefono,
        direccionCompleta: null,
        distrito: null,
        ciudad: null,
        ocupacion: null,
        origenFondos: null,
        origenFondosDetalle: null,
        esPep: false,
        pepDetalle: null,
        aceptaPrivacidad: true,
        aceptaPrivacidadEn: input.aceptaPrivacidadEn,
        vigenteHasta: null,
        completadaEn: null,
        bancoPago: null,
        tipoCuentaPago: null,
        monedaCuentaPago: null,
        numeroCuentaPago: null,
        cciPago: null,
        titularCuentaPago: null,
        titularidadConfirmada: false,
        cuentaActualizadaEn: null,
        enviadoRevisionEn: null,
        observacionCumplimiento: null,
      };
      fichas.set(input.usuarioId, ficha);
      return { ...ficha };
    },
    async guardarFichaDatos(input) {
      const actual = fichas.get(input.usuarioId);
      const ficha: FichaClienteDb = {
        id: actual?.id ?? `fic-${seq++}`,
        usuarioId: input.usuarioId,
        estadoAlta: input.estadoAlta,
        tipoDocumento: input.tipoDocumento,
        numeroDocumento: input.numeroDocumento,
        nombres: input.nombres,
        apellidos: input.apellidos,
        razonSocial: input.razonSocial,
        telefono: input.telefono,
        direccionCompleta: input.direccionCompleta,
        distrito: input.distrito,
        ciudad: input.ciudad,
        ocupacion: input.ocupacion,
        origenFondos: input.origenFondos,
        origenFondosDetalle: input.origenFondosDetalle,
        esPep: input.esPep,
        pepDetalle: input.pepDetalle,
        aceptaPrivacidad: actual?.aceptaPrivacidad ?? false,
        aceptaPrivacidadEn: actual?.aceptaPrivacidadEn ?? null,
        vigenteHasta: input.vigenteHasta,
        completadaEn: input.completadaEn,
        bancoPago: actual?.bancoPago ?? null,
        tipoCuentaPago: actual?.tipoCuentaPago ?? null,
        monedaCuentaPago: actual?.monedaCuentaPago ?? null,
        numeroCuentaPago: actual?.numeroCuentaPago ?? null,
        cciPago: actual?.cciPago ?? null,
        titularCuentaPago: actual?.titularCuentaPago ?? null,
        titularidadConfirmada: input.invalidarTitularidadCuenta
          ? false
          : (actual?.titularidadConfirmada ?? false),
        cuentaActualizadaEn: actual?.cuentaActualizadaEn ?? null,
        enviadoRevisionEn: actual?.enviadoRevisionEn ?? null,
        observacionCumplimiento: actual?.observacionCumplimiento ?? null,
      };
      fichas.set(input.usuarioId, ficha);
      return { ...ficha };
    },
    async actualizarEstadoAltaFicha(input) {
      const actual = fichas.get(input.usuarioId);
      if (!actual) throw new Error("ficha no encontrada");
      actual.estadoAlta = input.estadoAlta;
      if (input.enviadoRevisionEn !== undefined) {
        actual.enviadoRevisionEn = input.enviadoRevisionEn;
      }
      if (input.limpiarObservacion) {
        actual.observacionCumplimiento = null;
      }
      return { ...actual };
    },
    async guardarCuentaPagosFicha(input) {
      const actual = fichas.get(input.usuarioId);
      if (!actual) throw new Error("ficha no encontrada");
      actual.bancoPago = input.bancoPago;
      actual.tipoCuentaPago = input.tipoCuentaPago;
      actual.monedaCuentaPago = input.monedaCuentaPago;
      actual.numeroCuentaPago = input.numeroCuentaPago;
      actual.cciPago = input.cciPago;
      actual.titularCuentaPago = input.titularCuentaPago;
      actual.titularidadConfirmada = input.titularidadConfirmada;
      actual.cuentaActualizadaEn = input.cuentaActualizadaEn;
      return { ...actual };
    },
    async upsertPerfilInversionista(input) {
      const actual = perfiles.get(input.usuarioId);
      const perfil: PerfilInversionistaDb = {
        id: actual?.id ?? `prf-${seq++}`,
        usuarioId: input.usuarioId,
        respuestasJson: input.respuestasJson,
        puntaje: input.puntaje,
        resultado: input.resultado,
        explicacion: input.explicacion,
        esCalificadoDeclarado: input.esCalificadoDeclarado,
        completadoEn: input.completadoEn,
      };
      perfiles.set(input.usuarioId, perfil);
      return { ...perfil };
    },
    async registrarAuditoria(input) {
      auditoria.push(input);
    },
  };

  const repositorio: RepositorioRegistro = {
    async enTransaccion(fn) {
      return fn(tx);
    },
    buscarUsuarioPorId: tx.buscarUsuarioPorId,
    buscarFichaPorUsuarioId: tx.buscarFichaPorUsuarioId,
    buscarPerfilPorUsuarioId: tx.buscarPerfilPorUsuarioId,
    async existeParticipeVinculadoPorUsuarioId() {
      return false;
    },
    registrarAuditoria: tx.registrarAuditoria,
  };

  return { repositorio, usuarios, fichas, perfiles, tokens, auditoria };
}

function extraerTokenDeCorreo(mensaje: MensajeCorreo): string {
  const coincidencia = /\/verificar-correo\?token=([^&\s"'<>]+)/.exec(mensaje.texto);
  if (!coincidencia?.[1]) {
    throw new Error("No se encontró el token en el correo de verificación");
  }
  return decodeURIComponent(coincidencia[1]);
}

describe("validaciones y utilidades de registro", () => {
  it("valida datos de registro y exige consentimiento Ley 29733", () => {
    const ok = validarRegistroEntrada({
      nombres: "Ana Lucía",
      apellidos: "Torres Medina",
      email: "  Ana.Torres@Ejemplo.PE ",
      telefono: "987654321",
      password: "PasswordSegura2026",
      confirmacion: "PasswordSegura2026",
      aceptaPrivacidad: true,
    });
    expect(ok.email).toBe("ana.torres@ejemplo.pe");
    expect(ok.telefono).toBe("+51 987 654 321");

    expect(() =>
      validarRegistroEntrada({
        nombres: "Ana",
        apellidos: "Torres",
        email: "ana@ejemplo.pe",
        telefono: "987654321",
        password: "PasswordSegura2026",
        confirmacion: "PasswordSegura2026",
        aceptaPrivacidad: false,
      }),
    ).toThrow(ErrorRegistro);
  });

  it("valida DNI, CE, RUC, origen de fondos y declaración PEP", () => {
    expect(() =>
      validarFichaClienteEntrada({
        tipoDocumento: "DNI",
        numeroDocumento: "123",
        nombres: "Ana Lucía",
        apellidos: "Torres Medina",
        telefono: "987654321",
        direccionCompleta: "Av. Primavera 1250",
        ocupacion: "Médica cirujana",
        origenFondos: "INGRESOS_TRABAJO",
        esPep: false,
      }),
    ).toThrow("Ingresa un número de DNI de 8 dígitos.");

    expect(() =>
      validarFichaClienteEntrada({
        tipoDocumento: "RUC",
        numeroDocumento: "20512345678",
        nombres: "Ana Lucía",
        apellidos: "Torres Medina",
        razonSocial: "",
        telefono: "987654321",
        direccionCompleta: "Av. Primavera 1250",
        ocupacion: "Representante legal",
        origenFondos: "UTILIDADES_EMPRESA",
        esPep: false,
      }),
    ).toThrow("Ingresa la razón social asociada al RUC.");

    expect(() =>
      validarFichaClienteEntrada({
        tipoDocumento: "DNI",
        numeroDocumento: "45128976",
        nombres: "Ana Lucía",
        apellidos: "Torres Medina",
        telefono: "987654321",
        direccionCompleta: "Av. Primavera 1250",
        ocupacion: "Funcionaria",
        origenFondos: "INGRESOS_TRABAJO",
        esPep: true,
        pepDetalle: "",
      }),
    ).toThrow("Indica el cargo o vínculo PEP correspondiente.");

    const ceOk = validarFichaClienteEntrada({
      tipoDocumento: "CE",
      numeroDocumento: "ab1234567",
      nombres: "Ana Lucía",
      apellidos: "Torres Medina",
      telefono: "+51 987 654 321",
      direccionCompleta: "Av. Primavera 1250",
      ocupacion: "Arquitecta",
      origenFondos: "OTRO",
      origenFondosDetalle: "Venta de participación societaria",
      esPep: false,
    });
    expect(ceOk.numeroDocumento).toBe("AB1234567");
  });

  it("valida cuenta de pagos a nombre del titular y CCI opcional", () => {
    const ok = validarCuentaPagosEntrada(
      {
        bancoPago: "BCP",
        tipoCuentaPago: "AHORROS",
        monedaCuentaPago: "USD",
        numeroCuentaPago: "193-45872311-1-09",
        cciPago: "002-193-145872311109-12",
        titularCuentaPago: "ana lucia torres medina",
        titularidadConfirmada: true,
      },
      "Ana Lucía Torres Medina",
    );
    expect(ok.titularCuentaPago).toBe("Ana Lucía Torres Medina");
    expect(enmascararCuentaRegistro(ok.numeroCuentaPago)).toBe("•••• 1109");
    expect(enmascararDocumentoRegistro("45128976")).toBe("••••8976");

    expect(() =>
      validarCuentaPagosEntrada(
        {
          bancoPago: "BCP",
          tipoCuentaPago: "AHORROS",
          monedaCuentaPago: "USD",
          numeroCuentaPago: "193-45872311-1-09",
          titularCuentaPago: "Otra Persona Diferente",
          titularidadConfirmada: true,
        },
        "Ana Lucía Torres Medina",
      ),
    ).toThrow(ErrorRegistro);

    expect(() =>
      validarCuentaPagosEntrada(
        {
          bancoPago: "BCP",
          tipoCuentaPago: "AHORROS",
          monedaCuentaPago: "USD",
          numeroCuentaPago: "193-45872311-1-09",
          cciPago: "12345",
          titularCuentaPago: "Ana Lucía Torres Medina",
          titularidadConfirmada: true,
        },
        "Ana Lucía Torres Medina",
      ),
    ).toThrow("20 dígitos");
  });

  it("calcula el perfil de inversionista de manera determinista y con voz sobria", () => {
    const conservador = calcularPerfilInversionista({
      experiencia: "NINGUNA",
      reaccionCaida: "RESCATO",
      proporcionPatrimonio: "MAS_50",
      horizonte: "CORTO",
      objetivo: "ESTABILIDAD",
    });
    expect(conservador.puntaje).toBe(5);
    expect(conservador.resultado).toBe("CONSERVADOR");

    const moderado = calcularPerfilInversionista({
      experiencia: "MENOS_3_ANIOS",
      reaccionCaida: "ESPERO",
      proporcionPatrimonio: "ENTRE_20_50",
      horizonte: "MEDIO",
      objetivo: "EQUILIBRIO",
    });
    expect(moderado.puntaje).toBe(10);
    expect(moderado.resultado).toBe("MODERADO");

    const dinamico = calcularPerfilInversionista({
      experiencia: "MAS_3_ANIOS",
      reaccionCaida: "MANTENGO",
      proporcionPatrimonio: "MENOS_20",
      horizonte: "LARGO",
      objetivo: "CRECIMIENTO",
    });
    expect(dinamico.puntaje).toBe(15);
    expect(dinamico.resultado).toBe("DINAMICO");

    for (const p of [conservador, moderado, dinamico]) {
      const lower = p.explicacion.toLowerCase();
      expect(lower).not.toContain("!");
      for (const prohibida of PALABRAS_PROHIBIDAS) {
        expect(lower).not.toContain(prohibida);
      }
    }
  });

  it("calcula vigencia de 12 meses manejando 29 de febrero y formato de fechas", () => {
    const bisiesto = new Date("2024-02-29T12:00:00.000Z");
    const vence = calcularVigenciaHasta(bisiesto);
    expect(vence.toISOString().slice(0, 10)).toBe("2025-02-28");
    expect(formatearFechaCortaRegistro(vence)).toBe("28 feb 2025");
  });

  it("renderiza correo de verificación con paleta de tokens y sin palabras prohibidas", () => {
    const correo = renderizarCorreoVerificacion({
      nombre: "Ana Lucía",
      enlaceVerificacion: "http://localhost:3000/verificar-correo?token=abc123",
      expiraEn: new Date("2026-12-22T23:00:00.000Z"),
    });
    const combinado = `${correo.asunto} ${correo.texto}`.toLowerCase();
    expect(combinado).not.toContain("!");
    for (const prohibida of PALABRAS_PROHIBIDAS) {
      expect(combinado).not.toContain(prohibida);
    }
    expect(correo.html).toContain("Confirmar correo electrónico");
  });
});

describe("servicio de registro (flujo completo en memoria)", () => {
  it("registra, guarda hash SHA-256, verifica un solo uso, completa ficha/perfil/cuenta y envía a revisión sin crear Participe", async () => {
    let reloj = new Date("2026-12-21T15:00:00.000Z");
    const mem = crearRepoEnMemoria();
    const { proveedor, enviados } = crearProveedorEspia();

    const servicio = crearServicioRegistro({
      repositorio: mem.repositorio,
      proveedorCorreo: proveedor,
      remitente: "Lockbridge Capital <notificaciones@lockbridge.pe>",
      exponerEnlaceSimulado: false,
      ahora: () => reloj,
      hashClave: async (pwd) => `hash:${pwd}`,
    });

    const registro = await servicio.registrarInversionista({
      payload: {
        nombres: "Ana Lucía",
        apellidos: "Torres Medina",
        email: "ana.torres@ejemplo.pe",
        telefono: "987654321",
        password: "PasswordSegura2026",
        confirmacion: "PasswordSegura2026",
        aceptaPrivacidad: true,
      },
      baseUrl: "http://localhost:3000",
      ipAddress: "127.0.0.1",
    });

    // En modo no-desarrollo no se expone el enlace en la respuesta HTTP
    expect(registro.enlaceVerificacionSimulado).toBeNull();
    expect(registro.correoEnviado).toBe(true);
    expect(enviados).toHaveLength(1);

    const token1 = extraerTokenDeCorreo(enviados[0]!);
    const hashEsperado = crypto.createHash("sha256").update(token1, "utf8").digest("hex");
    expect(hashEsperado).toBe(hashearTokenVerificacion(token1));

    // Solo hash SHA-256 en almacenamiento, nunca texto plano ni contraseña en auditoría
    const storedTokens = [...mem.tokens.values()];
    expect(storedTokens).toHaveLength(1);
    expect(storedTokens[0]!.value).toBe(hashEsperado);
    expect(storedTokens[0]!.value).not.toBe(token1);
    expect(JSON.stringify(mem.auditoria)).not.toContain(token1);
    expect(JSON.stringify(mem.auditoria)).not.toContain("PasswordSegura2026");

    // Correo duplicado devuelve 409
    await expect(
      servicio.registrarInversionista({
        payload: {
          nombres: "Ana",
          apellidos: "Torres",
          email: "ana.torres@ejemplo.pe",
          telefono: "987654321",
          password: "PasswordSegura2026",
          confirmacion: "PasswordSegura2026",
          aceptaPrivacidad: true,
        },
        baseUrl: "http://localhost:3000",
      }),
    ).rejects.toMatchObject({ status: 409, codigo: "CORREO_DUPLICADO" });

    // Reenvío invalida el token anterior
    await servicio.reenviarVerificacionCorreo({
      email: "ana.torres@ejemplo.pe",
      baseUrl: "http://localhost:3000",
    });
    expect(enviados).toHaveLength(2);
    const token2 = extraerTokenDeCorreo(enviados[1]!);
    await expect(servicio.verificarCorreo({ token: token1 })).rejects.toMatchObject({
      codigo: "TOKEN_INVALIDO",
    });

    // Verifica el token vigente una sola vez
    const verificado = await servicio.verificarCorreo({ token: token2 });
    expect(verificado.ok).toBe(true);
    expect(verificado.ficha.estadoAlta).toBe("EN_COMPLETADO");

    // Reuso del mismo token falla
    await expect(servicio.verificarCorreo({ token: token2 })).rejects.toMatchObject({
      codigo: "TOKEN_INVALIDO",
    });

    const actor = { id: registro.usuarioId, email: registro.email, rol: "INVERSIONISTA" };

    // No permite enviar a revisión antes de completar los 4 pasos
    await expect(servicio.enviarAltaARevision({ actor })).rejects.toMatchObject({
      codigo: "FICHA_INCOMPLETA",
    });

    // Guarda FichaCliente
    const conFicha = await servicio.guardarFichaCliente({
      actor,
      payload: {
        tipoDocumento: "DNI",
        numeroDocumento: "45128976",
        nombres: "Ana Lucía",
        apellidos: "Torres Medina",
        telefono: "+51 987 654 321",
        direccionCompleta: "Av. Primavera 1250, Surco",
        distrito: "Santiago de Surco",
        ciudad: "Lima",
        ocupacion: "Médica cirujana",
        origenFondos: "INGRESOS_TRABAJO",
        esPep: false,
      },
    });
    expect(conFicha.progreso.fichaCompleta).toBe(true);
    expect(conFicha.ficha?.vigenteHasta?.slice(0, 10)).toBe("2027-12-21");

    // Guarda PerfilInversionista
    const conPerfil = await servicio.guardarPerfilInversionista({
      actor,
      payload: {
        respuestas: {
          experiencia: "MAS_3_ANIOS",
          reaccionCaida: "MANTENGO",
          proporcionPatrimonio: "MENOS_20",
          horizonte: "MEDIO",
          objetivo: "EQUILIBRIO",
        },
      },
    });
    expect(conPerfil.perfil?.resultado).toBe("DINAMICO");

    // Guarda Cuenta de pagos
    const conCuenta = await servicio.guardarCuentaPagos({
      actor,
      payload: {
        bancoPago: "BCP",
        tipoCuentaPago: "AHORROS",
        monedaCuentaPago: "USD",
        numeroCuentaPago: "193-45872311-1-09",
        cciPago: "002-193-145872311109-12",
        titularCuentaPago: "Ana Lucía Torres Medina",
        titularidadConfirmada: true,
      },
    });
    expect(conCuenta.progreso.cuentaPagosCompleta).toBe(true);
    expect(conCuenta.progreso.puedeEnviarRevision).toBe(true);
    expect(conCuenta.tieneParticipeVinculado).toBe(false);

    // Verifica que cambiar el nombre en la ficha invalida la confirmación de titularidad
    const nombreCambiado = await servicio.guardarFichaCliente({
      actor,
      payload: {
        tipoDocumento: "DNI",
        numeroDocumento: "45128976",
        nombres: "Ana L.",
        apellidos: "Torres Medina",
        telefono: "+51 987 654 321",
        direccionCompleta: "Av. Primavera 1250, Surco",
        ocupacion: "Médica cirujana",
        origenFondos: "INGRESOS_TRABAJO",
        esPep: false,
      },
    });
    expect(nombreCambiado.ficha?.titularidadConfirmada).toBe(false);
    expect(nombreCambiado.progreso.cuentaPagosCompleta).toBe(false);

    // Restaura nombre y envía a revisión
    await servicio.guardarFichaCliente({
      actor,
      payload: {
        tipoDocumento: "DNI",
        numeroDocumento: "45128976",
        nombres: "Ana Lucía",
        apellidos: "Torres Medina",
        telefono: "+51 987 654 321",
        direccionCompleta: "Av. Primavera 1250, Surco",
        ocupacion: "Médica cirujana",
        origenFondos: "INGRESOS_TRABAJO",
        esPep: false,
      },
    });
    await servicio.guardarCuentaPagos({
      actor,
      payload: {
        bancoPago: "BCP",
        tipoCuentaPago: "AHORROS",
        monedaCuentaPago: "USD",
        numeroCuentaPago: "193-45872311-1-09",
        cciPago: "002-193-145872311109-12",
        titularCuentaPago: "Ana Lucía Torres Medina",
        titularidadConfirmada: true,
      },
    });

    const enviadoRevision = await servicio.enviarAltaARevision({ actor });
    expect(enviadoRevision.progreso.estadoAlta).toBe("PENDIENTE_VERIFICACION");
    expect(enviadoRevision.tieneParticipeVinculado).toBe(false);

    // No se puede reenviar cuando ya está en PENDIENTE_VERIFICACION
    await expect(servicio.enviarAltaARevision({ actor })).rejects.toMatchObject({
      status: 409,
      codigo: "ESTADO_INVALIDO",
    });

    // Verifica eventos de auditoría y enmascaramiento
    const acciones = mem.auditoria.map((a) => a.action);
    expect(acciones).toContain("REGISTRO_CUENTA_CREADA");
    expect(acciones).toContain("REGISTRO_CORREO_VERIFICACION_ENVIADO");
    expect(acciones).toContain("REGISTRO_CORREO_VERIFICACION_REENVIADO");
    expect(acciones).toContain("REGISTRO_CORREO_VERIFICADO");
    expect(acciones).toContain("FICHA_CLIENTE_GUARDADA");
    expect(acciones).toContain("PERFIL_INVERSIONISTA_GUARDADO");
    expect(acciones).toContain("CUENTA_PAGOS_GUARDADA");
    expect(acciones).toContain("ALTA_ENVIADA_REVISION");
    expect(JSON.stringify(mem.auditoria)).not.toContain("45128976");
    expect(JSON.stringify(mem.auditoria)).not.toContain("193-45872311-1-09");

    // Prueba de vencimiento en calcularProgresoAlta
    reloj = new Date("2028-01-15T12:00:00.000Z");
    const progresoVencido = calcularProgresoAlta({
      emailVerified: true,
      ficha: enviadoRevision.ficha,
      perfil: enviadoRevision.perfil,
      ahora: reloj,
    });
    expect(progresoVencido.fichaVencida).toBe(true);
  });

  it("rechaza token de verificación expirado", async () => {
    let reloj = new Date("2026-12-21T15:00:00.000Z");
    const mem = crearRepoEnMemoria();
    const { proveedor, enviados } = crearProveedorEspia();
    const servicio = crearServicioRegistro({
      repositorio: mem.repositorio,
      proveedorCorreo: proveedor,
      remitente: "Lockbridge Capital <notificaciones@lockbridge.pe>",
      ahora: () => reloj,
      hashClave: async (pwd) => `hash:${pwd}`,
    });

    await servicio.registrarInversionista({
      payload: {
        nombres: "Carlos",
        apellidos: "Quispe Ramos",
        email: "carlos.quispe@ejemplo.pe",
        telefono: "999888777",
        password: "PasswordSegura2026",
        confirmacion: "PasswordSegura2026",
        aceptaPrivacidad: true,
      },
      baseUrl: "http://localhost:3000",
    });

    const token = extraerTokenDeCorreo(enviados[0]!);
    reloj = new Date("2026-12-23T16:00:00.000Z");
    await expect(servicio.verificarCorreo({ token })).rejects.toMatchObject({
      codigo: "TOKEN_EXPIRADO",
    });
  });
});
