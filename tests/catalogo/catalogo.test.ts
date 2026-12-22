import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { AlmacenamientoArchivos } from "../../src/integrations/almacenamiento";
import type { UsuarioAcceso } from "../../src/lib/acceso";
import {
  AVISO_SIMULADOR_REFERENCIAL,
  ErrorValidacionFichaPublica,
  calcularComposicionFondo,
  calcularLtvOperacionCatalogo,
  calcularPromedioPonderadoDecimal,
  construirChipsMontoSimulacion,
  simularRetornoObjetivo,
  validarEntradaFichaPublica,
  type EstadoAltaCatalogo,
} from "../../src/lib/catalogo";
import {
  ErrorAltaRequeridaCatalogo,
  ErrorAutenticacionCatalogo,
  ErrorCatalogoNoEncontrado,
  ErrorIntegridadCatalogo,
  ErrorPermisoCatalogo,
  ErrorValidacionCatalogo,
  crearServicioCatalogo,
  type DetalleOperativoFondoInterno,
  type DocumentoCatalogoArchivoInterno,
  type FondoParaEdicionInterno,
  type FondoPublicadoInterno,
  type GuardarFichaPersistidaInput,
  type RegistroAuditoriaCatalogo,
  type RepositorioCatalogo,
} from "../../src/server/catalogo";
import { calcularSha256 } from "../../src/server/documentos/validacion";

function crearUsuario(overrides: Partial<UsuarioAcceso> = {}): UsuarioAcceso {
  return {
    id: "usr-inv-1",
    email: "inversionista@ejemplo.pe",
    nombre: "Diego Morales",
    rol: "INVERSIONISTA",
    twoFactorEnabled: false,
    requiereCambioClave: false,
    asignaciones: [],
    ...overrides,
  };
}

function crearFondoPublicado(
  overrides: Partial<FondoPublicadoInterno> = {},
): FondoPublicadoInterno {
  return {
    fondoId: "fnd-and-01",
    codigo: "FND-AND-01",
    nombre: "Fondo Andino Renta Fija I",
    monedaFondo: "PEN",
    tipoRenta: "FIJA",
    estado: "ACTIVO",
    ficha: {
      id: "fpf-01",
      publicado: true,
      resumenCorto: "Cartera de préstamos empresariales respaldada por garantías hipotecarias.",
      tesis: "Financiamiento a empresas formales con flujos verificables y garantía real.",
      estructura: "Partícipes suscriben cuotas.\nLockbridge administra el fondo.",
      preguntasFrecuentesJson: [
        { pregunta: "¿Cuándo recibo pagos?", respuesta: "Según el cronograma trimestral." },
      ],
      montoMinimo: "25000.00",
      moneda: "PEN",
      rentabilidadObjetivoPct: "14.50",
      plazoMeses: 36,
      trackRecordResumen: "Fondo previo liquidado con cumplimiento íntegro del cronograma.",
      frecuenciaPagos: "Trimestral",
      publicadoEn: new Date("2026-12-20T00:00:00.000Z"),
      actualizadoPorCorreo: "admin@ejemplo.pe",
      updatedAt: new Date("2026-12-20T00:00:00.000Z"),
    },
    ...overrides,
  };
}

