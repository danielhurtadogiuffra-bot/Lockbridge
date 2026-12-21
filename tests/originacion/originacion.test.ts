import { Prisma } from "@prisma/client";
import { beforeEach, describe, expect, it } from "vitest";
import type { UsuarioAcceso } from "../../src/lib/acceso";
import {
  ErrorOriginacion,
  PLANTILLA_SOLICITUD_INFORMACION,
  SIN_FONDO_ID,
  calcularDiasEnEtapa,
  construirBandejaRevision,
  parsearDecimalOpcional,
  parsearDecimalRequerido,
  puedeEditarFondoOriginacion,
  puedeVerFondoOriginacion,
  resumirOperacionesFondo,
  validarRuc,
  validarTipoOperacion,
} from "../../src/lib/originacion";
import {
  crearServicioOriginacion,
  type ArchivoEvaluacionRegistro,
  type DocumentoRegistro,
  type EventoBitacoraDTO,
  type FondoRegistro,
  type ItemSolicitudRegistro,
  type OperacionRegistro,
  type OriginadorDTO,
  type RegistroAuditoriaOriginacion,
  type RepositorioOriginacion,
  type UsuarioEquipoOptionDTO,
} from "../../src/server/originacion";
import { ErrorPermisoDocumento, type DocumentoPublicoDTO } from "../../src/server/documentos";

interface EstadoMemoria {
  fondos: FondoRegistro[];
  usuarios: UsuarioEquipoOptionDTO[];
  originadores: OriginadorDTO[];
  operaciones: OperacionRegistro[];
  documentos: DocumentoRegistro[];
  auditoria: (RegistroAuditoriaOriginacion & { id: string; createdAt: Date })[];
}

