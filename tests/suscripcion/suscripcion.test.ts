import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Prisma } from "@prisma/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ErrorProveedorFirma,
  ProveedorFirmaEcert,
  ProveedorFirmaKeynua,
  ProveedorFirmaSimulado,
  ProveedorFirmaSovos,
  obtenerProveedorFirma,
  type ProveedorFirmaTipo,
  type TipoDocumentoSuscripcion,
} from "../../src/integrations/firma";
import type { UsuarioAcceso } from "../../src/lib/acceso";
import {
  ErrorSuscripcion,
  calcularCuotasEmitidas,
  construirContentDispositionSuscripcion,
  enmascararDocumentoCliente,
  generarCodigoReferenciaAporte,
  generarDocumentosSuscripcion,
  generarPdfDocumentoSuscripcion,
  validarClaveRutaSuscripcion,
  validarMontoSuscripcion,
  type EstadoSolicitudSuscripcion,
} from "../../src/lib/suscripcion";
import {
  crearAlmacenamientoSuscripciones,
  crearServicioSuscripcion,
  resolverDirectorioSuscripciones,
} from "../../src/server/suscripcion";
import type {
  EntradaAuditoriaSuscripcion,
  FichaClienteSuscripcionDb,
  FirmaDocumentoDb,
  FondoDisponibleDb,
  ParticipeSuscripcionDb,
  RepositorioSuscripcion,
  RepositorioSuscripcionTx,
  SolicitudConRelacionesDb,
} from "../../src/server/suscripcion/types";

const dirsTemporales: string[] = [];

async function crearDirTemp(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "lb-sub-test-"));
  dirsTemporales.push(dir);
  return dir;
}

afterEach(async () => {
  vi.restoreAllMocks();
  delete process.env.SEGUNDO_FACTOR_OBLIGATORIO;
  while (dirsTemporales.length > 0) {
    const dir = dirsTemporales.pop();
    if (dir) {
      await fs.rm(dir, { recursive: true, force: true });
    }
  }
});

interface EstadoMemoria {
  fondos: FondoDisponibleDb[];
  participes: ParticipeSuscripcionDb[];
  fichas: FichaClienteSuscripcionDb[];
  valoresCuota: Map<string, Prisma.Decimal>;
  solicitudes: Map<string, SolicitudConRelacionesDb>;
  documentos: Map<string, FirmaDocumentoDb>;
  suscripciones: {
    id: string;
    participeId: string;
    fondoId: string;
    monto: Prisma.Decimal;
    cuotas: Prisma.Decimal;
  }[];
  aportes: {
    id: string;
    suscripcionId: string;
    monto: Prisma.Decimal;
    valorCuotaUsado: Prisma.Decimal;
    cuotasEmitidas: Prisma.Decimal;
  }[];
  auditorias: EntradaAuditoriaSuscripcion[];
  contador: number;
}