function crearFixtureServidor(opciones?: {
  estadoAlta?: EstadoAltaCatalogo | null;
  fondos?: FondoPublicadoInterno[];
  fondoEdicion?: FondoParaEdicionInterno | null;
  detalle?: DetalleOperativoFondoInterno;
  documentosArchivo?: Record<string, DocumentoCatalogoArchivoInterno>;
  archivosBytes?: Record<string, Buffer>;
}) {
  const fondos = opciones?.fondos ?? [
    crearFondoPublicado(),
    crearFondoPublicado({
      fondoId: "fnd-oculto",
      codigo: "FND-OCU-01",
      nombre: "Fondo No Publicado",
      ficha: {
        ...crearFondoPublicado().ficha,
        id: "fpf-02",
        publicado: false,
      },
    }),
  ];

  const auditorias: RegistroAuditoriaCatalogo[] = [];
  const estadoAlta = opciones?.estadoAlta === undefined ? "APROBADO" : opciones.estadoAlta;
  const fondoEdicionInicial: FondoParaEdicionInterno | null =
    opciones?.fondoEdicion === undefined
      ? {
          id: "fnd-and-01",
          codigo: "FND-AND-01",
          nombre: "Fondo Andino Renta Fija I",
          moneda: "PEN",
          plazoMeses: 36,
          tasaObjetivo: "14.50",
          fichaPublica: null,
        }
      : opciones.fondoEdicion;

  let fondoEdicionActual = fondoEdicionInicial;

  const detalle: DetalleOperativoFondoInterno = opciones?.detalle ?? {
    ltvAlertaPct: "65.00",
    ltvTopePct: "75.00",
    operaciones: [
      {
        id: "opr-1",
        nombre: "Operación Alpha",
        tipo: "PRESTAMO",
        estado: "VIGENTE",
        moneda: "PEN",
        monto: "1200000.00",
        plazoMeses: 24,
        tasaAnual: "14.50",
        tirProyecto: "15.10",
        ltv: null,
        garantiaResumen: "Hipoteca primer rango",
        originadorRazonSocial: "Textil Valle Sur SAC",
        garantias: [
          {
            id: "gar-1",
            tipo: "HIPOTECA",
            titulo: "Hipoteca planta Ate",
            detalle: "Partida SUNARP ficticia",
            moneda: "PEN",
            valorDeclarado: "2500000.00",
            tasacionVigente: "2200000.00",
            fechaTasacion: new Date("2026-10-15T00:00:00.000Z"),
            estado: "INSCRITA_SUNARP",
            computaEnLtv: true,
          },
          {
            id: "gar-liberada",
            tipo: "PAGARE",
            titulo: "Pagaré antiguo",
            detalle: "Liberado",
            moneda: "PEN",
            valorDeclarado: null,
            tasacionVigente: null,
            fechaTasacion: null,
            estado: "LIBERADA",
            computaEnLtv: false,
          },
        ],
        cuotasProyecto: [
          {
            numero: 1,
            fechaVencimiento: new Date("2026-11-15T00:00:00.000Z"),
            capital: "200000.00",
            interes: "36000.00",
            moneda: "PEN",
            estado: "PAGADA",
            pagadoEn: new Date("2026-11-15T00:00:00.000Z"),
          },
          {
            numero: 2,
            fechaVencimiento: new Date("2027-02-15T00:00:00.000Z"),
            capital: "200000.00",
            interes: "30000.00",
            moneda: "PEN",
            estado: "PENDIENTE",
            pagadoEn: null,
          },
        ],
      },
      {
        id: "opr-2",
        nombre: "Operación Beta",
        tipo: "TITULIZACION_FIJA",
        estado: "VIGENTE",
        moneda: "PEN",
        monto: "800000.00",
        plazoMeses: 24,
        tasaAnual: "14.00",
        tirProyecto: "14.80",
        ltv: "50.00",
        garantiaResumen: "Fideicomiso de flujos",
        originadorRazonSocial: "Agroindustria Mantaro SAC",
        garantias: [],
        cuotasProyecto: [],
      },
    ],
    documentos: [
      {
        id: "doc-visible",
        codigoDocumento: "REG-001",
        tipo: "REGLAMENTO",
        nombre: "Reglamento de participación",
        nombreArchivo: "reglamento.pdf",
        mimeType: "application/pdf",
        tamanoBytes: 2048,
        version: 1,
        createdAtIso: "2026-12-01T00:00:00.000Z",
      },
    ],
  };

  const contenidoPdf = Buffer.from("%PDF-1.4\nLockbridge catalogo test\n");
  const hashPdf = calcularSha256(contenidoPdf);
  const documentosArchivo = opciones?.documentosArchivo ?? {
    "doc-visible": {
      id: "doc-visible",
      fondoId: "fnd-and-01",
      fondoCodigo: "FND-AND-01",
      codigoDocumento: "REG-001",
      nombre: "Reglamento de participación",
      nombreArchivo: "reglamento.pdf",
      mimeType: "application/pdf",
      tamanoBytes: contenidoPdf.byteLength,
      version: 1,
      ruta: "documentos/fnd-and-01/REG-001/v1.pdf",
      hashSha256: hashPdf,
      esActual: true,
      visibleParaInversionistas: true,
      fichaPublicada: true,
    },
    "doc-interno": {
      id: "doc-interno",
      fondoId: "fnd-and-01",
      fondoCodigo: "FND-AND-01",
      codigoDocumento: "INT-001",
      nombre: "Informe interno",
      nombreArchivo: "interno.pdf",
      mimeType: "application/pdf",
      tamanoBytes: contenidoPdf.byteLength,
      version: 1,
      ruta: "documentos/fnd-and-01/INT-001/v1.pdf",
      hashSha256: hashPdf,
      esActual: true,
      visibleParaInversionistas: false,
      fichaPublicada: true,
    },
    "doc-otro-fondo": {
      id: "doc-otro-fondo",
      fondoId: "fnd-pac-02",
      fondoCodigo: "FND-PAC-02",
      codigoDocumento: "REG-002",
      nombre: "Otro fondo",
      nombreArchivo: "otro.pdf",
      mimeType: "application/pdf",
      tamanoBytes: contenidoPdf.byteLength,
      version: 1,
      ruta: "documentos/fnd-pac-02/REG-002/v1.pdf",
      hashSha256: hashPdf,
      esActual: true,
      visibleParaInversionistas: true,
      fichaPublicada: true,
    },
  };

  const archivosBytes = opciones?.archivosBytes ?? {
    "documentos/fnd-and-01/REG-001/v1.pdf": contenidoPdf,
    "documentos/fnd-and-01/INT-001/v1.pdf": contenidoPdf,
    "documentos/fnd-pac-02/REG-002/v1.pdf": contenidoPdf,
  };

  const obtenerDetalleOperativoFondo = vi.fn(async () => detalle);

  const repositorio: RepositorioCatalogo = {
    listarFondosPublicados: vi.fn(async () => fondos.filter((f) => f.ficha.publicado)),
    obtenerFondoPublicadoPorCodigo: vi.fn(async (codigo: string) => {
      const buscado = codigo.trim().toUpperCase();
      return fondos.find((f) => f.ficha.publicado && f.codigo.toUpperCase() === buscado) ?? null;
    }),
    obtenerEstadoAltaUsuario: vi.fn(async () => estadoAlta),
    obtenerDetalleOperativoFondo,
    obtenerDocumentoParaCatalogo: vi.fn(async (id: string) => documentosArchivo[id] ?? null),
    obtenerFondoParaEdicion: vi.fn(async (fondoId: string) =>
      fondoEdicionActual && fondoEdicionActual.id === fondoId ? fondoEdicionActual : null,
    ),
    guardarFichaPublicaConAuditoria: vi.fn(
      async (
        data: GuardarFichaPersistidaInput,
        auditoria: Omit<RegistroAuditoriaCatalogo, "entityId">,
      ) => {
        const nuevaFicha = {
          id: "fpf-saved",
          publicado: data.publicado,
          resumenCorto: data.resumenCorto,
          tesis: data.tesis,
          estructura: data.estructura,
          preguntasFrecuentesJson: data.preguntasFrecuentes,
          montoMinimo: data.montoMinimo,
          moneda: data.moneda,
          rentabilidadObjetivoPct: data.rentabilidadObjetivoPct,
          plazoMeses: data.plazoMeses,
          trackRecordResumen: data.trackRecordResumen,
          frecuenciaPagos: data.frecuenciaPagos,
          publicadoEn: data.publicadoEn,
          actualizadoPorCorreo: data.actualizadoPorCorreo,
          updatedAt: new Date("2026-12-22T01:00:00.000Z"),
        };
        fondoEdicionActual = {
          ...(fondoEdicionActual as FondoParaEdicionInterno),
          fichaPublica: nuevaFicha,
        };
        auditorias.push({ ...auditoria, entityId: nuevaFicha.id });
        return fondoEdicionActual;
      },
    ),
    registrarAuditoria: vi.fn(async (auditoria: RegistroAuditoriaCatalogo) => {
      auditorias.push(auditoria);
    }),
  };

  const almacenamiento: AlmacenamientoArchivos = {
    guardar: vi.fn(async (clave: string, contenido: Buffer | Uint8Array, contentType: string) => ({
      clave,
      contentType,
      tamanoBytes: contenido.byteLength,
    })),
    leer: vi.fn(async (ruta: string) => {
      const buf = archivosBytes[ruta];
      if (!buf) throw new Error("No encontrado");
      return buf;
    }),
    existe: vi.fn(async (ruta: string) => Boolean(archivosBytes[ruta])),
  };

  return {
    servicio: crearServicioCatalogo({ repositorio, almacenamiento }),
    auditorias,
    obtenerDetalleOperativoFondo,
    contenidoPdf,
  };
}

