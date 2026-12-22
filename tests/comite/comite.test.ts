import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Prisma } from "@prisma/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AlmacenamientoDiscoLocal } from "../../src/integrations/almacenamiento";
import type { UsuarioAcceso } from "../../src/lib/acceso";
import {
  ErrorComite,
  calcularMayoriaMinima,
  calcularResultadoVotacion,
  puedeGestionarComiteFondo,
  puedeVerComiteFondo,
  puedeVotarComiteFondo,
  validarQuorumConfirmado,
} from "../../src/lib/comite";
import {
  crearServicioComite,
  type ActaRegistroComite,
  type AnexoEvaluacionRegistro,
  type DocumentoRegistroComite,
  type FondoComiteDTO,
  type MiembroComiteDTO,
  type OperacionRegistroComite,
  type PresentacionRegistroComite,
  type RegistroAuditoriaComite,
  type RepositorioComite,
  type SesionRegistroComite,
  type VotoRegistroComite,
} from "../../src/server/comite";

interface EstadoComiteMemoria {
  fondos: FondoComiteDTO[];
  operaciones: OperacionRegistroComite[];
  miembrosPorFondo: Record<string, MiembroComiteDTO[]>;
  documentos: DocumentoRegistroComite[];
  presentaciones: PresentacionRegistroComite[];
  anexos: AnexoEvaluacionRegistro[];
  sesiones: SesionRegistroComite[];
  votos: VotoRegistroComite[];
  actas: ActaRegistroComite[];
  auditoria: (RegistroAuditoriaComite & { id: string; createdAt: Date })[];
}