function crearRepositorioEnMemoria(estado: EstadoMemoria): RepositorioSuscripcion {
  const construirTx = (): RepositorioSuscripcionTx => ({
    async crearSolicitud(datos) {
      for (const existente of estado.solicitudes.values()) {
        if (existente.codigoReferenciaAporte === datos.codigoReferenciaAporte) {
          throw Object.assign(new Error("Unique violation"), { code: "P2002" });
        }
      }
      estado.contador += 1;
      const id = `sol-${estado.contador}`;
      const fondo = estado.fondos.find((f) => f.id === datos.fondoId)!;
      const participe = estado.participes.find((p) => p.id === datos.participeId)!;
      const ficha = estado.fichas.find((f) => f.usuarioId === datos.usuarioId) ?? null;
      const cuenta =
        fondo.cuentasBancarias.find((c) => c.id === datos.cuentaDestinoFondoId) ?? null;
      const ahora = new Date("2026-12-22T01:00:00.000Z");

      const solicitud: SolicitudConRelacionesDb = {
        id,
        usuarioId: datos.usuarioId,
        participeId: datos.participeId,
        fondoId: datos.fondoId,
        monto: datos.monto,
        moneda: datos.moneda,
        estado: "PENDIENTE_FIRMA",
        cuentaDestinoFondoId: datos.cuentaDestinoFondoId,
        codigoReferenciaAporte: datos.codigoReferenciaAporte,
        firmadoEn: null,
        confirmadoPorId: null,
        confirmadoPorCorreo: null,
        confirmadoEn: null,
        suscripcionCreadaId: null,
        aporteCreadoId: null,
        observacionBackoffice: null,
        createdAt: ahora,
        updatedAt: ahora,
        usuario: {
          id: datos.usuarioId,
          name: participe.nombre,
          email: participe.correo,
          fichaCliente: ficha,
        },
        participe,
        fondo,
        cuentaDestinoFondo: cuenta,
        documentosFirmados: [],
      };
      estado.solicitudes.set(id, solicitud);
      return structuredCloneSolicitud(solicitud);
    },

    async buscarSolicitudPorId(solicitudId) {
      const sol = estado.solicitudes.get(solicitudId);
      return sol ? structuredCloneSolicitud(sol) : null;
    },

    async registrarFirmaDocumentosYAvanzar(datos) {
      const sol = estado.solicitudes.get(datos.solicitudId);
      if (!sol || (sol.estado !== "BORRADOR_DOCUMENTOS" && sol.estado !== "PENDIENTE_FIRMA")) {
        return false;
      }
      sol.estado = "PENDIENTE_APORTE";
      sol.firmadoEn = datos.firmadoEn;
      sol.updatedAt = datos.firmadoEn;
      const docs: FirmaDocumentoDb[] = datos.documentos.map((d) => {
        estado.contador += 1;
        const doc: FirmaDocumentoDb = {
          id: `fdoc-${estado.contador}`,
          solicitudId: datos.solicitudId,
          ...d,
          createdAt: datos.firmadoEn,
        };
        estado.documentos.set(doc.id, doc);
        return doc;
      });
      sol.documentosFirmados = docs;
      return true;
    },

    async buscarUltimoValorCuota(fondoId) {
      return estado.valoresCuota.get(fondoId) ?? null;
    },

    async confirmarAporteAtomico(datos) {
      const sol = estado.solicitudes.get(datos.solicitudId);
      if (!sol || sol.estado !== "PENDIENTE_APORTE") {
        return null;
      }
      estado.contador += 1;
      const suscripcionId = `sus-creada-${estado.contador}`;
      estado.contador += 1;
      const aporteId = `apo-creado-${estado.contador}`;

      estado.suscripciones.push({
        id: suscripcionId,
        participeId: datos.participeId,
        fondoId: datos.fondoId,
        monto: datos.monto,
        cuotas: datos.cuotasEmitidas,
      });
      estado.aportes.push({
        id: aporteId,
        suscripcionId,
        monto: datos.monto,
        valorCuotaUsado: datos.valorCuotaUsado,
        cuotasEmitidas: datos.cuotasEmitidas,
      });

      sol.estado = "CONFIRMADA";
      sol.confirmadoPorId = datos.confirmadoPorId;
      sol.confirmadoPorCorreo = datos.confirmadoPorCorreo;
      sol.confirmadoEn = datos.confirmadoEn;
      sol.observacionBackoffice = datos.observacionBackoffice;
      sol.suscripcionCreadaId = suscripcionId;
      sol.aporteCreadoId = aporteId;
      sol.updatedAt = datos.confirmadoEn;
      return { suscripcionId, aporteId };
    },

    async actualizarEstadoSolicitud(datos) {
      const sol = estado.solicitudes.get(datos.solicitudId);
      if (!sol || !datos.estadosEsperados.includes(sol.estado)) {
        return false;
      }
      sol.estado = datos.nuevoEstado;
      sol.observacionBackoffice = datos.observacionBackoffice;
      sol.updatedAt = new Date();
      return true;
    },

    async registrarAuditoria(entrada) {
      estado.auditorias.push(entrada);
    },
  });

  const base = construirTx();

  return {
    ...base,
    async buscarParticipePorUsuarioId(usuarioId) {
      // NUNCA buscar por correo
      return estado.participes.find((p) => p.usuarioId === usuarioId) ?? null;
    },
    async buscarFichaClientePorUsuarioId(usuarioId) {
      return estado.fichas.find((f) => f.usuarioId === usuarioId) ?? null;
    },
    async buscarFondoPorCodigo(codigo) {
      return estado.fondos.find((f) => f.codigo === codigo) ?? null;
    },
    async listarFondosAbiertosPublicados() {
      return estado.fondos.filter(
        (f) =>
          (f.estado === "EN_CAPTACION" || f.estado === "ACTIVO") &&
          Boolean(f.fichaPublica?.publicado),
      );
    },
    async listarSolicitudesPorUsuario(usuarioId) {
      return Array.from(estado.solicitudes.values())
        .filter((s) => s.usuarioId === usuarioId)
        .map(structuredCloneSolicitud);
    },
    async listarSolicitudesPorFondos(filtros) {
      return Array.from(estado.solicitudes.values())
        .filter((s) => {
          if (filtros.fondosIds && !filtros.fondosIds.includes(s.fondoId)) return false;
          if (filtros.fondoId && s.fondoId !== filtros.fondoId) return false;
          if (filtros.estado && s.estado !== filtros.estado) return false;
          return true;
        })
        .map(structuredCloneSolicitud);
    },
    async contarSolicitudesPorEstado(fondosIds) {
      const conteos: Record<EstadoSolicitudSuscripcion, number> = {
        BORRADOR_DOCUMENTOS: 0,
        PENDIENTE_FIRMA: 0,
        PENDIENTE_APORTE: 0,
        CONFIRMADA: 0,
        OBSERVADA: 0,
        ANULADA: 0,
      };
      for (const s of estado.solicitudes.values()) {
        if (!fondosIds || fondosIds.includes(s.fondoId)) {
          conteos[s.estado] += 1;
        }
      }
      return conteos;
    },
    async listarFondosPermitidosResumen(fondosIds) {
      return estado.fondos
        .filter((f) => !fondosIds || fondosIds.includes(f.id))
        .map((f) => ({ id: f.id, codigo: f.codigo, nombre: f.nombre, moneda: f.moneda }));
    },
    async buscarDocumentoFirmadoPorId(documentoId) {
      const doc = estado.documentos.get(documentoId);
      if (!doc) return null;
      const sol = estado.solicitudes.get(doc.solicitudId);
      if (!sol) return null;
      return {
        ...doc,
        solicitud: { id: sol.id, usuarioId: sol.usuarioId, fondoId: sol.fondoId },
      };
    },
    async enTransaccion<T>(fn: (tx: RepositorioSuscripcionTx) => Promise<T>): Promise<T> {
      return fn(construirTx());
    },
  };
}