describe("cálculos puros del catálogo (Decimal)", () => {
  it("simula retorno objetivo fijo con cronograma referencial exacto e IR de 5 %", () => {
    const res = simularRetornoObjetivo({
      monto: "100000.00",
      montoMinimo: "25000.00",
      moneda: "PEN",
      plazoMeses: 12,
      rentabilidadObjetivoAnualPct: "15.00",
      tipoRenta: "FIJA",
      frecuenciaPagos: "Trimestral",
    });

    expect(res.retornoBrutoEstimado).toBe("15000.00");
    expect(res.retencionIrEstimada).toBe("750.00");
    expect(res.retornoNetoEstimado).toBe("14250.00");
    expect(res.totalNetoEstimado).toBe("114250.00");
    expect(res.cronogramaReferencial).toHaveLength(4);
    expect(res.cronogramaReferencial[0]?.interesNetoIr).toBe("3562.50");
    expect(res.cronogramaReferencial[3]?.capital).toBe("100000.00");
    expect(res.escenarios).toHaveLength(0);
    expect(res.aviso).toBe(AVISO_SIMULADOR_REFERENCIAL);
  });

  it("simula escenarios referenciales para fondos de renta variable", () => {
    const res = simularRetornoObjetivo({
      monto: "50000",
      montoMinimo: "10000",
      moneda: "USD",
      plazoMeses: 24,
      rentabilidadObjetivoAnualPct: "16.00",
      tipoRenta: "VARIABLE",
      frecuenciaPagos: "Al vencimiento",
    });

    expect(res.escenarios).toHaveLength(3);
    expect(res.escenarios[0]?.tasaAnualPct).toBe("14.00");
    expect(res.escenarios[1]?.tasaAnualPct).toBe("16.00");
    expect(res.escenarios[2]?.tasaAnualPct).toBe("18.00");
    expect(res.cronogramaReferencial).toHaveLength(1);
    expect(res.cronogramaReferencial[0]?.mes).toBe(24);
  });

  it("rechaza montos menores al mínimo o no positivos en el simulador", () => {
    expect(() =>
      simularRetornoObjetivo({
        monto: "9999.99",
        montoMinimo: "10000.00",
        moneda: "USD",
        plazoMeses: 12,
        rentabilidadObjetivoAnualPct: "12.00",
        tipoRenta: "FIJA",
      }),
    ).toThrow(ErrorValidacionFichaPublica);

    expect(() =>
      simularRetornoObjetivo({
        monto: "0",
        montoMinimo: "0",
        moneda: "PEN",
        plazoMeses: 12,
        rentabilidadObjetivoAnualPct: "12.00",
        tipoRenta: "FIJA",
      }),
    ).toThrow(ErrorValidacionFichaPublica);
  });

  it("construye chips sugeridos desde el monto mínimo", () => {
    expect(construirChipsMontoSimulacion("25000.00")).toEqual([
      "25000.00",
      "50000.00",
      "125000.00",
      "250000.00",
    ]);
  });

  it("calcula composición del fondo en Decimal sumando exactamente 100.00 %", () => {
    const res = calcularComposicionFondo(
      [
        { id: "op-a", nombre: "Proyecto A", monto: "100000.00", moneda: "PEN" },
        { id: "op-b", nombre: "Proyecto B", monto: "100000.00", moneda: "PEN" },
        { id: "op-c", nombre: "Proyecto C", monto: "100000.00", moneda: "PEN" },
        { id: "op-usd", nombre: "Otra moneda", monto: "500000.00", moneda: "USD" },
      ],
      "PEN",
    );

    expect(res.totalMonto).toBe("300000.00");
    expect(res.segmentos).toHaveLength(3);
    expect(res.segmentos[0]?.porcentaje).toBe("33.34");
    expect(res.segmentos[1]?.porcentaje).toBe("33.33");
    expect(res.segmentos[2]?.porcentaje).toBe("33.33");
    expect(res.sumaPorcentajes).toBe("100.00");
  });

  it("calcula composición vacía de forma segura", () => {
    const res = calcularComposicionFondo([], "USD");
    expect(res.totalMonto).toBe("0.00");
    expect(res.segmentos).toEqual([]);
    expect(res.sumaPorcentajes).toBe("0.00");
  });

  it("calcula LTV desde tasación vigente de garantías y promedio ponderado", () => {
    const ltvOp = calcularLtvOperacionCatalogo({
      montoBase: "1200000.00",
      ltvDeclarado: "70.00",
      cuotas: [{ capital: "200000.00", estado: "PAGADA" }],
      garantias: [
        {
          estado: "INSCRITA_SUNARP",
          tasacionVigente: "2000000.00",
          fechaTasacion: new Date("2026-10-01T00:00:00.000Z"),
          computaEnLtv: true,
        },
      ],
    });

    expect(ltvOp.saldoCapital).toBe("1000000.00");
    expect(ltvOp.tasacionTotal).toBe("2000000.00");
    expect(ltvOp.ltvPct).toBe("50.00");

    const ponderado = calcularPromedioPonderadoDecimal([
      { peso: "1000000.00", valor: "50.00" },
      { peso: "1000000.00", valor: "60.00" },
      { peso: "500000.00", valor: null },
    ]);
    expect(ponderado).toBe("55.00");
  });
});