function crearRepoMemoria(estado: EstadoComiteMemoria): RepositorioComite {
  let seqDoc = 0;
  let seqPres = 0;
  let seqSes = 0;
  let seqVoto = 0;
  let seqActa = 0;
  let seqAudit = 0;

  return {
    async listarFondos(fondosIds) {
      if (!fondosIds) return [...estado.fondos];
      const set = new Set(fondosIds);
      return estado.fondos.filter((f) => set.has(f.id));
    },
    async obtenerFondoPorId(fondoId) {
      return estado.fondos.find((f) => f.id === fondoId) ?? null;
    },
    async obtenerOperacionPorId(operacionId) {
      const op = estado.operaciones.find((o) => o.id === operacionId);
      return op ? { ...op } : null;
    },
    async listarOperacionesPorFondos(fondosIds) {
      const set = new Set(fondosIds);
      return estado.operaciones
        .filter((o) => o.fondoId && set.has(o.fondoId))
        .map((o) => ({ ...o }));
    },
    async listarMiembrosComiteFondo(fondoId) {
      return [...(estado.miembrosPorFondo[fondoId] ?? [])];
    },
    async listarPresentacionesOperacion(operacionId) {
      return estado.presentaciones
        .filter((p) => p.operacionId === operacionId)
        .sort((a, b) => b.version - a.version)
        .map((p) => ({ ...p, documento: { ...p.documento } }));
    },
    async listarPresentacionesActualesPorOperaciones(operacionIds) {
      const set = new Set(operacionIds);
      return estado.presentaciones
        .filter((p) => set.has(p.operacionId) && p.esActual)
        .map((p) => ({ ...p, documento: { ...p.documento } }));
    },
    async listarAnexosEvaluacion() {
      return [...estado.anexos];
    },
    async listarSesionesPorFondos(fondosIds) {
      const set = new Set(fondosIds);
      return estado.sesiones
        .filter((s) => set.has(s.fondoId))
        .sort((a, b) => b.fechaProgramada.getTime() - a.fechaProgramada.getTime())
        .map((s) => ({
          ...s,
          operaciones: s.operaciones.map((item) => ({
            ...item,
            operacion: estado.operaciones.find((o) => o.id === item.operacionId) ?? item.operacion,
          })),
        }));
    },
    async obtenerSesionPorId(sesionId) {
      const s = estado.sesiones.find((item) => item.id === sesionId);
      if (!s) return null;
      return {
        ...s,
        operaciones: s.operaciones.map((item) => ({
          ...item,
          operacion: estado.operaciones.find((o) => o.id === item.operacionId) ?? item.operacion,
        })),
      };
    },
    async listarVotosOperacion(operacionId, sesionId) {
      return estado.votos
        .filter((v) => v.operacionId === operacionId && (!sesionId || v.sesionId === sesionId))
        .map((v) => ({ ...v }));
    },
    async listarActasOperacion(operacionId) {
      return estado.actas
        .filter((a) => a.operacionId === operacionId)
        .sort((a, b) => b.emitidaEn.getTime() - a.emitidaEn.getTime())
        .map((a) => ({ ...a }));
    },
    async listarActasVigentesPorOperaciones(operacionIds) {
      const set = new Set(operacionIds);
      return estado.actas
        .filter((a) => set.has(a.operacionId) && a.esVigente)
        .map((a) => ({ ...a }));
    },
    async obtenerActaPorId(actaId) {
      const a = estado.actas.find((item) => item.id === actaId);
      return a ? { ...a } : null;
    },
    async obtenerDocumentoComitePorId(documentoId) {
      const esComite =
        estado.presentaciones.some((p) => p.documentoId === documentoId) ||
        estado.actas.some((a) => a.documentoId === documentoId);
      if (!esComite) return null;
      const doc = estado.documentos.find((d) => d.id === documentoId);
      return doc ? { ...doc } : null;
    },
    async registrarAuditoria(auditoria) {
      seqAudit += 1;
      estado.auditoria.push({ ...auditoria, id: `aud-${seqAudit}`, createdAt: new Date() });
    },
    async crearPresentacionYReiniciarVotos(input) {
      const prevDocs = estado.documentos.filter(
        (d) => d.fondoId === input.fondoId && d.codigoDocumento === input.codigoDocumento,
      );
      const nextDocV = prevDocs.reduce((m, d) => Math.max(m, d.version), 0) + 1;
      for (const d of prevDocs) d.esActual = false;

      seqDoc += 1;
      const doc: DocumentoRegistroComite = {
        id: `doc-${seqDoc}`,
        fondoId: input.fondoId,
        codigoDocumento: input.codigoDocumento,
        nombre: input.documento.nombre,
        nombreArchivo: input.documento.nombreArchivo,
        mimeType: input.documento.mimeType,
        tamanoBytes: input.documento.tamanoBytes,
        version: nextDocV,
        esActual: true,
        ruta: input.documento.ruta,
        hashSha256: input.documento.hashSha256,
        visibleParaInversionistas: false,
        createdAt: new Date("2026-12-21T15:00:00Z"),
      };
      estado.documentos.push(doc);

      const prevPres = estado.presentaciones.filter((p) => p.operacionId === input.operacionId);
      const nextPresV = prevPres.reduce((m, p) => Math.max(m, p.version), 0) + 1;
      for (const p of prevPres) p.esActual = false;

      seqPres += 1;
      const pres: PresentacionRegistroComite = {
        id: `pres-${seqPres}`,
        operacionId: input.operacionId,
        documentoId: doc.id,
        version: nextPresV,
        esActual: true,
        notas: input.notas,
        subidoPorId: input.subidoPorId,
        subidoPorCorreo: input.subidoPorCorreo,
        createdAt: new Date("2026-12-21T15:00:00Z"),
        documento: doc,
      };
      estado.presentaciones.push(pres);

      const votosPrevCount = estado.votos.filter((v) => v.operacionId === input.operacionId).length;
      estado.votos = estado.votos.filter((v) => v.operacionId !== input.operacionId);

      for (const a of estado.actas) {
        if (a.operacionId === input.operacionId) a.esVigente = false;
      }

      seqAudit += 1;
      estado.auditoria.push({
        ...input.auditoriaSubida,
        id: `aud-${seqAudit}`,
        entityId: input.operacionId,
        createdAt: new Date(),
      });

      if (votosPrevCount > 0 && input.auditoriaReinicio) {
        seqAudit += 1;
        estado.auditoria.push({
          ...input.auditoriaReinicio,
          id: `aud-${seqAudit}`,
          entityId: input.operacionId,
          createdAt: new Date(),
        });
      }

      return { ...pres, documento: { ...doc } };
    },
    async crearSesionConAuditoria(input) {
      seqSes += 1;
      const sesion: SesionRegistroComite = {
        id: `ses-${seqSes}`,
        fondoId: input.fondoId,
        fondo: estado.fondos.find((f) => f.id === input.fondoId)!,
        titulo: input.titulo,
        fechaProgramada: input.fechaProgramada,
        lugarOEnlace: input.lugarOEnlace,
        estado: "PROGRAMADA",
        quorumRequerido: input.quorumRequerido,
        miembrosPresentesIds: [],
        quorumConfirmado: false,
        quorumConfirmadoEn: null,
        quorumConfirmadoPorId: null,
        creadoPorId: input.creadoPorId,
        creadoPorCorreo: input.creadoPorCorreo,
        createdAt: new Date(),
        updatedAt: new Date(),
        operaciones: input.operacionesIds.map((opId, idx) => ({
          id: `so-${seqSes}-${idx}`,
          sesionId: `ses-${seqSes}`,
          operacionId: opId,
          orden: idx + 1,
          operacion: estado.operaciones.find((o) => o.id === opId)!,
        })),
      };
      estado.sesiones.push(sesion);
      seqAudit += 1;
      estado.auditoria.push({
        ...input.auditoria,
        id: `aud-${seqAudit}`,
        entityId: sesion.id,
        createdAt: new Date(),
      });
      return sesion;
    },
    async agregarOperacionASesionConAuditoria(input) {
      const sesion = estado.sesiones.find((s) => s.id === input.sesionId)!;
      if (!sesion.operaciones.some((item) => item.operacionId === input.operacionId)) {
        sesion.operaciones.push({
          id: `so-add-${Date.now()}`,
          sesionId: sesion.id,
          operacionId: input.operacionId,
          orden: sesion.operaciones.length + 1,
          operacion: estado.operaciones.find((o) => o.id === input.operacionId)!,
        });
      }
      seqAudit += 1;
      estado.auditoria.push({ ...input.auditoria, id: `aud-${seqAudit}`, createdAt: new Date() });
      return sesion;
    },
    async confirmarQuorumConAuditoria(input) {
      const sesion = estado.sesiones.find((s) => s.id === input.sesionId)!;
      sesion.miembrosPresentesIds = [...input.miembrosPresentesIds];
      sesion.quorumConfirmado = true;
      sesion.quorumConfirmadoEn = input.confirmadoEn;
      sesion.quorumConfirmadoPorId = input.confirmadoPorId;
      sesion.estado = "EN_CURSO";
      seqAudit += 1;
      estado.auditoria.push({ ...input.auditoria, id: `aud-${seqAudit}`, createdAt: new Date() });
      return sesion;
    },
    async registrarVotoYActualizarActa(input) {
      let voto = estado.votos.find(
        (v) =>
          v.sesionId === input.sesionId &&
          v.operacionId === input.operacionId &&
          v.usuarioId === input.usuarioId,
      );
      if (voto) {
        voto.presentacionId = input.presentacionId;
        voto.presentacionVersion = input.presentacionVersion;
        voto.decision = input.decision;
        voto.condicion = input.condicion;
        voto.updatedAt = input.ahora;
      } else {
        seqVoto += 1;
        voto = {
          id: `voto-${seqVoto}`,
          sesionId: input.sesionId,
          operacionId: input.operacionId,
          presentacionId: input.presentacionId,
          presentacionVersion: input.presentacionVersion,
          usuarioId: input.usuarioId,
          usuarioNombre: input.usuarioNombre,
          usuarioCorreo: input.usuarioCorreo,
          decision: input.decision,
          condicion: input.condicion,
          createdAt: input.ahora,
          updatedAt: input.ahora,
        };
        estado.votos.push(voto);
      }

      seqAudit += 1;
      estado.auditoria.push({
        ...input.auditoriaVoto,
        id: `aud-${seqAudit}`,
        entityId: input.operacionId,
        createdAt: input.ahora,
      });

      const votosActuales = estado.votos.filter(
        (v) =>
          v.sesionId === input.sesionId &&
          v.operacionId === input.operacionId &&
          v.presentacionId === input.presentacionId,
      );

      const evaluacion = input.evaluarActa(votosActuales);
      let acta: ActaRegistroComite | null = null;
      if (evaluacion.resultado) {
        for (const prev of estado.actas) {
          if (prev.operacionId === input.operacionId) prev.esVigente = false;
        }
        const doc = estado.documentos.find((d) => d.id === input.documentoId)!;
        const sesion = estado.sesiones.find((s) => s.id === input.sesionId)!;
        const op = estado.operaciones.find((o) => o.id === input.operacionId)!;

        seqActa += 1;
        acta = {
          id: `acta-${seqActa}`,
          codigoActa: input.codigoActa,
          sesionId: sesion.id,
          sesionTitulo: sesion.titulo,
          sesionFecha: sesion.fechaProgramada,
          operacionId: op.id,
          operacionNombre: op.nombre,
          fondoId: op.fondoId!,
          fondoNombre: op.fondo!.nombre,
          presentacionId: input.presentacionId,
          presentacionVersion: input.presentacionVersion,
          documentoId: input.documentoId,
          documentoNombreArchivo: doc.nombreArchivo,
          documentoMimeType: doc.mimeType,
          documentoHashSha256: doc.hashSha256,
          resultado: evaluacion.resultado,
          condiciones: evaluacion.condiciones,
          votosAprobar: evaluacion.votosAprobar,
          votosCondiciones: evaluacion.votosCondiciones,
          votosRechazar: evaluacion.votosRechazar,
          totalMiembros: input.totalMiembros,
          esVigente: true,
          detalleVotosJson: votosActuales.map((v) => ({
            usuarioId: v.usuarioId,
            usuarioNombre: v.usuarioNombre,
            usuarioCorreo: v.usuarioCorreo,
            decision: v.decision,
            condicion: v.condicion,
            emitidoEn: v.updatedAt.toISOString(),
          })),
          emitidaEn: input.ahora,
          emitidaPorId: input.usuarioId,
          emitidaPorCorreo: input.usuarioCorreo,
        };
        estado.actas.push(acta);

        seqAudit += 1;
        estado.auditoria.push({
          actorId: input.usuarioId,
          actorEmail: input.usuarioCorreo,
          action: "COMITE_ACTA_GENERADA",
          entityType: "acta_comite",
          entityId: acta.id,
          id: `aud-${seqAudit}`,
          createdAt: input.ahora,
        });

        if (evaluacion.cerrarOperacion) {
          op.comiteCerradaEn = input.ahora;
          seqAudit += 1;
          estado.auditoria.push({
            actorId: input.usuarioId,
            actorEmail: input.usuarioCorreo,
            action: "OPERACION_RECHAZADA_COMITE",
            entityType: "operacion",
            entityId: op.id,
            id: `aud-${seqAudit}`,
            createdAt: input.ahora,
          });
        }

        if (evaluacion.cerrarSesionSiCompleta) {
          const opsResueltas = new Set(
            estado.actas
              .filter((a) => a.sesionId === sesion.id && a.esVigente)
              .map((a) => a.operacionId),
          );
          if (sesion.operaciones.every((item) => opsResueltas.has(item.operacionId))) {
            sesion.estado = "CERRADA";
          }
        }
      }

      return { voto, acta };
    },
    async pasarAFormalizacionConAuditoria(input) {
      const op = estado.operaciones.find((o) => o.id === input.operacionId)!;
      op.etapa = "FORMALIZACION";
      seqAudit += 1;
      estado.auditoria.push({ ...input.auditoria, id: `aud-${seqAudit}`, createdAt: new Date() });
    },
  };
}

