import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { Prisma } from "@prisma/client";
import {
  type AccionAcceso,
  ROLES_INTERNOS,
  type UsuarioAcceso,
  portalPrincipalPorRol,
  puede,
  requiereSegundoFactor,
  resolverPortalDeRuta,
} from "../../src/lib/acceso";
import { construirBandejaRevision } from "../../src/lib/originacion";
import { crearServicioEmpresa } from "../../src/server/empresa/servicio";
import { calcularSha256 } from "../../src/server/documentos/validacion";
import type {
  DocumentoEmpresaRegistro,
  ItemParaCargaRegistro,
  OperacionEmpresaDetalleRegistro,
  OperacionEmpresaListaRegistro,
  OriginadorVinculadoRegistro,
  RegistroAuditoriaEmpresa,
  RepositorioEmpresa,
  ReporteMensualEmpresaRegistro,
} from "../../src/server/empresa/types";
import type { AlmacenamientoArchivos } from "../../src/integrations/almacenamiento";

function crearEntornoEmpresa() {
  const archivos = new Map<string, Buffer>();
  const documentos = new Map<
    string,
    DocumentoEmpresaRegistro & { visibleParaInversionistas: boolean; esActual: boolean }
  >();
  const auditoria: RegistroAuditoriaEmpresa[] = [];

  const originadores: Array<OriginadorVinculadoRegistro & { contactoCorreo: string }> = [
    {
      id: "orig-a",
      razonSocial: "Constructora Norte SAC",
      ruc: "20601112221",
      contactoNombre: "Martín Ríos",
      contactoCorreo: "martin@norte.pe",
      usuarioId: "usr-emp-a",
    },
    {
      id: "orig-b",
      razonSocial: "Inmobiliaria Sur SAC",
      ruc: "20603334442",
      contactoNombre: "Sofía Vega",
      contactoCorreo: "sofia@sur.pe",
      usuarioId: "usr-emp-b",
    },
  ];

  // Originador cuyo correo coincide con un usuario no vinculado (NO debe resolverse por correo).
  const originadorSoloCorreo = {
    id: "orig-unlinked",
    razonSocial: "Sin Vínculo SAC",
    ruc: "20605556663",
    contactoNombre: "Elena Soto",
    contactoCorreo: "sinvinculo@ejemplo.pe",
    usuarioId: null as string | null,
  };

  interface OperacionInterna {
    id: string;
    originadorId: string | null;
    fondoId: string | null;
    nombre: string;
    tipo:
      | "PRESTAMO"
      | "TITULIZACION_VARIABLE_CASCADA"
      | "TITULIZACION_VARIABLE_PURA"
      | "TITULIZACION_FIJA";
    etapa: "PROSPECTO" | "INFORMACION" | "EVALUACION" | "COMITE" | "FORMALIZACION" | "DESEMBOLSADO";
    monto: Prisma.Decimal;
    moneda: "PEN" | "USD";
    updatedAt: Date;
    items: Array<{
      id: string;
      operacionId: string;
      orden: number;
      bloque: "EMPRESA" | "PLAFT" | "PROYECTO";
      item: string;
      solicitadoEn: Date;
      entregadoEn: Date | null;
      estado: "PENDIENTE" | "ENTREGADO" | "OBSERVADO" | "APROBADO";
      observacion: string | null;
      documentoId: string | null;
    }>;
    reportes: Array<{
      id: string;
      operacionId: string;
      periodo: string;
      nombre: string;
      subidoPorId: string;
      subidoPorNombre: string;
      estadoRevision: "FALTANTE" | "POR_REVISAR" | "OBSERVADO" | "APROBADO";
      observacionRevision: string | null;
      documentoId: string | null;
      createdAt: Date;
    }>;
  }

  const operaciones = new Map<string, OperacionInterna>([
    [
      "op-a-1",
      {
        id: "op-a-1",
        originadorId: "orig-a",
        fondoId: "fnd-1",
        nombre: "Torre Miraflores",
        tipo: "PRESTAMO",
        etapa: "PROSPECTO",
        monto: new Prisma.Decimal("1500000.00"),
        moneda: "USD",
        updatedAt: new Date("2026-12-20T12:00:00.000Z"),
        items: [
          {
            id: "item-a-pend",
            operacionId: "op-a-1",
            orden: 1,
            bloque: "EMPRESA",
            item: "Estados financieros recientes",
            solicitadoEn: new Date("2026-12-10T12:00:00.000Z"),
            entregadoEn: null,
            estado: "PENDIENTE",
            observacion: null,
            documentoId: null,
          },
          {
            id: "item-a-aprob",
            operacionId: "op-a-1",
            orden: 2,
            bloque: "PLAFT",
            item: "Vigencia de poder",
            solicitadoEn: new Date("2026-12-10T12:00:00.000Z"),
            entregadoEn: new Date("2026-12-12T12:00:00.000Z"),
            estado: "APROBADO",
            observacion: null,
            documentoId: null,
          },
        ],
        reportes: [],
      },
    ],
    [
      "op-a-sin-fondo",
      {
        id: "op-a-sin-fondo",
        originadorId: "orig-a",
        fondoId: null,
        nombre: "Prospecto Norte",
        tipo: "PRESTAMO",
        etapa: "PROSPECTO",
        monto: new Prisma.Decimal("400000.00"),
        moneda: "PEN",
        updatedAt: new Date("2026-12-19T12:00:00.000Z"),
        items: [
          {
            id: "item-a-sf",
            operacionId: "op-a-sin-fondo",
            orden: 1,
            bloque: "PROYECTO",
            item: "Licencia municipal",
            solicitadoEn: new Date("2026-12-11T12:00:00.000Z"),
            entregadoEn: null,
            estado: "PENDIENTE",
            observacion: null,
            documentoId: null,
          },
        ],
        reportes: [],
      },
    ],
    [
      "op-b-1",
      {
        id: "op-b-1",
        originadorId: "orig-b",
        fondoId: "fnd-2",
        nombre: "Parque Sur",
        tipo: "TITULIZACION_FIJA",
        etapa: "INFORMACION",
        monto: new Prisma.Decimal("2200000.00"),
        moneda: "USD",
        updatedAt: new Date("2026-12-18T12:00:00.000Z"),
        items: [
          {
            id: "item-b-1",
            operacionId: "op-b-1",
            orden: 1,
            bloque: "EMPRESA",
            item: "Estructura accionaria",
            solicitadoEn: new Date("2026-12-10T12:00:00.000Z"),
            entregadoEn: null,
            estado: "PENDIENTE",
            observacion: null,
            documentoId: null,
          },
        ],
        reportes: [],
      },
    ],
  ]);

  // Documento interno del mismo fondo/operación no vinculado a ItemSolicitud ni ReporteOriginador
  documentos.set("doc-interno-op-a", {
    id: "doc-interno-op-a",
    fondoId: "fnd-1",
    codigoDocumento: "eval-interna",
    nombreArchivo: "rating_interno.pdf",
    mimeType: "application/pdf",
    tamanoBytes: 12,
    version: 1,
    ruta: "documentos/fnd-1/eval-interna/file.pdf",
    hashSha256: calcularSha256(Buffer.from("confidencial")),
    createdAt: new Date("2026-12-15T12:00:00.000Z"),
    visibleParaInversionistas: false,
    esActual: true,
  });
  archivos.set("documentos/fnd-1/eval-interna/file.pdf", Buffer.from("confidencial"));

  let seqDoc = 1;
  let seqRep = 1;

  const almacenamiento: AlmacenamientoArchivos = {
    async guardar(clave, contenido, contentType) {
      archivos.set(clave, Buffer.from(contenido));
      return { clave, ruta: clave, contentType, tamanoBytes: contenido.byteLength };
    },
    async leer(clave) {
      const data = archivos.get(clave);
      if (!data) {
        throw new Error(`No encontrado: ${clave}`);
      }
      return data;
    },
    async existe(clave) {
      return archivos.has(clave);
    },
  };

  function docResumen(docId: string | null) {
    if (!docId) return null;
    const d = documentos.get(docId);
    if (!d) return null;
    return {
      id: d.id,
      nombreArchivo: d.nombreArchivo,
      mimeType: d.mimeType,
      tamanoBytes: d.tamanoBytes,
      version: d.version,
      createdAt: d.createdAt,
    };
  }

  const repositorio: RepositorioEmpresa = {
    async obtenerOriginadorPorUsuarioId(usuarioId) {
      const encontrado = originadores.find((o) => o.usuarioId === usuarioId);
      if (!encontrado) return null;
      return {
        id: encontrado.id,
        razonSocial: encontrado.razonSocial,
        ruc: encontrado.ruc,
        contactoNombre: encontrado.contactoNombre,
        usuarioId: encontrado.usuarioId,
      };
    },
    async listarOperacionesPorOriginador(originadorId): Promise<OperacionEmpresaListaRegistro[]> {
      return Array.from(operaciones.values())
        .filter((o) => o.originadorId === originadorId)
        .map((o) => ({
          id: o.id,
          nombre: o.nombre,
          tipo: o.tipo,
          etapa: o.etapa,
          monto: o.monto,
          moneda: o.moneda,
          tieneDestinoCarga: o.fondoId !== null,
          itemsEstados: o.items.map((i) => i.estado),
          reportesTotal: o.reportes.length,
          updatedAt: o.updatedAt,
        }));
    },
    async obtenerOperacionPorId(operacionId): Promise<OperacionEmpresaDetalleRegistro | null> {
      const op = operaciones.get(operacionId);
      if (!op) return null;
      return {
        id: op.id,
        originadorId: op.originadorId,
        fondoId: op.fondoId,
        nombre: op.nombre,
        tipo: op.tipo,
        etapa: op.etapa,
        monto: op.monto,
        moneda: op.moneda,
        updatedAt: op.updatedAt,
        itemsSolicitud: op.items.map((i) => ({
          id: i.id,
          operacionId: i.operacionId,
          orden: i.orden,
          bloque: i.bloque,
          item: i.item,
          solicitadoEn: i.solicitadoEn,
          entregadoEn: i.entregadoEn,
          estado: i.estado,
          observacion: i.observacion,
          documento: docResumen(i.documentoId),
        })),
        reportesOriginador: op.reportes.map((r) => ({
          id: r.id,
          operacionId: r.operacionId,
          periodo: r.periodo,
          nombre: r.nombre,
          estadoRevision: r.estadoRevision,
          observacionRevision: r.observacionRevision,
          createdAt: r.createdAt,
          documento: docResumen(r.documentoId),
        })),
      };
    },
    async obtenerItemPorId(itemId): Promise<ItemParaCargaRegistro | null> {
      for (const op of operaciones.values()) {
        const item = op.items.find((i) => i.id === itemId);
        if (item) {
          const doc = item.documentoId ? documentos.get(item.documentoId) : null;
          return {
            id: item.id,
            operacionId: item.operacionId,
            orden: item.orden,
            bloque: item.bloque,
            item: item.item,
            estado: item.estado,
            documento: doc
              ? {
                  id: doc.id,
                  fondoId: doc.fondoId,
                  codigoDocumento: doc.codigoDocumento,
                  version: doc.version,
                }
              : null,
            operacion: {
              id: op.id,
              originadorId: op.originadorId,
              fondoId: op.fondoId,
              nombre: op.nombre,
              etapa: op.etapa,
            },
          };
        }
      }
      return null;
    },
    async guardarDocumentoItemSolicitud(params) {
      const op = operaciones.get(params.operacionId)!;
      const item = op.items.find((i) => i.id === params.itemId)!;

      let version = 1;
      if (params.documento.reemplazaDocumentoId) {
        const existentes = Array.from(documentos.values()).filter(
          (d) =>
            d.fondoId === params.documento.fondoId &&
            d.codigoDocumento === params.documento.codigoDocumento,
        );
        for (const ex of existentes) {
          ex.esActual = false;
          if (ex.version >= version) version = ex.version + 1;
        }
      }

      const docId = `doc-${seqDoc++}`;
      documentos.set(docId, {
        id: docId,
        fondoId: params.documento.fondoId,
        codigoDocumento: params.documento.codigoDocumento,
        nombreArchivo: params.documento.nombreArchivo,
        mimeType: params.documento.mimeType,
        tamanoBytes: params.documento.tamanoBytes,
        version,
        ruta: params.documento.ruta,
        hashSha256: params.documento.hashSha256,
        createdAt: new Date("2026-12-22T01:00:00.000Z"),
        visibleParaInversionistas: false,
        esActual: true,
      });

      item.documentoId = docId;
      item.entregadoEn = params.entregadoEn;
      item.estado = "ENTREGADO";
      item.observacion = null;

      if (params.avanzarAInformacion && op.etapa === "PROSPECTO") {
        op.etapa = "INFORMACION";
      }

      auditoria.push({
        ...params.auditoria,
        metadata: {
          ...(params.auditoria.metadata ?? {}),
          documentoId: docId,
          version,
        },
      });

      return {
        id: item.id,
        operacionId: item.operacionId,
        orden: item.orden,
        bloque: item.bloque,
        item: item.item,
        solicitadoEn: item.solicitadoEn,
        entregadoEn: item.entregadoEn,
        estado: item.estado,
        observacion: item.observacion,
        documento: docResumen(docId),
      };
    },
    async crearReporteMensual(params): Promise<ReporteMensualEmpresaRegistro> {
      const op = operaciones.get(params.operacionId)!;
      const docId = `doc-${seqDoc++}`;
      documentos.set(docId, {
        id: docId,
        fondoId: params.documento.fondoId,
        codigoDocumento: params.documento.codigoDocumento,
        nombreArchivo: params.documento.nombreArchivo,
        mimeType: params.documento.mimeType,
        tamanoBytes: params.documento.tamanoBytes,
        version: 1,
        ruta: params.documento.ruta,
        hashSha256: params.documento.hashSha256,
        createdAt: new Date("2026-12-22T01:00:00.000Z"),
        visibleParaInversionistas: false,
        esActual: true,
      });

      const reporteId = `rep-${seqRep++}`;
      const rep = {
        id: reporteId,
        operacionId: op.id,
        periodo: params.periodo,
        nombre: params.nombre,
        subidoPorId: params.subidoPorId,
        subidoPorNombre: params.subidoPorNombre,
        estadoRevision: "POR_REVISAR" as const,
        observacionRevision: null,
        documentoId: docId,
        createdAt: new Date("2026-12-22T01:00:00.000Z"),
      };
      op.reportes.push(rep);

      auditoria.push({
        ...params.auditoria,
        entityId: reporteId,
        metadata: {
          ...(params.auditoria.metadata ?? {}),
          documentoId: docId,
          reporteId,
        },
      });

      return {
        id: rep.id,
        operacionId: rep.operacionId,
        periodo: rep.periodo,
        nombre: rep.nombre,
        estadoRevision: rep.estadoRevision,
        observacionRevision: rep.observacionRevision,
        createdAt: rep.createdAt,
        documento: docResumen(docId),
      };
    },
    async obtenerDocumentoPropio(documentoId, originadorId) {
      const doc = documentos.get(documentoId);
      if (!doc) return null;
      for (const op of operaciones.values()) {
        if (op.originadorId !== originadorId) continue;
        if (op.items.some((i) => i.documentoId === documentoId)) return doc;
        if (op.reportes.some((r) => r.documentoId === documentoId)) return doc;
      }
      return null;
    },
    async registrarAuditoria(evento) {
      auditoria.push(evento);
    },
  };

  const servicio = crearServicioEmpresa({
    repositorio,
    almacenamiento,
    ahora: () => new Date("2026-12-22T01:00:00.000Z"),
  });

  const empresaA: UsuarioAcceso = {
    id: "usr-emp-a",
    email: "contacto@norte.pe",
    nombre: "Martín Ríos",
    rol: "EMPRESA",
    twoFactorEnabled: false,
    asignaciones: [],
  };

  const empresaB: UsuarioAcceso = {
    id: "usr-emp-b",
    email: "contacto@sur.pe",
    nombre: "Sofía Vega",
    rol: "EMPRESA",
    twoFactorEnabled: false,
    asignaciones: [],
  };

  const empresaSoloCorreo: UsuarioAcceso = {
    id: "usr-unlinked",
    email: originadorSoloCorreo.contactoCorreo,
    nombre: "Elena Soto",
    rol: "EMPRESA",
    twoFactorEnabled: false,
    asignaciones: [],
  };

  return {
    servicio,
    empresaA,
    empresaB,
    empresaSoloCorreo,
    operaciones,
    documentos,
    archivos,
    auditoria,
  };
}