function crearDepsMemoria(estado: EstadoMemoria, ahoraFijo: Date) {
  let seq = 0;
  const nextId = (prefijo: string) => {
    seq += 1;
    return `${prefijo}-${seq}`;
  };

  const repositorio: RepositorioOriginacion = {
    async listarFondos(fondosIds) {
      if (!fondosIds) return [...estado.fondos];
      const set = new Set(fondosIds);
      return estado.fondos.filter((f) => set.has(f.id));
    },
    async obtenerFondoPorId(fondoId) {
      return estado.fondos.find((f) => f.id === fondoId) ?? null;
    },
    async listarUsuariosEquipo() {
      return [...estado.usuarios];
    },
    async obtenerUsuarioPorId(usuarioId) {
      return estado.usuarios.find((u) => u.id === usuarioId) ?? null;
    },
    async listarOriginadores() {
      return [...estado.originadores];
    },
    async obtenerOriginadorPorId(originadorId) {
      return estado.originadores.find((o) => o.id === originadorId) ?? null;
    },
    async obtenerOriginadorPorRuc(ruc) {
      return estado.originadores.find((o) => o.ruc === ruc) ?? null;
    },
    async crearOriginadorConAuditoria(data, auditoria) {
      const creado: OriginadorDTO = { id: nextId("orig"), ...data };
      estado.originadores.push(creado);
      estado.auditoria.push({
        id: nextId("aud"),
        ...auditoria,
        entityId: creado.id,
        createdAt: ahoraFijo,
      });
      return creado;
    },
    async listarOperaciones(opciones) {
      if (opciones.fondoId === null) {
        return estado.operaciones.filter((o) => o.fondoId === null);
      }
      if (typeof opciones.fondoId === "string") {
        return estado.operaciones.filter((o) => o.fondoId === opciones.fondoId);
      }
      const set = opciones.fondosIds ? new Set(opciones.fondosIds) : null;
      return estado.operaciones.filter((o) => {
        if (o.fondoId === null) return Boolean(opciones.incluirSinFondo);
        return set ? set.has(o.fondoId) : true;
      });
    },
    async obtenerOperacionPorId(operacionId) {
      return estado.operaciones.find((o) => o.id === operacionId) ?? null;
    },
    async obtenerItemPorId(itemId) {
      for (const op of estado.operaciones) {
        const item = op.itemsSolicitud.find((i) => i.id === itemId);
        if (item) return { ...item, operacion: op };
      }
      return null;
    },
    async crearItemsSolicitudSiFaltan(operacionId, items) {
      const op = estado.operaciones.find((o) => o.id === operacionId)!;
      if (op.itemsSolicitud.length > 0) return op.itemsSolicitud;
      op.itemsSolicitud = items.map((p) => ({
        id: nextId("item"),
        operacionId,
        orden: p.orden,
        bloque: p.bloque,
        item: p.item,
        solicitadoEn: ahoraFijo,
        entregadoEn: null,
        revisor: p.revisor,
        estado: "PENDIENTE",
        observacion: null,
        documentoId: null,
        documento: null,
      }));
      return op.itemsSolicitud;
    },
    async crearOperacionConAuditoria(input) {
      let originador: OriginadorDTO | null = null;
      let originadorId = input.operacion.originadorId;

      if (input.nuevoOriginador) {
        originador = { id: nextId("orig"), ...input.nuevoOriginador };
        originadorId = originador.id;
        estado.originadores.push(originador);
        estado.auditoria.push({
          id: nextId("aud"),
          actorId: input.auditoria.actorId,
          actorEmail: input.auditoria.actorEmail,
          action: "ORIGINADOR_CREADO",
          entityType: "originador",
          entityId: originador.id,
          metadata: { ruc: originador.ruc },
          createdAt: ahoraFijo,
        });
      } else if (originadorId) {
        originador = estado.originadores.find((o) => o.id === originadorId) ?? null;
      }

      const id = nextId("op");
      const itemsSolicitud: ItemSolicitudRegistro[] = input.items.map((p) => ({
        id: nextId("item"),
        operacionId: id,
        orden: p.orden,
        bloque: p.bloque,
        item: p.item,
        solicitadoEn: ahoraFijo,
        entregadoEn: null,
        revisor: p.revisor,
        estado: "PENDIENTE",
        observacion: null,
        documentoId: null,
        documento: null,
      }));

      const op: OperacionRegistro = {
        id,
        ...input.operacion,
        originadorId,
        fondo: input.operacion.fondoId
          ? (estado.fondos.find((f) => f.id === input.operacion.fondoId) ?? null)
          : null,
        originador,
        responsable: input.operacion.responsableId
          ? (estado.usuarios.find((u) => u.id === input.operacion.responsableId) ?? null)
          : null,
        tirProyecto: null,
        vanProyecto: null,
        ltv: null,
        coberturaDeuda: null,
        preventaMinima: null,
        ratingInterno: null,
        createdAt: ahoraFijo,
        updatedAt: ahoraFijo,
        itemsSolicitud,
        archivosEvaluacion: [],
      };
      estado.operaciones.push(op);
      estado.auditoria.push({
        id: nextId("aud"),
        ...input.auditoria,
        entityId: op.id,
        metadata: { ...(input.auditoria.metadata ?? {}), operacionId: op.id },
        createdAt: ahoraFijo,
      });
      return op;
    },
    async actualizarOperacionConAuditoria(operacionId, cambios, auditorias) {
      const op = estado.operaciones.find((o) => o.id === operacionId)!;
      if (cambios.fondoId !== undefined) {
        op.fondoId = cambios.fondoId;
        op.fondo = cambios.fondoId
          ? (estado.fondos.find((f) => f.id === cambios.fondoId) ?? null)
          : null;
      }
      if (cambios.nombre !== undefined) op.nombre = cambios.nombre;
      if (cambios.tipo !== undefined) op.tipo = cambios.tipo;
      if (cambios.monto !== undefined) op.monto = cambios.monto;
      if (cambios.moneda !== undefined) op.moneda = cambios.moneda;
      if (cambios.estado !== undefined) op.estado = cambios.estado;
      if (cambios.etapa !== undefined) op.etapa = cambios.etapa;
      if (cambios.etapaDesde !== undefined) op.etapaDesde = cambios.etapaDesde;
      if (cambios.proximaAccion !== undefined) op.proximaAccion = cambios.proximaAccion;
      if (cambios.garantiaResumen !== undefined) op.garantiaResumen = cambios.garantiaResumen;
      if (cambios.plazoMeses !== undefined) op.plazoMeses = cambios.plazoMeses;
      if (cambios.tasaAnual !== undefined) op.tasaAnual = cambios.tasaAnual;
      if (cambios.tirProyecto !== undefined) op.tirProyecto = cambios.tirProyecto;
      if (cambios.vanProyecto !== undefined) op.vanProyecto = cambios.vanProyecto;
      if (cambios.ltv !== undefined) op.ltv = cambios.ltv;
      if (cambios.coberturaDeuda !== undefined) op.coberturaDeuda = cambios.coberturaDeuda;
      if (cambios.preventaMinima !== undefined) op.preventaMinima = cambios.preventaMinima;
      if (cambios.ratingInterno !== undefined) op.ratingInterno = cambios.ratingInterno;
      if (cambios.originadorId !== undefined) {
        op.originadorId = cambios.originadorId;
        op.originador = cambios.originadorId
          ? (estado.originadores.find((o) => o.id === cambios.originadorId) ?? null)
          : null;
      }
      if (cambios.responsableId !== undefined) {
        op.responsableId = cambios.responsableId;
        op.responsable = cambios.responsableId
          ? (estado.usuarios.find((u) => u.id === cambios.responsableId) ?? null)
          : null;
      }
      op.updatedAt = ahoraFijo;
      for (const aud of auditorias) {
        estado.auditoria.push({ id: nextId("aud"), ...aud, createdAt: ahoraFijo });
      }
      return op;
    },
    async actualizarItemConAuditoria(itemId, cambios, avanzar, auditoria) {
      let encontrado: ItemSolicitudRegistro | null = null;
      for (const op of estado.operaciones) {
        const item = op.itemsSolicitud.find((i) => i.id === itemId);
        if (item) {
          item.estado = cambios.estado;
          if (cambios.observacion !== undefined) item.observacion = cambios.observacion;
          if (cambios.documentoId !== undefined) {
            item.documentoId = cambios.documentoId;
            item.documento = cambios.documentoId
              ? (estado.documentos.find((d) => d.id === cambios.documentoId) ?? null)
              : null;
          }
          if (cambios.entregadoEn !== undefined) item.entregadoEn = cambios.entregadoEn;
          encontrado = item;
          break;
        }
      }
      if (avanzar) {
        const op = estado.operaciones.find((o) => o.id === avanzar.operacionId)!;
        op.etapa = avanzar.etapa;
        op.etapaDesde = avanzar.etapaDesde;
      }
      estado.auditoria.push({ id: nextId("aud"), ...auditoria, createdAt: ahoraFijo });
      return encontrado!;
    },
    async crearArchivoEvaluacionConAuditoria(input, avanzar, auditoria) {
      const op = estado.operaciones.find((o) => o.id === input.operacionId)!;
      const doc = estado.documentos.find((d) => d.id === input.documentoId)!;
      const creado: ArchivoEvaluacionRegistro = {
        id: nextId("arch"),
        operacionId: input.operacionId,
        categoria: input.categoria,
        documentoId: input.documentoId,
        subidoPor: input.subidoPor,
        createdAt: ahoraFijo,
        documento: doc,
      };
      op.archivosEvaluacion.unshift(creado);
      if (avanzar) {
        op.etapa = avanzar.etapa;
        op.etapaDesde = avanzar.etapaDesde;
      }
      estado.auditoria.push({ id: nextId("aud"), ...auditoria, createdAt: ahoraFijo });
      return creado;
    },
    async listarBitacoraOperacion(operacionId): Promise<EventoBitacoraDTO[]> {
      return estado.auditoria
        .filter((a) => a.entityId === operacionId || a.metadata?.operacionId === operacionId)
        .map((a) => ({
          id: a.id,
          action: a.action,
          actorEmail: a.actorEmail,
          entityType: a.entityType,
          entityId: a.entityId,
          metadata: a.metadata ?? null,
          createdAt: a.createdAt.toISOString(),
        }));
    },
  };

  const documentos = {
    async subirDocumento(
      usuario: UsuarioAcceso | null | undefined,
      input: {
        fondoId: string;
        codigoDocumento?: string;
        tipo: "REGLAMENTO" | "CONTRATO" | "REPORTE" | "SESION_SEGUIMIENTO" | "OTRO";
        nombre: string;
        nombreArchivo: string;
        mimeType: string;
        contenido: Buffer;
        visibleParaInversionistas?: boolean;
      },
    ): Promise<DocumentoPublicoDTO> {
      if (!usuario || (usuario.rol !== "ADMIN" && usuario.rol !== "INVERSIONES")) {
        throw new ErrorPermisoDocumento("No permitido.");
      }
      if (input.visibleParaInversionistas && usuario.rol === "INVERSIONES") {
        throw new ErrorPermisoDocumento("Solo documentos internos.");
      }
      const doc: DocumentoRegistro = {
        id: nextId("doc"),
        fondoId: input.fondoId,
        nombre: input.nombre,
        nombreArchivo: input.nombreArchivo,
        mimeType: input.mimeType,
        tamanoBytes: input.contenido.byteLength,
        version: 1,
        hashSha256: "abc123",
        visibleParaInversionistas: Boolean(input.visibleParaInversionistas),
        createdAt: ahoraFijo,
      };
      estado.documentos.push(doc);
      estado.auditoria.push({
        id: nextId("aud"),
        actorId: usuario.id,
        actorEmail: usuario.email ?? null,
        action: "DOCUMENTO_SUBIDO",
        entityType: "documento",
        entityId: doc.id,
        metadata: { fondoId: doc.fondoId },
        createdAt: ahoraFijo,
      });
      return {
        ...doc,
        codigoDocumento: input.codigoDocumento ?? doc.id,
        tipo: input.tipo,
        esActual: true,
        subidoPorCorreo: usuario.email ?? "",
      };
    },
    async reemplazarDocumento(
      usuario: UsuarioAcceso | null | undefined,
      documentoId: string,
      input: { nombre?: string; nombreArchivo: string; mimeType: string; contenido: Buffer },
    ): Promise<DocumentoPublicoDTO> {
      if (!usuario || (usuario.rol !== "ADMIN" && usuario.rol !== "INVERSIONES")) {
        throw new ErrorPermisoDocumento("No permitido.");
      }
      const previo = estado.documentos.find((d) => d.id === documentoId)!;
      const nuevo: DocumentoRegistro = {
        id: nextId("doc"),
        fondoId: previo.fondoId,
        nombre: input.nombre ?? previo.nombre,
        nombreArchivo: input.nombreArchivo,
        mimeType: input.mimeType,
        tamanoBytes: input.contenido.byteLength,
        version: previo.version + 1,
        hashSha256: "def456",
        visibleParaInversionistas: false,
        createdAt: ahoraFijo,
      };
      estado.documentos.push(nuevo);
      estado.auditoria.push({
        id: nextId("aud"),
        actorId: usuario.id,
        actorEmail: usuario.email ?? null,
        action: "DOCUMENTO_REEMPLAZADO",
        entityType: "documento",
        entityId: nuevo.id,
        metadata: { fondoId: nuevo.fondoId },
        createdAt: ahoraFijo,
      });
      return {
        ...nuevo,
        codigoDocumento: nuevo.id,
        tipo: "OTRO",
        esActual: true,
        subidoPorCorreo: usuario.email ?? "",
      };
    },
    async descargarDocumento(usuario: UsuarioAcceso | null | undefined, documentoId: string) {
      const doc = estado.documentos.find((d) => d.id === documentoId);
      if (!usuario || !doc || !puedeVerFondoOriginacion(usuario, doc.fondoId)) {
        throw new ErrorPermisoDocumento("Sin permiso para descargar.");
      }
      estado.auditoria.push({
        id: nextId("aud"),
        actorId: usuario.id,
        actorEmail: usuario.email ?? null,
        action: "DOCUMENTO_DESCARGADO",
        entityType: "documento",
        entityId: doc.id,
        metadata: { fondoId: doc.fondoId },
        createdAt: ahoraFijo,
      });
      return {
        bytes: Buffer.from("PDF ficticio"),
        nombreArchivo: doc.nombreArchivo,
        mimeType: doc.mimeType,
        hashSha256: doc.hashSha256,
      };
    },
  };

  return { repositorio, documentos };
}