const ADMIN: UsuarioAcceso = {
  id: "u-admin",
  email: "admin@ejemplo.pe",
  nombre: "Lucía Mendoza",
  rol: "ADMIN",
  twoFactorEnabled: true,
  asignaciones: [{ fondoId: "fondo-1", rol: "ADMIN" }],
};

const INVERSIONES_F1: UsuarioAcceso = {
  id: "u-inv",
  email: "inversiones@ejemplo.pe",
  nombre: "Valeria Quispe",
  rol: "INVERSIONES",
  twoFactorEnabled: true,
  asignaciones: [{ fondoId: "fondo-1", rol: "INVERSIONES" }],
};

const COMITE_1: UsuarioAcceso = {
  id: "u-com-1",
  email: "comite1@ejemplo.pe",
  nombre: "Jorge Salazar",
  rol: "COMITE",
  twoFactorEnabled: true,
  asignaciones: [{ fondoId: "fondo-1", rol: "COMITE" }],
};

const COMITE_2: UsuarioAcceso = {
  id: "u-com-2",
  email: "comite2@ejemplo.pe",
  nombre: "Elena Ríos",
  rol: "COMITE",
  twoFactorEnabled: true,
  asignaciones: [{ fondoId: "fondo-1", rol: "COMITE" }],
};