describe("validadores de FichaPublicaFondo", () => {
  it("normaliza una ficha válida con FAQs y montos Decimal", () => {
    const validada = validarEntradaFichaPublica({
      publicado: true,
      resumenCorto: "  Fondo de renta fija en soles.  ",
      tesis: "Financiamiento estructurado con garantías reales inscritas.",
      estructura: "Paso 1: aporte\nPaso 2: desembolso",
      preguntasFrecuentes: [{ pregunta: "  ¿Plazo? ", respuesta: " 36 meses. " }],
      montoMinimo: "25,000.5",
      moneda: "PEN",
      rentabilidadObjetivoPct: "14.5",
      plazoMeses: 36,
      trackRecordResumen: "Historial ficticio.",
      frecuenciaPagos: "Trimestral",
    });

    expect(validada.montoMinimo).toBe("25000.50");
    expect(validada.rentabilidadObjetivoPct).toBe("14.50");
    expect(validada.resumenCorto).toBe("Fondo de renta fija en soles.");
    expect(validada.preguntasFrecuentes).toEqual([{ pregunta: "¿Plazo?", respuesta: "36 meses." }]);
  });

  it("rechaza valores inválidos en monto mínimo, rentabilidad, plazo y FAQs", () => {
    const base = {
      publicado: false,
      tesis: "Tesis suficientemente larga para validar.",
      estructura: "Estructura suficientemente larga.",
      preguntasFrecuentes: [],
      montoMinimo: "10000",
      moneda: "PEN" as const,
      rentabilidadObjetivoPct: "12",
      plazoMeses: 24,
    };

    expect(() => validarEntradaFichaPublica({ ...base, montoMinimo: "0" })).toThrow();
    expect(() => validarEntradaFichaPublica({ ...base, rentabilidadObjetivoPct: "-1" })).toThrow();
    expect(() => validarEntradaFichaPublica({ ...base, plazoMeses: 0 })).toThrow();
    expect(() =>
      validarEntradaFichaPublica({
        ...base,
        preguntasFrecuentes: [{ pregunta: "Solo pregunta", respuesta: "" }],
      }),
    ).toThrow();
  });
});