const ADMIN: UsuarioAcceso = {
  id: "u-admin",
  email: "admin@ejemplo.pe",
  nombre: "Lucía Mendoza",
  rol: "ADMIN",
  twoFactorEnabled: true,
  asignaciones: [],
};

const INVERSIONES_F1: UsuarioAcceso = {
  id: "u-inv",
  email: "inversiones@ejemplo.pe",
  nombre: "Valeria Quispe",
  rol: "INVERSIONES",
  twoFactorEnabled: true,
  asignaciones: [{ fondoId: "f-1", rol: "INVERSIONES" }],
};

const INVERSIONES_SIN_2FA: UsuarioAcceso = {
  ...INVERSIONES_F1,
  id: "u-inv-no2fa",
  twoFactorEnabled: false,
};

const COMITE_F1: UsuarioAcceso = {
  id: "u-com",
  email: "comite@ejemplo.pe",
  nombre: "Jorge Salazar",
  rol: "COMITE",
  twoFactorEnabled: true,
  asignaciones: [{ fondoId: "f-1", rol: "COMITE" }],
};

const INVERSIONISTA: UsuarioAcceso = {
  id: "u-part",
  email: "inversionista@ejemplo.pe",
  nombre: "Diego Morales",
  rol: "INVERSIONISTA",
  twoFactorEnabled: false,
  asignaciones: [{ fondoId: "f-1", rol: "INVERSIONISTA" }],
};