const COMITE_3: UsuarioAcceso = {
  id: "u-com-3",
  email: "comite3@ejemplo.pe",
  nombre: "Martín Cáceres",
  rol: "COMITE",
  twoFactorEnabled: true,
  asignaciones: [{ fondoId: "fondo-1", rol: "COMITE" }],
};

const COMITE_OTRO_FONDO: UsuarioAcceso = {
  id: "u-com-otro",
  email: "otro@ejemplo.pe",
  nombre: "Ana Torres",
  rol: "COMITE",
  twoFactorEnabled: true,
  asignaciones: [{ fondoId: "fondo-2", rol: "COMITE" }],
};

const INVERSIONISTA: UsuarioAcceso = {
  id: "u-inversor",
  email: "inversor@ejemplo.pe",
  nombre: "Diego Morales",
  rol: "INVERSIONISTA",
  twoFactorEnabled: false,
  asignaciones: [{ fondoId: "fondo-1", rol: "INVERSIONISTA" }],
};

describe("Comité de inversiones · cálculos y permisos", () => {
  it("calcula mayoría simple, quórum, condiciones consolidadas y empates", () => {
    expect(calcularMayoriaMinima(0)).toBe(0);
    expect(calcularMayoriaMinima(1)).toBe(1);
    expect(calcularMayoriaMinima(2)).toBe(2);
    expect(calcularMayoriaMinima(3)).toBe(2);
    expect(calcularMayoriaMinima(4)).toBe(3);

    expect(validarQuorumConfirmado(["a", "b", "c"], ["a", "a"]).valido).toBe(false);
    expect(validarQuorumConfirmado(["a", "b", "c"], ["a", "b", "intruso"]).valido).toBe(true);

    expect(
      calcularResultadoVotacion(3, [
        { usuarioId: "a", usuarioNombre: "A", decision: "APROBAR", condicion: null },
        {
          usuarioId: "b",
          usuarioNombre: "B",
          decision: "APROBAR_CON_CONDICIONES",
          condicion: "Tasación actualizada antes del desembolso",
        },
      ]),
    ).toMatchObject({
      resultado: "APROBADO_CON_CONDICIONES",
      votosAprobar: 1,
      votosCondiciones: 1,
      votosRechazar: 0,
      condicionesConsolidadas: "B: Tasación actualizada antes del desembolso",
    });

    expect(
      calcularResultadoVotacion(2, [
        { usuarioId: "a", usuarioNombre: "A", decision: "APROBAR", condicion: null },
        { usuarioId: "b", usuarioNombre: "B", decision: "RECHAZAR", condicion: null },
      ]).resultado,
    ).toBe("EMPATE");

    expect(
      calcularResultadoVotacion(3, [
        { usuarioId: "a", usuarioNombre: "A", decision: "RECHAZAR", condicion: null },
        { usuarioId: "b", usuarioNombre: "B", decision: "RECHAZAR", condicion: null },
      ]).resultado,
    ).toBe("RECHAZADO");
  });

  it("restringe el voto exclusivamente a usuarios COMITE asignados al fondo", () => {
    expect(puedeVotarComiteFondo(COMITE_1, "fondo-1")).toBe(true);
    expect(puedeVotarComiteFondo(COMITE_1, "fondo-2")).toBe(false);
    expect(puedeVotarComiteFondo(COMITE_OTRO_FONDO, "fondo-1")).toBe(false);
    expect(puedeVotarComiteFondo(ADMIN, "fondo-1")).toBe(false);
    expect(puedeVotarComiteFondo(INVERSIONES_F1, "fondo-1")).toBe(false);
    expect(puedeVotarComiteFondo(INVERSIONISTA, "fondo-1")).toBe(false);

    expect(puedeGestionarComiteFondo(ADMIN, "fondo-1")).toBe(true);
    expect(puedeGestionarComiteFondo(INVERSIONES_F1, "fondo-1")).toBe(true);
    expect(puedeGestionarComiteFondo(COMITE_1, "fondo-1")).toBe(false);
    expect(puedeVerComiteFondo(COMITE_1, "fondo-1")).toBe(true);
    expect(puedeVerComiteFondo(COMITE_OTRO_FONDO, "fondo-1")).toBe(false);
  });
});