function structuredCloneSolicitud(sol: SolicitudConRelacionesDb): SolicitudConRelacionesDb {
  return {
    ...sol,
    documentosFirmados: [...sol.documentosFirmados],
  };
}

function crearEscenarioBase() {
  const fondoPenFija: FondoDisponibleDb = {
    id: "fnd-and-01",
    codigo: "FND-AND-01",
    nombre: "Fondo Andino Renta Fija I",
    moneda: "PEN",
    tipoRenta: "FIJA",
    estado: "EN_CAPTACION",
    plazoMeses: 36,
    tasaObjetivo: new Prisma.Decimal("14.50"),
    fichaPublica: {
      publicado: true,
      montoMinimo: new Prisma.Decimal("25000.00"),
      moneda: "PEN",
      rentabilidadObjetivoPct: new Prisma.Decimal("14.50"),
      plazoMeses: 36,
      frecuenciaPagos: "Trimestral",
      resumenCorto: "Fondo de renta fija en soles.",
    },
    cuentasBancarias: [
      {
        id: "cta-and-01",
        fondoId: "fnd-and-01",
        banco: "BCP",
        moneda: "PEN",
        numeroEnmascarado: "BCP ···4102",
      },
    ],
    ultimoValorCuota: new Prisma.Decimal("113.28000000"),
  };

  const fondoUsdVar: FondoDisponibleDb = {
    id: "fnd-pac-02",
    codigo: "FND-PAC-02",
    nombre: "Fondo Pacífico Inmobiliario II",
    moneda: "USD",
    tipoRenta: "VARIABLE",
    estado: "ACTIVO",
    plazoMeses: 48,
    tasaObjetivo: new Prisma.Decimal("16.20"),
    fichaPublica: {
      publicado: true,
      montoMinimo: new Prisma.Decimal("10000.00"),
      moneda: "USD",
      rentabilidadObjetivoPct: new Prisma.Decimal("16.20"),
      plazoMeses: 48,
      frecuenciaPagos: "Al cierre de cada proyecto",
      resumenCorto: "Fondo de renta variable en dólares.",
    },
    cuentasBancarias: [
      {
        id: "cta-pac-01",
        fondoId: "fnd-pac-02",
        banco: "BBVA",
        moneda: "USD",
        numeroEnmascarado: "BBVA ···2745",
      },
    ],
    ultimoValorCuota: new Prisma.Decimal("115.85000000"),
  };

  const fondoLiquidado: FondoDisponibleDb = {
    ...fondoUsdVar,
    id: "fnd-liq-01",
    codigo: "FND-LIQ-01",
    nombre: "Fondo Liquidado I",
    estado: "LIQUIDADO",
  };

  const fondoNoPublicado: FondoDisponibleDb = {
    ...fondoPenFija,
    id: "fnd-np-01",
    codigo: "FND-NP-01",
    nombre: "Fondo Borrador",
    fichaPublica: { ...fondoPenFija.fichaPublica!, publicado: false },
  };

  const estado: EstadoMemoria = {
    fondos: [fondoPenFija, fondoUsdVar, fondoLiquidado, fondoNoPublicado],
    participes: [
      {
        id: "prt-01",
        usuarioId: "usr-inv-1",
        tipoPersona: "NATURAL",
        nombre: "Ana Lucía Torres",
        documentoEnmascarado: "DNI ····8976",
        correo: "ana@ejemplo.pe",
      },
      {
        id: "prt-sin-vinculo",
        usuarioId: null,
        tipoPersona: "NATURAL",
        nombre: "Luis Huérfano",
        documentoEnmascarado: "DNI ····1111",
        correo: "sinvinculo@ejemplo.pe",
      },
    ],
    fichas: [
      {
        id: "fic-1",
        usuarioId: "usr-inv-1",
        estadoAlta: "APROBADO",
        tipoDocumento: "DNI",
        numeroDocumento: "45128976",
        nombres: "Ana Lucía",
        apellidos: "Torres",
        razonSocial: null,
        direccionCompleta: "Av. Primavera 1250, Surco, Lima",
        origenFondos: "AHORROS",
        esPep: false,
      },
      {
        id: "fic-sin-vinculo",
        usuarioId: "usr-inv-sin-participe",
        estadoAlta: "APROBADO",
        tipoDocumento: "DNI",
        numeroDocumento: "40001111",
        nombres: "Luis",
        apellidos: "Huérfano",
        razonSocial: null,
        direccionCompleta: "Lima",
        origenFondos: "INGRESOS_TRABAJO",
        esPep: false,
      },
      {
        id: "fic-pendiente",
        usuarioId: "usr-inv-pendiente",
        estadoAlta: "PENDIENTE_VERIFICACION",
        tipoDocumento: "DNI",
        numeroDocumento: "40002222",
        nombres: "María",
        apellidos: "Pendiente",
        razonSocial: null,
        direccionCompleta: "Lima",
        origenFondos: "AHORROS",
        esPep: false,
      },
    ],
    valoresCuota: new Map([
      ["fnd-and-01", new Prisma.Decimal("113.28000000")],
      ["fnd-pac-02", new Prisma.Decimal("115.85000000")],
    ]),
    solicitudes: new Map(),
    documentos: new Map(),
    suscripciones: [],
    aportes: [],
    auditorias: [],
    contador: 0,
  };

  return estado;
}