describe("dominio puro de originación", () => {
  it("valida RUC, montos Decimal y rechaza tipos inválidos (sin factoring)", () => {
    expect(validarRuc("20601234567")).toBe("20601234567");
    expect(() => validarRuc("12345")).toThrow(ErrorOriginacion);
    expect(parsearDecimalRequerido("1500000.50", "el monto").toFixed(2)).toBe("1500000.50");
    expect(() => parsearDecimalRequerido("0", "el monto")).toThrow(ErrorOriginacion);
    expect(parsearDecimalOpcional("", "la TIR")).toBeNull();
    expect(validarTipoOperacion("TITULIZACION_VARIABLE_CASCADA")).toBe(
      "TITULIZACION_VARIABLE_CASCADA",
    );
    expect(() => validarTipoOperacion("FACTORING")).toThrow(ErrorOriginacion);
    expect(PLANTILLA_SOLICITUD_INFORMACION).toHaveLength(8);
  });

  it("calcula días en etapa con alerta > 14 días y resume montos en Decimal", () => {
    const ahora = new Date("2026-12-21T12:00:00Z");
    expect(calcularDiasEnEtapa("EVALUACION", new Date("2026-12-01T12:00:00Z"), ahora)).toEqual({
      dias: 20,
      alertaRetraso: true,
    });
    expect(calcularDiasEnEtapa("DESEMBOLSADO", new Date("2026-10-01T12:00:00Z"), ahora)).toEqual({
      dias: null,
      alertaRetraso: false,
    });

    const resumen = resumirOperacionesFondo(
      [
        { etapa: "DESEMBOLSADO", monto: new Prisma.Decimal("1000000.10"), moneda: "USD" },
        { etapa: "EVALUACION", monto: new Prisma.Decimal("500000.20"), moneda: "USD" },
        { etapa: "PROSPECTO", monto: new Prisma.Decimal("250000.30"), moneda: "USD" },
      ],
      "USD",
    );
    expect(resumen.totalRegistrado.toFixed(2)).toBe("1750000.60");
    expect(resumen.multimoneda).toBe(false);
  });

  it("ordena bandeja de revisión por antigüedad y aplica permisos por rol y fondo", () => {
    const bandeja = construirBandejaRevision([
      {
        id: "op-nueva",
        nombre: "Proyecto Nuevo",
        fondoId: "f-1",
        fondoNombre: "Fondo Uno",
        etapa: "EVALUACION",
        etapaDesde: new Date("2026-12-18T00:00:00Z"),
        proximaAccion: "Cerrar modelo",
        responsableNombre: "Valeria",
        items: [],
      },
      {
        id: "op-antigua",
        nombre: "Proyecto Antiguo",
        fondoId: "f-1",
        fondoNombre: "Fondo Uno",
        etapa: "INFORMACION",
        etapaDesde: new Date("2026-12-01T00:00:00Z"),
        proximaAccion: null,
        responsableNombre: "Valeria",
        items: [
          {
            id: "i-1",
            bloque: "EMPRESA",
            item: "Estados financieros",
            estado: "ENTREGADO",
            solicitadoEn: new Date("2026-12-01T00:00:00Z"),
            entregadoEn: new Date("2026-12-03T00:00:00Z"),
            revisor: "Analista",
          },
        ],
      },
    ]);
    expect(bandeja[0]?.operacionId).toBe("op-antigua");
    expect(bandeja[1]?.operacionId).toBe("op-nueva");

    expect(puedeVerFondoOriginacion(ADMIN, null)).toBe(true);
    expect(puedeVerFondoOriginacion(INVERSIONES_F1, null)).toBe(true);
    expect(puedeVerFondoOriginacion(INVERSIONES_F1, "f-1")).toBe(true);
    expect(puedeVerFondoOriginacion(INVERSIONES_F1, "f-2")).toBe(false);
    expect(puedeVerFondoOriginacion(COMITE_F1, "f-1")).toBe(true);
    expect(puedeVerFondoOriginacion(COMITE_F1, null)).toBe(false);
    expect(puedeEditarFondoOriginacion(COMITE_F1, "f-1")).toBe(false);
    expect(puedeVerFondoOriginacion(INVERSIONISTA, "f-1")).toBe(false);
    expect(puedeVerFondoOriginacion(INVERSIONES_SIN_2FA, "f-1")).toBe(false);
  });
});