describe("Comité de inversiones · servicio transaccional", () => {
  let tmpDir: string;
  let estado: EstadoComiteMemoria;
  let servicio: ReturnType<typeof crearServicioComite>;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "lb-comite-test-"));
    const fondo1: FondoComiteDTO = {
      id: "fondo-1",
      codigo: "FND-01",
      nombre: "Fondo Andino",
      moneda: "USD",
    };
    estado = {
      fondos: [
        fondo1,
        { id: "fondo-2", codigo: "FND-02", nombre: "Fondo Pacífico", moneda: "PEN" },
      ],
      operaciones: [
        {
          id: "op-1",
          fondoId: "fondo-1",
          fondo: fondo1,
          nombre: "Torre Jesús María",
          tipo: "TITULIZACION_VARIABLE_CASCADA",
          monto: new Prisma.Decimal("3000000.00"),
          moneda: "USD",
          etapa: "COMITE",
          comiteCerradaEn: null,
          originadorNombre: "Vidarq SAC",
        },
        {
          id: "op-2",
          fondoId: "fondo-1",
          fondo: fondo1,
          nombre: "Mutuo M9",
          tipo: "PRESTAMO",
          monto: new Prisma.Decimal("800000.00"),
          moneda: "USD",
          etapa: "COMITE",
          comiteCerradaEn: null,
          originadorNombre: "Metrópoli SAC",
        },
      ],
      miembrosPorFondo: {
        "fondo-1": [
          { id: COMITE_1.id, nombre: COMITE_1.nombre!, email: COMITE_1.email! },
          { id: COMITE_2.id, nombre: COMITE_2.nombre!, email: COMITE_2.email! },
          { id: COMITE_3.id, nombre: COMITE_3.nombre!, email: COMITE_3.email! },
        ],
      },
      documentos: [],
      presentaciones: [],
      anexos: [],
      sesiones: [],
      votos: [],
      actas: [],
      auditoria: [],
    };
    servicio = crearServicioComite({
      repositorio: crearRepoMemoria(estado),
      almacenamiento: new AlmacenamientoDiscoLocal(tmpDir),
      ahora: () => new Date("2026-12-21T20:00:00.000Z"),
    });
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it("impide convocar votación sin presentación, permite PPTX/PPT/PDF/HTML y reinicia votos al subir nueva versión", async () => {
    // Sin presentación no se puede crear sesión
    await expect(
      servicio.crearSesionComite(INVERSIONES_F1, {
        fondoId: "fondo-1",
        titulo: "Comité diciembre",
        fechaProgramada: "2026-12-22T14:00:00Z",
        operacionesIds: ["op-1"],
      }),
    ).rejects.toThrow(/Sin presentación/);

    // Formato no permitido en presentación se rechaza
    await expect(
      servicio.subirPresentacionComite(INVERSIONES_F1, "op-1", {
        nombreArchivo: "virus.exe",
        mimeType: "application/octet-stream",
        contenido: Buffer.from("MZ"),
      }),
    ).rejects.toThrow(ErrorComite);

    // Subir v1 PPTX
    const v1 = await servicio.subirPresentacionComite(INVERSIONES_F1, "op-1", {
      nombreArchivo: "comite-torre-v1.pptx",
      mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      contenido: Buffer.from("PK\x03\x04pptx-ficticio"),
    });
    expect(v1.presentacionActual?.version).toBe(1);

    // Crear sesión con v1 y confirmar quórum con 2 de 3 miembros
    const sesion = await servicio.crearSesionComite(INVERSIONES_F1, {
      fondoId: "fondo-1",
      titulo: "Comité diciembre",
      fechaProgramada: "2026-12-22T14:00:00Z",
      operacionesIds: ["op-1"],
    });

    // Voto antes de confirmar quórum falla
    await expect(
      servicio.emitirVotoComite(COMITE_1, "op-1", { sesionId: sesion.id, decision: "APROBAR" }),
    ).rejects.toThrow(/quórum/i);

    // Confirmar quórum insuficiente falla
    await expect(
      servicio.confirmarQuorumSesion(INVERSIONES_F1, sesion.id, [COMITE_1.id]),
    ).rejects.toThrow(/al menos 2 de 3/);

    await servicio.confirmarQuorumSesion(INVERSIONES_F1, sesion.id, [COMITE_1.id, COMITE_2.id]);

    // ADMIN, INVERSIONES y COMITE de otro fondo no pueden votar
    await expect(
      servicio.emitirVotoComite(ADMIN, "op-1", { sesionId: sesion.id, decision: "APROBAR" }),
    ).rejects.toThrow(/Solo los miembros/);
    await expect(
      servicio.emitirVotoComite(INVERSIONES_F1, "op-1", {
        sesionId: sesion.id,
        decision: "APROBAR",
      }),
    ).rejects.toThrow(/Solo los miembros/);
    await expect(
      servicio.emitirVotoComite(COMITE_OTRO_FONDO, "op-1", {
        sesionId: sesion.id,
        decision: "APROBAR",
      }),
    ).rejects.toThrow(/Solo los miembros/);

    // Primer voto sobre v1 (1 de 3 -> aún pendiente)
    const trasVoto1 = await servicio.emitirVotoComite(COMITE_1, "op-1", {
      sesionId: sesion.id,
      decision: "APROBAR",
    });
    expect(trasVoto1.votos).toHaveLength(1);
    expect(trasVoto1.actaVigente).toBeNull();

    // Subir v2 en HTML -> reinicia votos y audita el reinicio
    const v2 = await servicio.subirPresentacionComite(INVERSIONES_F1, "op-1", {
      nombreArchivo: "comite-torre-v2.html",
      mimeType: "text/html",
      contenido: Buffer.from("<html><body><h1>Presentación v2</h1></body></html>"),
    });
    expect(v2.presentacionActual?.version).toBe(2);
    expect(v2.votos).toHaveLength(0);
    expect(estado.auditoria.some((a) => a.action === "COMITE_VOTOS_REINICIADOS")).toBe(true);

    // Descarga HTML incluye hash válido y audita descarga
    const descargaHtml = await servicio.descargarDocumentoComite(
      COMITE_1,
      v2.presentacionActual!.documentoId,
    );
    expect(descargaHtml.mimeType).toBe("text/html");
    expect(descargaHtml.bytes.toString("utf8")).toContain("Presentación v2");
  });

  it("exige condición en Aprobar con condiciones, genera acta con versión votada adjunta y habilita pasar a formalización", async () => {
    await servicio.subirPresentacionComite(INVERSIONES_F1, "op-1", {
      nombreArchivo: "deck.pdf",
      mimeType: "application/pdf",
      contenido: Buffer.from("%PDF-1.4 ficticio"),
    });
    const sesion = await servicio.crearSesionComite(INVERSIONES_F1, {
      fondoId: "fondo-1",
      titulo: "Comité ordinario",
      fechaProgramada: "2026-12-22T14:00:00Z",
      operacionesIds: ["op-1"],
    });
    await servicio.confirmarQuorumSesion(INVERSIONES_F1, sesion.id, [COMITE_1.id, COMITE_2.id]);

    // Sin condición falla
    await expect(
      servicio.emitirVotoComite(COMITE_1, "op-1", {
        sesionId: sesion.id,
        decision: "APROBAR_CON_CONDICIONES",
        condicion: " ",
      }),
    ).rejects.toThrow(/condición requerida/i);

    await servicio.emitirVotoComite(COMITE_1, "op-1", {
      sesionId: sesion.id,
      decision: "APROBAR_CON_CONDICIONES",
      condicion: "Tasación actualizada antes del desembolso.",
    });

    const trasMayoria = await servicio.emitirVotoComite(COMITE_2, "op-1", {
      sesionId: sesion.id,
      decision: "APROBAR",
    });

    expect(trasMayoria.actaVigente).not.toBeNull();
    expect(trasMayoria.actaVigente?.resultado).toBe("APROBADO_CON_CONDICIONES");
    expect(trasMayoria.actaVigente?.presentacionVersion).toBe(1);
    expect(trasMayoria.actaVigente?.condiciones).toContain("Tasación actualizada");
    expect(trasMayoria.permisos.puedePasarAFormalizacion).toBe(false);

    const vistaInversiones = await servicio.obtenerVistaComiteOperacion(INVERSIONES_F1, "op-1");
    expect(vistaInversiones.permisos.puedePasarAFormalizacion).toBe(true);

    const trasFormalizacion = await servicio.pasarOperacionAFormalizacion(INVERSIONES_F1, "op-1");
    expect(trasFormalizacion.operacion.etapa).toBe("FORMALIZACION");

    const actaDescarga = await servicio.descargarActaComite(COMITE_1, trasMayoria.actaVigente!.id);
    expect(actaDescarga.bytes.toString("utf8")).toContain("Tasación actualizada");
    expect(estado.auditoria.some((a) => a.action === "OPERACION_PASADA_A_FORMALIZACION")).toBe(
      true,
    );
    expect(estado.auditoria.some((a) => a.action === "COMITE_ACTA_GENERADA")).toBe(true);
  });

  it("cierra la operación cuando el comité la rechaza por mayoría", async () => {
    await servicio.subirPresentacionComite(INVERSIONES_F1, "op-2", {
      nombreArchivo: "mutuo-m9.ppt",
      mimeType: "application/vnd.ms-powerpoint",
      contenido: Buffer.from("PPT-ficticio"),
    });
    const sesion = await servicio.crearSesionComite(INVERSIONES_F1, {
      fondoId: "fondo-1",
      titulo: "Comité extraordinario",
      fechaProgramada: "2026-12-23T14:00:00Z",
      operacionesIds: ["op-2"],
    });
    await servicio.confirmarQuorumSesion(INVERSIONES_F1, sesion.id, [COMITE_1.id, COMITE_3.id]);

    await servicio.emitirVotoComite(COMITE_1, "op-2", {
      sesionId: sesion.id,
      decision: "RECHAZAR",
    });
    const trasRechazo = await servicio.emitirVotoComite(COMITE_3, "op-2", {
      sesionId: sesion.id,
      decision: "RECHAZAR",
    });

    expect(trasRechazo.estaCerradaRechazada).toBe(true);
    expect(trasRechazo.actaVigente?.resultado).toBe("RECHAZADO");
    expect(trasRechazo.permisos.puedePasarAFormalizacion).toBe(false);

    await expect(servicio.pasarOperacionAFormalizacion(INVERSIONES_F1, "op-2")).rejects.toThrow(
      /cerrada/i,
    );
    await expect(
      servicio.subirPresentacionComite(INVERSIONES_F1, "op-2", {
        nombreArchivo: "v2.pdf",
        mimeType: "application/pdf",
        contenido: Buffer.from("%PDF-1.4"),
      }),
    ).rejects.toThrow(/cerrada/i);
    expect(estado.auditoria.some((a) => a.action === "OPERACION_RECHAZADA_COMITE")).toBe(true);
  });
});