describe("servicio de catálogo, compuerta de cumplimiento, permisos y auditoría", () => {
  it("lista solo fondos publicados y exige sesión de inversionista", async () => {
    const { servicio } = crearFixtureServidor({ estadoAlta: "PENDIENTE_VERIFICACION" });

    await expect(servicio.listarCatalogoInversionista(null)).rejects.toThrow(
      ErrorAutenticacionCatalogo,
    );

    const listado = await servicio.listarCatalogoInversionista(crearUsuario());
    expect(listado.altaAprobada).toBe(false);
    expect(listado.fondos).toHaveLength(1);
    expect(listado.fondos[0]?.codigo).toBe("FND-AND-01");
  });

  it("no filtra operaciones, originadores, garantías ni documentos si estadoAlta !== APROBADO", async () => {
    const { servicio, obtenerDetalleOperativoFondo } = crearFixtureServidor({
      estadoAlta: "PENDIENTE_VERIFICACION",
    });

    const ficha = await servicio.obtenerFichaInversionista(crearUsuario(), "FND-AND-01");
    expect(ficha.estado).toBe("ALTA_PENDIENTE");
    expect(ficha.altaAprobada).toBe(false);
    expect(obtenerDetalleOperativoFondo).not.toHaveBeenCalled();

    const json = JSON.stringify(ficha);
    expect(json).not.toContain("Operación Alpha");
    expect(json).not.toContain("Textil Valle Sur");
    expect(json).not.toContain("Hipoteca planta Ate");
    expect(json).not.toContain("reglamento.pdf");
    expect("operaciones" in ficha).toBe(false);
    expect("documentos" in ficha).toBe(false);
  });

  it("devuelve ficha completa sin garantías liberadas ni datos de otros partícipes cuando alta está APROBADO", async () => {
    const { servicio } = crearFixtureServidor({ estadoAlta: "APROBADO" });

    const ficha = await servicio.obtenerFichaInversionista(crearUsuario(), "fnd-and-01");
    expect(ficha.estado).toBe("COMPLETA");
    if (ficha.estado !== "COMPLETA") return;

    expect(ficha.composicion.sumaPorcentajes).toBe("100.00");
    expect(ficha.operaciones).toHaveLength(2);
    expect(ficha.operaciones[0]?.originadorRazonSocial).toBe("Textil Valle Sur SAC");
    expect(ficha.operaciones[0]?.garantias).toHaveLength(1);
    expect(ficha.operaciones[0]?.ltvPct).toBe("45.45");
    expect(ficha.kpis.ltvPromedioPonderadoPct).toBe("47.47");
    expect(ficha.documentos).toHaveLength(1);
    expect(ficha.documentos[0]?.id).toBe("doc-visible");

    const json = JSON.stringify(ficha);
    expect(json).not.toContain("participe");
    expect(json).not.toContain("suscripcion");
    expect(json).not.toContain("gar-liberada");
  });

  it("devuelve 404 si el fondo no está publicado", async () => {
    const { servicio } = crearFixtureServidor({ estadoAlta: "APROBADO" });
    await expect(servicio.obtenerFichaInversionista(crearUsuario(), "FND-OCU-01")).rejects.toThrow(
      ErrorCatalogoNoEncontrado,
    );
  });

  it("protege la descarga de documentos (alta aprobada, solo publicables, mismo fondo, integridad y AuditLog)", async () => {
    const sinAlta = crearFixtureServidor({ estadoAlta: "OBSERVADO" });
    await expect(
      sinAlta.servicio.descargarDocumentoCatalogo(crearUsuario(), "FND-AND-01", "doc-visible"),
    ).rejects.toThrow(ErrorAltaRequeridaCatalogo);

    const aprobado = crearFixtureServidor({ estadoAlta: "APROBADO" });
    await expect(
      aprobado.servicio.descargarDocumentoCatalogo(crearUsuario(), "FND-AND-01", "doc-interno"),
    ).rejects.toThrow(ErrorCatalogoNoEncontrado);
    await expect(
      aprobado.servicio.descargarDocumentoCatalogo(crearUsuario(), "FND-AND-01", "doc-otro-fondo"),
    ).rejects.toThrow(ErrorCatalogoNoEncontrado);

    const descarga = await aprobado.servicio.descargarDocumentoCatalogo(
      crearUsuario(),
      "FND-AND-01",
      "doc-visible",
      "127.0.0.1",
    );
    expect(descarga.bytes.equals(aprobado.contenidoPdf)).toBe(true);
    expect(aprobado.auditorias).toHaveLength(1);
    expect(aprobado.auditorias[0]?.action).toBe("CATALOGO_DOCUMENTO_DESCARGADO");

    const corrupto = crearFixtureServidor({
      estadoAlta: "APROBADO",
      archivosBytes: {
        "documentos/fnd-and-01/REG-001/v1.pdf": Buffer.from("alterado"),
      },
    });
    await expect(
      corrupto.servicio.descargarDocumentoCatalogo(crearUsuario(), "FND-AND-01", "doc-visible"),
    ).rejects.toThrow(ErrorIntegridadCatalogo);
  });

  it("exige permiso fondo:administrar y segundo factor si está activo para editar ficha pública y registra AuditLog", async () => {
    const previoEnv = process.env.SEGUNDO_FACTOR_OBLIGATORIO;
    process.env.SEGUNDO_FACTOR_OBLIGATORIO = "true";

    try {
      const { servicio, auditorias } = crearFixtureServidor();
      const entrada = {
        publicado: false,
        resumenCorto: "Resumen de prueba",
        tesis: "Tesis completa de inversión con respaldo real.",
        estructura: "Partícipes aportan.\nFondo financia proyectos.",
        preguntasFrecuentes: [{ pregunta: "¿Cómo funciona?", respuesta: "Por cuotas." }],
        montoMinimo: "25000",
        moneda: "PEN" as const,
        rentabilidadObjetivoPct: "14.50",
        plazoMeses: 36,
        frecuenciaPagos: "Trimestral",
      };

      const adminSin2fa = crearUsuario({
        id: "usr-admin-no2fa",
        email: "admin@ejemplo.pe",
        rol: "ADMIN",
        twoFactorEnabled: false,
      });
      await expect(
        servicio.guardarFichaPublicaFondo(adminSin2fa, "fnd-and-01", entrada),
      ).rejects.toThrow(ErrorPermisoCatalogo);

      const boSinAsignar = crearUsuario({
        id: "usr-bo-no",
        email: "bo@ejemplo.pe",
        rol: "BACKOFFICE",
        twoFactorEnabled: true,
        asignaciones: [{ fondoId: "fnd-otro", rol: "BACKOFFICE" }],
      });
      await expect(
        servicio.guardarFichaPublicaFondo(boSinAsignar, "fnd-and-01", entrada),
      ).rejects.toThrow(ErrorPermisoCatalogo);

      const inv = crearUsuario({ rol: "INVERSIONISTA" });
      await expect(servicio.guardarFichaPublicaFondo(inv, "fnd-and-01", entrada)).rejects.toThrow(
        ErrorPermisoCatalogo,
      );

      const boAsignado = crearUsuario({
        id: "usr-bo-ok",
        email: "backoffice@ejemplo.pe",
        rol: "BACKOFFICE",
        twoFactorEnabled: true,
        asignaciones: [{ fondoId: "fnd-and-01", rol: "BACKOFFICE" }],
      });

      const borrador = await servicio.guardarFichaPublicaFondo(
        boAsignado,
        "fnd-and-01",
        entrada,
        "10.0.0.1",
      );
      expect(borrador.publicado).toBe(false);
      expect(auditorias.at(-1)?.action).toBe("FICHA_PUBLICA_CREADA");

      const publicada = await servicio.guardarFichaPublicaFondo(boAsignado, "fnd-and-01", {
        ...entrada,
        publicado: true,
      });
      expect(publicada.publicado).toBe(true);
      expect(publicada.publicadoEnIso).not.toBeNull();
      expect(auditorias.at(-1)?.action).toBe("FICHA_PUBLICA_PUBLICADA");

      const ocultada = await servicio.guardarFichaPublicaFondo(boAsignado, "fnd-and-01", {
        ...entrada,
        publicado: false,
      });
      expect(ocultada.publicado).toBe(false);
      expect(ocultada.publicadoEnIso).toBeNull();
      expect(auditorias.at(-1)?.action).toBe("FICHA_PUBLICA_OCULTADA");

      await expect(
        servicio.guardarFichaPublicaFondo(boAsignado, "fnd-and-01", {
          ...entrada,
          montoMinimo: "0",
        }),
      ).rejects.toThrow(ErrorValidacionCatalogo);
    } finally {
      if (previoEnv === undefined) {
        delete process.env.SEGUNDO_FACTOR_OBLIGATORIO;
      } else {
        process.env.SEGUNDO_FACTOR_OBLIGATORIO = previoEnv;
      }
    }
  });
});