describe("servicio de originación por fondo", () => {
  const AHORA = new Date("2026-12-21T12:00:00Z");
  let estado: EstadoMemoria;
  let servicio: ReturnType<typeof crearServicioOriginacion>;

  beforeEach(() => {
    estado = {
      fondos: [
        {
          id: "f-1",
          codigo: "FND-01",
          nombre: "Fondo Andino Renta Fija I",
          moneda: "USD",
          estado: "ACTIVO",
        },
        {
          id: "f-2",
          codigo: "FND-02",
          nombre: "Fondo Pacífico Inmobiliario II",
          moneda: "USD",
          estado: "ACTIVO",
        },
      ],
      usuarios: [
        {
          id: "u-inv",
          nombre: "Valeria Quispe",
          email: "inversiones@ejemplo.pe",
          rol: "INVERSIONES",
        },
        { id: "u-admin", nombre: "Lucía Mendoza", email: "admin@ejemplo.pe", rol: "ADMIN" },
      ],
      originadores: [],
      operaciones: [],
      documentos: [],
      auditoria: [],
    };
    servicio = crearServicioOriginacion({
      ...crearDepsMemoria(estado, AHORA),
      ahora: () => AHORA,
    });
  });

  it("ejecuta ciclo completo: prospecto sin fondo, asignación auditada, docs, revisión, evaluación y envío a comité", async () => {
    // 1. INVERSIONES crea operación sin fondo asignado con nuevo originador
    const creada = await servicio.crearOperacion(INVERSIONES_F1, {
      fondoId: null,
      nombre: "Torre Barranco Sur",
      tipo: "TITULIZACION_VARIABLE_CASCADA",
      monto: "2400000.00",
      moneda: "USD",
      responsableId: "u-inv",
      nuevoOriginador: {
        razonSocial: "Desarrolladora Barranco S.A.C.",
        ruc: "20609998881",
        contactoNombre: "Sofía Rojas",
        contactoCorreo: "sofia@ejemplo.pe",
      },
    });
    expect(creada.fondoId).toBeNull();

    // Las vistas de fondo nunca incluyen operaciones sin fondo asignado
    const resumenF1Antes = await servicio.obtenerResumenFondoOriginacion(INVERSIONES_F1, "f-1");
    expect(resumenF1Antes.operaciones).toHaveLength(0);
    const resumenSinFondo = await servicio.obtenerResumenFondoOriginacion(
      INVERSIONES_F1,
      SIN_FONDO_ID,
    );
    expect(resumenSinFondo.operaciones).toHaveLength(1);

    // COMITE no ve "Sin fondo asignado" ni en contexto ni en resumen ni en ficha
    const ctxComite = await servicio.listarContextoEquipo(COMITE_F1);
    expect(ctxComite.puedeVerSinFondo).toBe(false);
    await expect(servicio.obtenerResumenFondoOriginacion(COMITE_F1, SIN_FONDO_ID)).rejects.toThrow(
      ErrorOriginacion,
    );
    await expect(servicio.obtenerFichaOperacion(COMITE_F1, creada.id)).rejects.toThrow(
      ErrorOriginacion,
    );

    // Sin fondo destino no deja adjuntar documentos ni enviar a comité
    const fichaInicial = await servicio.obtenerFichaOperacion(INVERSIONES_F1, creada.id);
    const primerItem = fichaInicial.itemsSolicitud[0]!;
    await expect(
      servicio.subirDocumentoItemSolicitud(INVERSIONES_F1, primerItem.id, {
        nombreArchivo: "accionistas.pdf",
        mimeType: "application/pdf",
        contenido: Buffer.from("PDF ficticio"),
      }),
    ).rejects.toThrow("Asigna un fondo destino");
    await expect(servicio.enviarOperacionAComite(INVERSIONES_F1, creada.id)).rejects.toThrow(
      "Asigna un fondo destino",
    );

    // 2. Asignar fondo f-1 emite OPERACION_FONDO_ASIGNADO
    const fichaAsignada = await servicio.actualizarResumenOperacion(INVERSIONES_F1, creada.id, {
      fondoId: "f-1",
    });
    expect(fichaAsignada.operacion.fondoId).toBe("f-1");
    expect(estado.auditoria.some((a) => a.action === "OPERACION_FONDO_ASIGNADO")).toBe(true);

    // 3. Subir y reemplazar documento en checklist (delega a documentos internos)
    const itemV1 = await servicio.subirDocumentoItemSolicitud(INVERSIONES_F1, primerItem.id, {
      nombreArchivo: "accionistas-v1.pdf",
      mimeType: "application/pdf",
      contenido: Buffer.from("v1"),
    });
    expect(itemV1.documento?.version).toBe(1);
    expect(itemV1.estado).toBe("ENTREGADO");

    const itemV2 = await servicio.subirDocumentoItemSolicitud(INVERSIONES_F1, primerItem.id, {
      nombreArchivo: "accionistas-v2.pdf",
      mimeType: "application/pdf",
      contenido: Buffer.from("v2"),
    });
    expect(itemV2.documento?.version).toBe(2);

    // 4. Observar exige observación; aprobar la limpia
    await expect(
      servicio.revisarItemSolicitud(INVERSIONES_F1, primerItem.id, { estado: "OBSERVADO" }),
    ).rejects.toThrow("Indica el motivo");
    const observado = await servicio.revisarItemSolicitud(INVERSIONES_F1, primerItem.id, {
      estado: "OBSERVADO",
      observacion: "Falta firma legal.",
    });
    expect(observado.observacion).toBe("Falta firma legal.");
    const aprobado = await servicio.revisarItemSolicitud(INVERSIONES_F1, primerItem.id, {
      estado: "APROBADO",
    });
    expect(aprobado.observacion).toBeNull();

    // 5. Evaluación y archivo de evaluación
    const evaluada = await servicio.guardarEvaluacionOperacion(INVERSIONES_F1, creada.id, {
      tirProyecto: "15.20",
      vanProyecto: "420000.00",
      ltv: "60.00",
      coberturaDeuda: "1.45",
      preventaMinima: "35.00",
      ratingInterno: "a-",
    });
    expect(evaluada.operacion.etapa).toBe("EVALUACION");
    expect(evaluada.operacion.ratingInterno).toBe("A-");

    const arch = await servicio.subirArchivoEvaluacion(
      INVERSIONES_F1,
      creada.id,
      "Evaluación financiera",
      {
        nombreArchivo: "modelo.xlsx",
        mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        contenido: Buffer.from("XLSX"),
      },
    );
    expect(arch.categoria).toBe("Evaluación financiera");

    // 6. COMITE solo lectura: puede ver y descargar en f-1, pero no mutar
    const fichaComite = await servicio.obtenerFichaOperacion(COMITE_F1, creada.id);
    expect(fichaComite.puedeEditar).toBe(false);
    const descargaComite = await servicio.descargarDocumentoOperacion(COMITE_F1, arch.documento.id);
    expect(descargaComite.nombreArchivo).toBe("modelo.xlsx");
    await expect(servicio.enviarOperacionAComite(COMITE_F1, creada.id)).rejects.toThrow(
      ErrorOriginacion,
    );

    // 7. INVERSIONES envía a comité
    const enComite = await servicio.enviarOperacionAComite(INVERSIONES_F1, creada.id);
    expect(enComite.operacion.etapa).toBe("COMITE");
    expect(enComite.operacion.estado).toBe("EN_COMITE");

    // 8. INVERSIONES no puede crear/ver en fondo no asignado f-2; ADMIN sí
    await expect(servicio.obtenerResumenFondoOriginacion(INVERSIONES_F1, "f-2")).rejects.toThrow(
      ErrorOriginacion,
    );
    const adminF2 = await servicio.obtenerResumenFondoOriginacion(ADMIN, "f-2");
    expect(adminF2.fondo.id).toBe("f-2");

    // 9. Verifica auditoría completa
    const acciones = estado.auditoria.map((a) => a.action);
    expect(acciones).toContain("ORIGINADOR_CREADO");
    expect(acciones).toContain("OPERACION_CREADA");
    expect(acciones).toContain("OPERACION_FONDO_ASIGNADO");
    expect(acciones).toContain("SOLICITUD_ITEM_DOCUMENTO_SUBIDO");
    expect(acciones).toContain("SOLICITUD_ITEM_REVISADO");
    expect(acciones).toContain("OPERACION_EVALUACION_GUARDADA");
    expect(acciones).toContain("OPERACION_ARCHIVO_EVALUACION_SUBIDO");
    expect(acciones).toContain("OPERACION_ENVIADA_A_COMITE");
    expect(acciones).toContain("DOCUMENTO_DESCARGADO");
  });
});