describe("rol EMPRESA y portal /empresa", () => {
  it("mantiene EMPRESA fuera de ROLES_INTERNOS y bloqueado en los otros 3 portales y acciones internas", () => {
    expect((ROLES_INTERNOS as readonly string[]).includes("EMPRESA")).toBe(false);
    expect(requiereSegundoFactor("EMPRESA")).toBe(false);
    expect(portalPrincipalPorRol("EMPRESA")).toBe("/empresa");
    expect(resolverPortalDeRuta("/empresa/operaciones/1")).toBe("empresa");

    const empresa: UsuarioAcceso = {
      id: "usr-emp-1",
      rol: "EMPRESA",
      twoFactorEnabled: false,
      asignaciones: [{ fondoId: "fnd-1", rol: "EMPRESA" }],
    };

    expect(puede(empresa, "portal:empresa")).toBe(true);

    const denegadas: AccionAcceso[] = [
      "portal:inversionista",
      "portal:equipo",
      "portal:backoffice",
      "fondo:ver",
      "fondo:evaluar",
      "fondo:votar_comite",
      "fondo:administrar",
      "participe:gestionar",
      "auditoria:ver",
    ];
    for (const accion of denegadas) {
      expect(puede(empresa, accion, "fnd-1")).toBe(false);
    }
  });

  it("resuelve originador exclusivamente por Originador.usuarioId y nunca por correo", async () => {
    const env = crearEntornoEmpresa();

    const panel = await env.servicio.obtenerPanelEmpresa(env.empresaSoloCorreo);
    expect(panel.vinculado).toBe(false);
    expect(panel.originador).toBeNull();
    expect(panel.operaciones).toEqual([]);

    await expect(
      env.servicio.obtenerDetalleOperacion(env.empresaSoloCorreo, "op-a-1"),
    ).rejects.toMatchObject({ statusHttp: 403, codigo: "ORIGINADOR_NO_VINCULADO" });
  });

  it("devuelve proyección segura sin fondos, partícipes, métricas internas, rating ni comité", async () => {
    const env = crearEntornoEmpresa();

    const panel = await env.servicio.obtenerPanelEmpresa(env.empresaA);
    expect(panel.vinculado).toBe(true);
    expect(panel.operaciones.map((o) => o.id).sort()).toEqual(["op-a-1", "op-a-sin-fondo"]);

    const detalle = await env.servicio.obtenerDetalleOperacion(env.empresaA, "op-a-1");
    const json = JSON.stringify({ panel, detalle });

    const camposProhibidos = [
      "fondoId",
      "fondoNombre",
      "fondoCodigo",
      "participes",
      "tirProyecto",
      "vanProyecto",
      '"ltv"',
      "coberturaDeuda",
      "preventaMinima",
      "ratingInterno",
      "votosComite",
      "actasComite",
      "tasaAnual",
      "revisor",
      "fnd-1",
    ];
    for (const prohibido of camposProhibidos) {
      expect(json).not.toContain(prohibido);
    }
  });

  it("aísla operaciones, cargas y descargas entre empresas y bloquea documentos internos", async () => {
    const env = crearEntornoEmpresa();

    await expect(
      env.servicio.obtenerDetalleOperacion(env.empresaA, "op-b-1"),
    ).rejects.toMatchObject({ statusHttp: 404 });

    await expect(
      env.servicio.subirArchivoItemSolicitud(env.empresaA, "item-b-1", {
        nombreArchivo: "eeff.pdf",
        mimeType: "application/pdf",
        contenido: Buffer.from("%PDF-1.4"),
      }),
    ).rejects.toMatchObject({ statusHttp: 403 });

    await expect(
      env.servicio.subirReporteMensual(env.empresaA, "op-b-1", {
        periodo: "2026-11",
        nombre: "Reporte mensual",
        archivo: {
          nombreArchivo: "rep.pdf",
          mimeType: "application/pdf",
          contenido: Buffer.from("%PDF-1.4"),
        },
      }),
    ).rejects.toMatchObject({ statusHttp: 403 });

    // No puede descargar documento interno aunque pertenezca a la misma operación.
    await expect(
      env.servicio.descargarDocumentoPropio(env.empresaA, "doc-interno-op-a"),
    ).rejects.toMatchObject({ statusHttp: 404 });
    expect(env.archivos.size).toBe(1);
  });

  it("sube ítem pendiente -> ENTREGADO (visible en bandeja del equipo), versiona reemplazos y registra AuditLog", async () => {
    const env = crearEntornoEmpresa();

    const subido = await env.servicio.subirArchivoItemSolicitud(
      env.empresaA,
      "item-a-pend",
      {
        nombreArchivo: "eeff_2025.pdf",
        mimeType: "application/pdf",
        contenido: Buffer.from("%PDF-1.4 estados"),
      },
      "127.0.0.1",
    );

    expect(subido.estado).toBe("ENTREGADO");
    expect(subido.entregadoEn).not.toBeNull();
    expect(subido.documento?.version).toBe(1);

    const doc = env.documentos.get(subido.documento!.id)!;
    expect(doc.visibleParaInversionistas).toBe(false);

    const op = env.operaciones.get("op-a-1")!;
    expect(op.etapa).toBe("INFORMACION");

    const bandeja = construirBandejaRevision([
      {
        id: op.id,
        nombre: op.nombre,
        fondoId: op.fondoId,
        fondoNombre: "Fondo interno",
        etapa: op.etapa,
        etapaDesde: op.updatedAt,
        proximaAccion: null,
        responsableNombre: "Analista",
        items: op.items.map((i) => ({
          id: i.id,
          bloque: i.bloque,
          item: i.item,
          estado: i.estado,
          solicitadoEn: i.solicitadoEn,
          entregadoEn: i.entregadoEn,
          revisor: "Analista",
        })),
      },
    ]);
    expect(bandeja.some((b) => b.id === "item-item-a-pend")).toBe(true);

    // Reemplazo incrementa versión y marca v1 como no actual
    const v2 = await env.servicio.subirArchivoItemSolicitud(env.empresaA, "item-a-pend", {
      nombreArchivo: "eeff_2025_v2.pdf",
      mimeType: "application/pdf",
      contenido: Buffer.from("%PDF-1.4 estados v2"),
    });
    expect(v2.documento?.version).toBe(2);
    expect(doc.esActual).toBe(false);

    // Descarga propia funciona y registra auditoría
    const descarga = await env.servicio.descargarDocumentoPropio(env.empresaA, v2.documento!.id);
    expect(descarga.bytes.toString()).toContain("estados v2");

    // Empresa B no puede descargar archivo de Empresa A
    await expect(
      env.servicio.descargarDocumentoPropio(env.empresaB, v2.documento!.id),
    ).rejects.toMatchObject({ statusHttp: 404 });

    expect(env.auditoria.map((a) => a.action)).toEqual([
      "EMPRESA_ITEM_DOCUMENTO_SUBIDO",
      "EMPRESA_ITEM_DOCUMENTO_SUBIDO",
      "EMPRESA_DOCUMENTO_DESCARGADO",
    ]);

    // Ítem aprobado no se puede sobrescribir
    await expect(
      env.servicio.subirArchivoItemSolicitud(env.empresaA, "item-a-aprob", {
        nombreArchivo: "poder.pdf",
        mimeType: "application/pdf",
        contenido: Buffer.from("%PDF-1.4"),
      }),
    ).rejects.toMatchObject({ statusHttp: 409 });

    // Operación sin fondoId responde limpiamente sin mencionar "fondo"
    await expect(
      env.servicio.subirArchivoItemSolicitud(env.empresaA, "item-a-sf", {
        nombreArchivo: "licencia.pdf",
        mimeType: "application/pdf",
        contenido: Buffer.from("%PDF-1.4"),
      }),
    ).rejects.toSatisfy((err: { statusHttp: number; message: string }) => {
      return err.statusHttp === 400 && !/fondo/i.test(err.message);
    });
  });

  it("valida tipo/tamaño y detecta corrupción de integridad en descarga", async () => {
    const env = crearEntornoEmpresa();

    await expect(
      env.servicio.subirArchivoItemSolicitud(env.empresaA, "item-a-pend", {
        nombreArchivo: "script.exe",
        mimeType: "application/octet-stream",
        contenido: Buffer.from("MZ"),
      }),
    ).rejects.toMatchObject({ statusHttp: 415 });

    const subido = await env.servicio.subirArchivoItemSolicitud(env.empresaA, "item-a-pend", {
      nombreArchivo: "valido.pdf",
      mimeType: "application/pdf",
      contenido: Buffer.from("%PDF-1.4 original"),
    });

    const doc = env.documentos.get(subido.documento!.id)!;
    env.archivos.set(doc.ruta, Buffer.from("%PDF-1.4 alterado"));

    await expect(env.servicio.descargarDocumentoPropio(env.empresaA, doc.id)).rejects.toMatchObject(
      { statusHttp: 500, codigo: "INTEGRIDAD_INVALIDA" },
    );

    expect(env.auditoria.some((a) => a.action === "DOCUMENTO_INTEGRIDAD_INVALIDA")).toBe(true);
  });

  it("sube reporte mensual en POR_REVISAR con visibleParaInversionistas=false y AuditLog", async () => {
    const env = crearEntornoEmpresa();

    const reporte = await env.servicio.subirReporteMensual(
      env.empresaA,
      "op-a-1",
      {
        periodo: "2026-11",
        nombre: "Reporte mensual noviembre",
        archivo: {
          nombreArchivo: "avance_nov_2026.pdf",
          mimeType: "application/pdf",
          contenido: Buffer.from("%PDF-1.4 avance"),
        },
      },
      "127.0.0.1",
    );

    expect(reporte.periodo).toBe("2026-11");
    expect(reporte.estadoRevision).toBe("POR_REVISAR");
    expect(reporte.documento?.nombreArchivo).toBe("avance_nov_2026.pdf");

    const doc = env.documentos.get(reporte.documento!.id)!;
    expect(doc.visibleParaInversionistas).toBe(false);
    expect(env.auditoria.some((a) => a.action === "EMPRESA_REPORTE_MENSUAL_SUBIDO")).toBe(true);
  });

  it("cumple reglas de voz y omite términos prohibidos en el portal /empresa", () => {
    const root = path.resolve(import.meta.dirname, "..", "..");
    const archivosUi = [
      path.join(root, "src/app/(empresa)/empresa/EmpresaShell.tsx"),
      path.join(root, "src/app/(empresa)/empresa/page.tsx"),
      path.join(root, "src/app/(empresa)/empresa/operaciones/[operacionId]/page.tsx"),
      path.join(
        root,
        "src/app/(empresa)/empresa/operaciones/[operacionId]/empresa-operacion-client.tsx",
      ),
      path.join(root, "src/server/empresa/validacion.ts"),
    ];

    const prohibidos = [
      /\bfondos?\b/i,
      /\bpart[ií]cipes?\b/i,
      /\bcomit[eé]\b/i,
      /\brating\b/i,
      /\bno supervisado\b/i,
      /\boferta privada\b/i,
      /\brentabilidad garantizada\b/i,
      /\bsin riesgo\b/i,
      /\binversi[oó]n segura\b/i,
      /\basambleas?\b/i,
      /\bfactoring\b/i,
    ];

    for (const filePath of archivosUi) {
      const contenido = fs.readFileSync(filePath, "utf8");
      // Extraer literales entre comillas y texto JSX básico sin comentarios ni identificadores TS.
      const sinComentarios = contenido.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
      const strings = Array.from(sinComentarios.matchAll(/"([^"\n]{3,})"|'([^'\n]{3,})'/g)).map(
        (m) => m[1] ?? m[2] ?? "",
      );
      for (const texto of strings) {
        if (
          texto.startsWith("@/") ||
          texto.startsWith("./") ||
          texto.startsWith("/") ||
          texto.startsWith("lb-") ||
          texto === "COMITE"
        ) {
          continue;
        }
        for (const regex of prohibidos) {
          expect(
            regex.test(texto),
            `Término prohibido ${regex} encontrado en ${path.basename(filePath)}: "${texto}"`,
          ).toBe(false);
        }
      }
    }
  });
});