describe("copy sobrio y reglas de voz en catálogo", () => {
  it("no incluye expresiones prohibidas en las vistas ni en textos del catálogo", () => {
    const repoRoot = path.resolve(import.meta.dirname, "..", "..");
    const archivos = [
      "src/lib/catalogo/types.ts",
      "src/app/(inversionista)/inversionista/nuevas-inversiones/page.tsx",
      "src/app/(inversionista)/inversionista/nuevas-inversiones/[codigo]/page.tsx",
      "src/app/(inversionista)/inversionista/nuevas-inversiones/simulador-retorno.tsx",
      "src/app/(inversionista)/inversionista/nuevas-inversiones/composicion-pie-chart.tsx",
      "src/app/(publico)/fondos/page.tsx",
      "src/app/(publico)/fondos/[codigo]/page.tsx",
    ];

    const prohibidos = [
      /fondos?\s+privados?/i,
      /no\s+supervisad[oa]/i,
      /oferta\s+privada/i,
      /rentabilidad\s+garantizada/i,
      /sin\s+riesgo/i,
      /inversi[oó]n\s+segura/i,
      /\basambleas?\b/i,
      /\bfactoring\b/i,
    ];

    for (const rel of archivos) {
      const contenido = fs.readFileSync(path.join(repoRoot, rel), "utf8");
      for (const regex of prohibidos) {
        expect(contenido, `${rel} contiene ${regex}`).not.toMatch(regex);
      }
    }
  });
});