const INV_1: UsuarioAcceso = {
  id: "usr-inv-1",
  email: "ana@ejemplo.pe",
  nombre: "Ana Lucía Torres",
  rol: "INVERSIONISTA",
  twoFactorEnabled: false,
  asignaciones: [],
};

const INV_2: UsuarioAcceso = {
  id: "usr-inv-2",
  email: "otro@ejemplo.pe",
  nombre: "Otro Inversionista",
  rol: "INVERSIONISTA",
  twoFactorEnabled: false,
  asignaciones: [],
};

const INV_SIN_PARTICIPE: UsuarioAcceso = {
  id: "usr-inv-sin-participe",
  email: "sinvinculo@ejemplo.pe",
  nombre: "Luis Huérfano",
  rol: "INVERSIONISTA",
  twoFactorEnabled: false,
  asignaciones: [],
};

const INV_PENDIENTE: UsuarioAcceso = {
  id: "usr-inv-pendiente",
  email: "pendiente@ejemplo.pe",
  nombre: "María Pendiente",
  rol: "INVERSIONISTA",
  twoFactorEnabled: false,
  asignaciones: [],
};

const ADMIN: UsuarioAcceso = {
  id: "usr-admin",
  email: "admin@ejemplo.pe",
  nombre: "Lucía Mendoza",
  rol: "ADMIN",
  twoFactorEnabled: true,
  asignaciones: [],
};

const BO_ANDINO: UsuarioAcceso = {
  id: "usr-bo-and",
  email: "bo.and@ejemplo.pe",
  nombre: "Carlos Paredes",
  rol: "BACKOFFICE",
  twoFactorEnabled: true,
  asignaciones: [{ fondoId: "fnd-and-01", rol: "BACKOFFICE" }],
};

const BO_SIN_FONDO: UsuarioAcceso = {
  id: "usr-bo-otro",
  email: "bo.otro@ejemplo.pe",
  nombre: "Otro Operador",
  rol: "BACKOFFICE",
  twoFactorEnabled: true,
  asignaciones: [{ fondoId: "fnd-otro", rol: "BACKOFFICE" }],
};

describe("adaptadores de firma electrónica", () => {
  it("selecciona SIMULADO por defecto y los esqueletos por FIRMA_PROVEEDOR", () => {
    expect(obtenerProveedorFirma({})).toBeInstanceOf(ProveedorFirmaSimulado);
    expect(obtenerProveedorFirma({ FIRMA_PROVEEDOR: "simulado" }).tipo).toBe("SIMULADO");
    expect(obtenerProveedorFirma({ FIRMA_PROVEEDOR: "KEYNUA" })).toBeInstanceOf(
      ProveedorFirmaKeynua,
    );
    expect(obtenerProveedorFirma({ FIRMA_PROVEEDOR: "sovos" })).toBeInstanceOf(ProveedorFirmaSovos);
    expect(obtenerProveedorFirma({ FIRMA_PROVEEDOR: "ecert" })).toBeInstanceOf(ProveedorFirmaEcert);
    expect(() => obtenerProveedorFirma({ FIRMA_PROVEEDOR: "desconocido" })).toThrowError(
      ErrorProveedorFirma,
    );
  });

  it("los proveedores en evaluación lanzan PROVEEDOR_NO_CONFIGURADO sin llamar HTTP", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const entrada = {
      solicitudId: "sol-1",
      fondoCodigo: "FND-AND-01",
      fondoNombre: "Fondo Andino",
      monto: "30000.00",
      moneda: "PEN" as const,
      codigoReferenciaAporte: "LB-FNDAND01-ABCD1234",
      firmante: {
        nombre: "Ana Torres",
        documentoEnmascarado: "DNI ····8976",
        correo: "ana@ejemplo.pe",
        ipAddress: "127.0.0.1",
      },
      documentos: [],
    };

    for (const tipo of ["keynua", "sovos", "ecert"] as const) {
      const proveedor = obtenerProveedorFirma({ FIRMA_PROVEEDOR: tipo });
      await expect(proveedor.iniciarYConfirmarFirma(entrada)).rejects.toMatchObject({
        codigo: "PROVEEDOR_NO_CONFIGURADO",
      });
    }
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("simulado devuelve referencia, timestamp y hash SHA-256 coincidente sin red externa", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const simulado = new ProveedorFirmaSimulado();
    const res = await simulado.iniciarYConfirmarFirma({
      solicitudId: "sol-99",
      fondoCodigo: "FND-AND-01",
      fondoNombre: "Fondo Andino",
      monto: "30000.00",
      moneda: "PEN",
      codigoReferenciaAporte: "LB-FNDAND01-XYZ123",
      firmante: {
        nombre: "Ana Torres",
        documentoEnmascarado: "DNI ····8976",
        correo: "ana@ejemplo.pe",
        ipAddress: null,
      },
      documentos: [
        {
          tipo: "CONTRATO_SUSCRIPCION",
          titulo: "Contrato",
          nombreArchivo: "contrato.pdf",
          mimeType: "application/pdf",
          contenido: Buffer.from("%PDF-1.4\nprueba\n%%EOF\n", "latin1"),
        },
      ],
    });

    expect(res.proveedor).toBe("SIMULADO");
    expect(res.referenciaSobre).toMatch(/^SIM-FIRMA-/);
    expect(res.documentos).toHaveLength(1);
    const doc = res.documentos[0]!;
    const hashEsperado = crypto.createHash("sha256").update(doc.contenidoFirmado).digest("hex");
    expect(doc.hashSha256).toBe(hashEsperado);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe("plantillas, PDF y validaciones de dominio", () => {
  it("diferencia contrato por tipoRenta (FIJA/VARIABLE) y moneda (PEN/USD) sin palabras prohibidas", () => {
    const base = {
      solicitudId: "sol-1",
      codigoReferenciaAporte: "LB-FNDAND01-TEST1234",
      fecha: new Date("2026-12-22T00:00:00.000Z"),
      fondoCodigo: "FND-AND-01",
      fondoNombre: "Fondo Andino Renta Fija I",
      fondoPlazoMeses: 36,
      fondoTasaObjetivoPct: "14.50",
      frecuenciaPagos: "Trimestral",
      monto: "30000.00",
      cuentaBanco: "BCP",
      cuentaNumeroEnmascarado: "BCP ···4102",
      firmanteNombre: "Ana Lucía Torres",
      firmanteTipoPersona: "NATURAL" as const,
      firmanteDocumentoEnmascarado: enmascararDocumentoCliente("DNI", "45128976"),
      firmanteCorreo: "ana@ejemplo.pe",
      firmanteDireccion: "Av. Primavera 1250",
      firmanteOrigenFondos: "AHORROS",
      firmanteEsPep: false,
    };

    const docsFijaPen = generarDocumentosSuscripcion({
      ...base,
      fondoMoneda: "PEN",
      fondoTipoRenta: "FIJA",
    });
    const docsVarUsd = generarDocumentosSuscripcion({
      ...base,
      fondoCodigo: "FND-PAC-02",
      fondoNombre: "Fondo Pacífico II",
      fondoMoneda: "USD",
      fondoTipoRenta: "VARIABLE",
    });

    expect(docsFijaPen).toHaveLength(3);
    expect(docsVarUsd).toHaveLength(3);

    const textoFija = JSON.stringify(docsFijaPen);
    const textoVar = JSON.stringify(docsVarUsd);

    expect(textoFija).toContain("renta fija");
    expect(textoFija).toContain("soles (PEN)");
    expect(textoFija).toContain("DNI ····8976");
    expect(textoFija).not.toContain("45128976");

    expect(textoVar).toContain("renta variable");
    expect(textoVar).toContain("dólares de los Estados Unidos de América (USD)");
    expect(textoVar).toContain("cascada");

    const prohibidas = [
      "fondos privados",
      "fondo privado",
      "no supervisado",
      "oferta privada",
      "rentabilidad garantizada",
      "sin riesgo",
      "inversión segura",
      "asamblea",
      "factoring",
    ];
    for (const palabra of prohibidas) {
      expect(textoFija.toLowerCase()).not.toContain(palabra);
      expect(textoVar.toLowerCase()).not.toContain(palabra);
    }

    const pdfBuffer = generarPdfDocumentoSuscripcion(docsFijaPen[0]!, {
      proveedor: "SIMULADO" as ProveedorFirmaTipo,
      referenciaExterna: "SIM-FIRMA-TEST-DOC-1",
      firmadoEn: new Date("2026-12-22T01:00:00.000Z"),
      firmanteNombre: "Ana Lucía Torres",
      firmanteDocumentoEnmascarado: "DNI ····8976",
    });
    const pdfTexto = pdfBuffer.toString("latin1");
    expect(pdfTexto.startsWith("%PDF-1.4\n")).toBe(true);
    expect(pdfTexto.trimEnd().endsWith("%%EOF")).toBe(true);
    expect(pdfTexto).toContain("xref");
    expect(pdfTexto).toContain("CONSTANCIA DE FIRMA ELECTRONICA");
  });

  it("calcula cuotas con Prisma.Decimal (ROUND_HALF_UP a 8 decimales) y valida rutas y montos", () => {
    expect(calcularCuotasEmitidas("30000.00", "113.28000000").toFixed(8)).toBe("264.83050847");
    expect(calcularCuotasEmitidas("10000.00", "3.00000000").toFixed(8)).toBe("3333.33333333");
    expect(generarCodigoReferenciaAporte("FND-AND-01", "ab12cd34")).toBe("LB-FNDAND01-AB12CD34");

    expect(
      validarMontoSuscripcion({
        monto: "25,000.00",
        monedaFondo: "PEN",
        montoMinimo: "25000.00",
      }).toFixed(2),
    ).toBe("25000.00");

    expect(() =>
      validarMontoSuscripcion({
        monto: "24999.99",
        monedaFondo: "PEN",
        montoMinimo: "25000.00",
      }),
    ).toThrowError(ErrorSuscripcion);

    expect(() =>
      validarMontoSuscripcion({
        monto: "30000.00",
        monedaFondo: "PEN",
        monedaSolicitada: "USD",
        montoMinimo: "25000.00",
      }),
    ).toThrowError(ErrorSuscripcion);

    expect(validarClaveRutaSuscripcion("suscripciones/sol-1/contrato-abc.pdf")).toBe(
      "suscripciones/sol-1/contrato-abc.pdf",
    );
    for (const mala of [
      "../secretos.pdf",
      "/etc/passwd",
      "suscripciones/../otra/a.pdf",
      "identidad/sol-1/a.pdf",
      "suscripciones\\sol-1\\a.pdf",
      "suscripciones/sol-1/a\0.pdf",
    ]) {
      expect(() => validarClaveRutaSuscripcion(mala)).toThrowError(ErrorSuscripcion);
    }

    expect(construirContentDispositionSuscripcion('mi"archivo\r\n.pdf')).toContain("attachment;");
    expect(() =>
      resolverDirectorioSuscripciones({ STORAGE_LOCAL_DIR: path.resolve("public/sub") }),
    ).toThrowError(ErrorSuscripcion);
  });
});

describe("servicioSuscripcion · reglas de negocio y seguridad", () => {
  it("resuelve Participe exclusivamente por usuarioId y exige alta APROBADO", async () => {
    const dir = await crearDirTemp();
    const estado = crearEscenarioBase();
    const servicio = crearServicioSuscripcion({
      repositorio: crearRepositorioEnMemoria(estado),
      almacenamiento: crearAlmacenamientoSuscripciones(dir),
      obtenerProveedor: () => new ProveedorFirmaSimulado(),
    });

    // Aunque existe un partícipe con correo sinvinculo@ejemplo.pe y usuarioId: null, DEBE rechazar.
    await expect(
      servicio.crearSolicitudSuscripcion(INV_SIN_PARTICIPE, {
        fondoCodigo: "FND-AND-01",
        monto: "30000.00",
      }),
    ).rejects.toMatchObject({
      codigo: "PARTICIPE_NO_VINCULADO",
      status: 403,
    });

    // Alta no aprobada -> 403
    await expect(
      servicio.crearSolicitudSuscripcion(INV_PENDIENTE, {
        fondoCodigo: "FND-AND-01",
        monto: "30000.00",
      }),
    ).rejects.toMatchObject({
      codigo: "ALTA_NO_APROBADA",
      status: 403,
    });
  });

  it("valida fondo abierto/publicado y monto mínimo en servidor", async () => {
    const dir = await crearDirTemp();
    const estado = crearEscenarioBase();
    const servicio = crearServicioSuscripcion({
      repositorio: crearRepositorioEnMemoria(estado),
      almacenamiento: crearAlmacenamientoSuscripciones(dir),
      obtenerProveedor: () => new ProveedorFirmaSimulado(),
    });

    await expect(
      servicio.crearSolicitudSuscripcion(INV_1, {
        fondoCodigo: "FND-LIQ-01",
        monto: "20000.00",
      }),
    ).rejects.toMatchObject({ codigo: "FONDO_NO_DISPONIBLE" });

    await expect(
      servicio.crearSolicitudSuscripcion(INV_1, {
        fondoCodigo: "FND-NP-01",
        monto: "50000.00",
      }),
    ).rejects.toMatchObject({ codigo: "FONDO_NO_DISPONIBLE" });

    await expect(
      servicio.crearSolicitudSuscripcion(INV_1, {
        fondoCodigo: "FND-AND-01",
        monto: "1000.00",
      }),
    ).rejects.toMatchObject({ codigo: "MONTO_INVALIDO" });
  });

  it("ejecuta flujo repetible completo, mantiene privacidad y recién crea Suscripcion/Aporte al confirmar backoffice", async () => {
    const dir = await crearDirTemp();
    const estado = crearEscenarioBase();
    let seq = 0;
    const servicio = crearServicioSuscripcion({
      repositorio: crearRepositorioEnMemoria(estado),
      almacenamiento: crearAlmacenamientoSuscripciones(dir),
      obtenerProveedor: () => new ProveedorFirmaSimulado(),
      generarSufijo: () => `S00000${(seq += 1)}`,
    });

    // 1. Inversionista crea 2 solicitudes (flujo repetible en 2 fondos distintos)
    const sol1 = await servicio.crearSolicitudSuscripcion(INV_1, {
      fondoCodigo: "FND-AND-01",
      monto: "30000.00",
      ipAddress: "127.0.0.1",
    });
    const sol2 = await servicio.crearSolicitudSuscripcion(INV_1, {
      fondoCodigo: "FND-PAC-02",
      monto: "15000.00",
    });
    expect(sol1.estado).toBe("PENDIENTE_FIRMA");
    expect(sol2.estado).toBe("PENDIENTE_FIRMA");
    expect(sol1.codigoReferenciaAporte).not.toBe(sol2.codigoReferenciaAporte);

    // 2. Firma requiere aceptación explícita
    await expect(
      servicio.firmarSolicitudSuscripcion(INV_1, sol1.id, { aceptaDocumentos: false }),
    ).rejects.toMatchObject({ codigo: "ACEPTACION_REQUERIDA" });

    // 3. Firma los 3 documentos de sol1
    const firmada1 = await servicio.firmarSolicitudSuscripcion(INV_1, sol1.id, {
      aceptaDocumentos: true,
      ipAddress: "127.0.0.1",
    });
    expect(firmada1.estado).toBe("PENDIENTE_APORTE");
    expect(firmada1.documentosFirmados).toHaveLength(3);
    expect(firmada1.cuentaDestino?.banco).toBe("BCP");

    const tiposFirmados = new Set<TipoDocumentoSuscripcion>(
      firmada1.documentosFirmados.map((d) => d.tipo),
    );
    expect(tiposFirmados.size).toBe(3);

    // Todavía NO deben existir Suscripcion ni Aporte
    expect(estado.suscripciones).toHaveLength(0);
    expect(estado.aportes).toHaveLength(0);

    // Archivos guardados bajo dir/suscripciones/...
    const primerDoc = firmada1.documentosFirmados[0]!;
    const docMemoria = estado.documentos.get(primerDoc.id)!;
    expect(docMemoria.ruta.startsWith("suscripciones/")).toBe(true);
    const bytesEnDisco = await fs.readFile(path.join(dir, ...docMemoria.ruta.split("/")));
    expect(crypto.createHash("sha256").update(bytesEnDisco).digest("hex")).toBe(
      docMemoria.hashSha256,
    );

    // 4. Privacidad de descarga: dueño OK, otro inversionista 403, backoffice no asignado 403, asignado y admin OK
    const descDueno = await servicio.descargarDocumentoFirmado(INV_1, primerDoc.id);
    expect(descDueno.buffer.byteLength).toBeGreaterThan(100);

    await expect(servicio.descargarDocumentoFirmado(INV_2, primerDoc.id)).rejects.toMatchObject({
      status: 403,
    });

    await expect(
      servicio.descargarDocumentoFirmado(BO_SIN_FONDO, primerDoc.id),
    ).rejects.toMatchObject({ status: 403 });

    const descBoAsignado = await servicio.descargarDocumentoFirmado(BO_ANDINO, primerDoc.id);
    expect(descBoAsignado.hashSha256).toBe(docMemoria.hashSha256);

    const descAdmin = await servicio.descargarDocumentoFirmado(ADMIN, primerDoc.id);
    expect(descAdmin.hashSha256).toBe(docMemoria.hashSha256);

    // 5. Backoffice no asignado no puede confirmar
    await expect(
      servicio.confirmarAporteSolicitud(BO_SIN_FONDO, sol1.id, {
        fechaAporte: "2026-12-22",
      }),
    ).rejects.toMatchObject({ status: 403 });

    // 6. Backoffice asignado confirma -> recién crea Suscripcion y Aporte
    const confirmada = await servicio.confirmarAporteSolicitud(BO_ANDINO, sol1.id, {
      fechaAporte: "2026-12-22",
      observacion: "Abono verificado en BCP",
    });
    expect(confirmada.estado).toBe("CONFIRMADA");
    expect(estado.suscripciones).toHaveLength(1);
    expect(estado.aportes).toHaveLength(1);
    expect(estado.aportes[0]!.valorCuotaUsado.toFixed(8)).toBe("113.28000000");
    expect(estado.aportes[0]!.cuotasEmitidas.toFixed(8)).toBe("264.83050847");

    // 7. No permite doble confirmación ni anular una confirmada
    await expect(
      servicio.confirmarAporteSolicitud(BO_ANDINO, sol1.id, { fechaAporte: "2026-12-22" }),
    ).rejects.toMatchObject({ codigo: "ESTADO_INVALIDO" });

    await expect(
      servicio.anularSolicitud(BO_ANDINO, sol1.id, { observacion: "Intento de anular" }),
    ).rejects.toMatchObject({ codigo: "ESTADO_INVALIDO" });

    // 8. Observar y anular la segunda solicitud (ADMIN)
    const observada = await servicio.observarSolicitud(ADMIN, sol2.id, {
      observacion: "Monto pendiente de validación con cliente",
    });
    expect(observada.estado).toBe("OBSERVADA");
    const anulada = await servicio.anularSolicitud(ADMIN, sol2.id, {
      observacion: "Solicitud reemplazada por una nueva",
    });
    expect(anulada.estado).toBe("ANULADA");

    // 9. Auditoría registrada para cada acción sin DNI crudo
    const acciones = estado.auditorias.map((a) => a.action);
    expect(acciones).toContain("SUSCRIPCION_SOLICITUD_CREADA");
    expect(acciones).toContain("SUSCRIPCION_DOCUMENTOS_FIRMADOS");
    expect(acciones).toContain("SUSCRIPCION_DOCUMENTO_DESCARGADO");
    expect(acciones).toContain("SUSCRIPCION_APORTE_CONFIRMADO");
    expect(acciones).toContain("SUSCRIPCION_SOLICITUD_OBSERVADA");
    expect(acciones).toContain("SUSCRIPCION_SOLICITUD_ANULADA");
    expect(JSON.stringify(estado.auditorias)).not.toContain("45128976");
  });

  it("exige segundo factor mediante debeConfigurarSegundoFactor cuando está activo", async () => {
    process.env.SEGUNDO_FACTOR_OBLIGATORIO = "true";
    const dir = await crearDirTemp();
    const estado = crearEscenarioBase();
    const servicio = crearServicioSuscripcion({
      repositorio: crearRepositorioEnMemoria(estado),
      almacenamiento: crearAlmacenamientoSuscripciones(dir),
      obtenerProveedor: () => new ProveedorFirmaSimulado(),
    });

    const boSin2fa: UsuarioAcceso = { ...BO_ANDINO, twoFactorEnabled: false };
    await expect(servicio.listarSolicitudesBackoffice(boSin2fa)).rejects.toMatchObject({
      status: 403,
    });
  });

  it("detecta manipulación de archivo en disco al descargar", async () => {
    const dir = await crearDirTemp();
    const estado = crearEscenarioBase();
    const servicio = crearServicioSuscripcion({
      repositorio: crearRepositorioEnMemoria(estado),
      almacenamiento: crearAlmacenamientoSuscripciones(dir),
      obtenerProveedor: () => new ProveedorFirmaSimulado(),
    });

    const sol = await servicio.crearSolicitudSuscripcion(INV_1, {
      fondoCodigo: "FND-AND-01",
      monto: "30000.00",
    });
    const firmada = await servicio.firmarSolicitudSuscripcion(INV_1, sol.id, {
      aceptaDocumentos: true,
    });
    const docId = firmada.documentosFirmados[0]!.id;
    const docMem = estado.documentos.get(docId)!;
    await fs.writeFile(path.join(dir, ...docMem.ruta.split("/")), Buffer.from("alterado"));

    await expect(servicio.descargarDocumentoFirmado(INV_1, docId)).rejects.toMatchObject({
      codigo: "INTEGRIDAD_ARCHIVO",
      status: 500,
    });
  });
});
