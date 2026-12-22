import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Prisma } from "@prisma/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AlmacenamientoDiscoLocal } from "../../src/integrations/almacenamiento/disco-local";
import {
  ErrorProveedorIdentidad,
  ProveedorIdentidadSimulado,
  obtenerProveedorIdentidad,
} from "../../src/integrations/identidad";
import {
  ErrorCumplimiento,
  TAMANO_MAXIMO_EVIDENCIA_BYTES,
  construirContentDispositionEvidencia,
  proyectarEstadoIdentidadInversionista,
  sanitizarNombreArchivoEvidencia,
  validarArchivoEvidencia,
  validarClaveRutaEvidencia,
} from "../../src/lib/cumplimiento";
import {
  calcularHashSha256,
  crearServicioCumplimiento,
  resolverDirectorioEvidencias,
} from "../../src/server/cumplimiento";
import type {
  ActorCumplimiento,
  AuditoriaCumplimientoInput,
  EvidenciaIdentidadDb,
  FichaCumplimientoDb,
  ParticipeCumplimientoDb,
  RepositorioCumplimiento,
  RepositorioCumplimientoTx,
  RevisionConRelacionesDb,
  RevisionCumplimientoDb,
  UsuarioCumplimientoDb,
  VerificacionIdentidadDb,
} from "../../src/server/cumplimiento/types";

// 1x1 PNG real mínimo para pruebas con firma mágica válida
const PNG_VALIDO = Buffer.from(
  "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082",
  "hex",
);
// JPEG mínimo con cabecera FF D8 FF E0
const JPEG_VALIDO = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01,
  0x00, 0x01, 0x00, 0x00, 0xff, 0xd9,
]);
// PDF mínimo con cabecera %PDF-
const PDF_VALIDO = Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n", "utf8");

class RepositorioCumplimientoMemoria implements RepositorioCumplimiento {
  usuarios = new Map<string, UsuarioCumplimientoDb>();
  fichas = new Map<string, FichaCumplimientoDb>();
  verificaciones = new Map<string, VerificacionIdentidadDb>();
  evidencias = new Map<string, EvidenciaIdentidadDb>();
  revisiones = new Map<string, RevisionCumplimientoDb>();
  participes = new Map<string, ParticipeCumplimientoDb>();
  auditoria: AuditoriaCumplimientoInput[] = [];
  private seq = 1;

  private nextId(prefix: string): string {
    const id = `${prefix}-${this.seq}`;
    this.seq += 1;
    return id;
  }

  private adjuntarRelaciones(rev: RevisionCumplimientoDb): RevisionConRelacionesDb {
    const usuario = this.usuarios.get(rev.usuarioId);
    const ficha = Array.from(this.fichas.values()).find((f) => f.id === rev.fichaClienteId);
    if (!usuario || !ficha) {
      throw new Error("Integridad de fixture rota en repositorio de memoria.");
    }
    const verifRaw = rev.verificacionId ? this.verificaciones.get(rev.verificacionId) : null;
    const verif = verifRaw
      ? {
          ...verifRaw,
          evidencias: Array.from(this.evidencias.values()).filter(
            (e) => e.verificacionId === verifRaw.id,
          ),
        }
      : null;
    return {
      ...rev,
      usuario: { ...usuario },
      fichaCliente: { ...ficha },
      verificacion: verif,
    };
  }

  async enTransaccion<T>(fn: (tx: RepositorioCumplimientoTx) => Promise<T>): Promise<T> {
    // Snapshot sencillo para rollback en pruebas de conflicto 409
    const snapFichas = new Map(Array.from(this.fichas.entries()).map(([k, v]) => [k, { ...v }]));
    const snapVerif = new Map(
      Array.from(this.verificaciones.entries()).map(([k, v]) => [
        k,
        { ...v, evidencias: [...v.evidencias] },
      ]),
    );
    const snapEvid = new Map(Array.from(this.evidencias.entries()).map(([k, v]) => [k, { ...v }]));
    const snapRev = new Map(Array.from(this.revisiones.entries()).map(([k, v]) => [k, { ...v }]));
    const snapPart = new Map(Array.from(this.participes.entries()).map(([k, v]) => [k, { ...v }]));
    const snapAuditLen = this.auditoria.length;

    const tx: RepositorioCumplimientoTx = {
      buscarUsuarioPorId: (id) => this.buscarUsuarioPorId(id),
      buscarFichaPorUsuarioId: (id) => this.buscarFichaPorUsuarioId(id),
      buscarUltimaVerificacionPorUsuario: (id) => this.buscarUltimaVerificacionPorUsuario(id),
      buscarUltimaRevisionPorFicha: (id) => this.buscarUltimaRevisionPorFicha(id),
      buscarRevisionConRelaciones: (id) => this.buscarRevisionConRelaciones(id),
      crearVerificacionIdentidad: async (input) => {
        const now = new Date();
        const row: VerificacionIdentidadDb = {
          id: input.id,
          usuarioId: input.usuarioId,
          fichaClienteId: input.fichaClienteId,
          proveedor: input.proveedor,
          referenciaExterna: input.referenciaExterna,
          resultado: input.resultado,
          puntajeCoincidencia: input.puntajeCoincidencia,
          documentoVigente: input.documentoVigente,
          fechaValidacion: input.fechaValidacion,
          detalleInterno: input.detalleInterno,
          createdAt: now,
          updatedAt: now,
          evidencias: [],
        };
        this.verificaciones.set(row.id, row);
        return { ...row, evidencias: [] };
      },
      crearEvidenciaIdentidad: async (input) => {
        const row: EvidenciaIdentidadDb = {
          id: this.nextId("ev"),
          verificacionId: input.verificacionId,
          tipo: input.tipo,
          nombreArchivo: input.nombreArchivo,
          mimeType: input.mimeType,
          tamanoBytes: input.tamanoBytes,
          ruta: input.ruta,
          hashSha256: input.hashSha256,
          createdAt: new Date(),
        };
        this.evidencias.set(row.id, row);
        return { ...row };
      },
      crearRevisionCumplimiento: async (input) => {
        const now = new Date();
        const row: RevisionCumplimientoDb = {
          id: this.nextId("rev"),
          usuarioId: input.usuarioId,
          fichaClienteId: input.fichaClienteId,
          verificacionId: input.verificacionId,
          listasControlResultado: "SIN_COINCIDENCIAS",
          listasControlDetalle: null,
          esPepVerificado: false,
          pepDetalleInterno: null,
          nivelRiesgo: "BAJO",
          decision: "PENDIENTE",
          observacionPublica: null,
          notasInternas: null,
          revisorId: null,
          revisorCorreo: null,
          revisadoEn: null,
          participeCreadoId: null,
          createdAt: now,
          updatedAt: now,
        };
        this.revisiones.set(row.id, row);
        return { ...row };
      },
      actualizarRevisionParaReenvio: async (input) => {
        const actual = this.revisiones.get(input.revisionId);
        if (!actual) throw new Error("Revision no encontrada");
        const updated: RevisionCumplimientoDb = {
          ...actual,
          verificacionId: input.verificacionId,
          decision: "PENDIENTE",
          observacionPublica: null,
          updatedAt: new Date(),
        };
        this.revisiones.set(updated.id, updated);
        return { ...updated };
      },
      actualizarFichaEstadoAlta: async (input) => {
        const ficha = Array.from(this.fichas.values()).find((f) => f.id === input.fichaClienteId);
        if (!ficha) throw new Error("Ficha no encontrada");
        this.fichas.set(ficha.usuarioId, {
          ...ficha,
          estadoAlta: input.estadoAlta,
          enviadoRevisionEn:
            input.enviadoRevisionEn !== undefined
              ? input.enviadoRevisionEn
              : ficha.enviadoRevisionEn,
          observacionCumplimiento: input.observacionCumplimiento,
        });
      },
      actualizarEvaluacionRevision: async (input) => {
        const actual = this.revisiones.get(input.revisionId);
        if (!actual) throw new Error("Revision no encontrada");
        const updated: RevisionCumplimientoDb = {
          ...actual,
          listasControlResultado: input.listasControlResultado,
          listasControlDetalle: input.listasControlDetalle,
          esPepVerificado: input.esPepVerificado,
          pepDetalleInterno: input.pepDetalleInterno,
          nivelRiesgo: input.nivelRiesgo,
          notasInternas: input.notasInternas,
          observacionPublica: input.observacionPublica,
          updatedAt: new Date(),
        };
        this.revisiones.set(updated.id, updated);
        return { ...updated };
      },
      aplicarDecisionRevision: async (input) => {
        const actual = this.revisiones.get(input.revisionId);
        if (!actual) throw new Error("Revision no encontrada");
        const updated: RevisionCumplimientoDb = {
          ...actual,
          decision: input.decision,
          observacionPublica: input.observacionPublica,
          notasInternas:
            input.notasInternas !== undefined ? input.notasInternas : actual.notasInternas,
          revisorId: input.revisorId,
          revisorCorreo: input.revisorCorreo,
          revisadoEn: input.revisadoEn,
          participeCreadoId:
            input.participeCreadoId !== undefined
              ? input.participeCreadoId
              : actual.participeCreadoId,
          updatedAt: new Date(),
        };
        this.revisiones.set(updated.id, updated);
        return { ...updated };
      },
      buscarParticipePorUsuarioId: async (usuarioId) => {
        const row = Array.from(this.participes.values()).find((p) => p.usuarioId === usuarioId);
        return row ? { ...row } : null;
      },
      existeParticipeConCorreoDistintoUsuario: async (correo, usuarioId) => {
        const norm = correo.trim().toLowerCase();
        return Array.from(this.participes.values()).some(
          (p) => p.correo.trim().toLowerCase() === norm && p.usuarioId !== usuarioId,
        );
      },
      crearParticipeDesdeAlta: async (input) => {
        const row: ParticipeCumplimientoDb = {
          id: this.nextId("prt"),
          usuarioId: input.usuarioId,
          correo: input.correo.trim().toLowerCase(),
          tipoPersona: input.tipoPersona,
          nombre: input.nombre,
          documentoEnmascarado: input.documentoEnmascarado,
          bancoAbono: input.bancoAbono,
          tipoCuentaAbono: input.tipoCuentaAbono,
          monedaCuentaAbono: input.monedaCuentaAbono,
          numeroCuentaAbono: input.numeroCuentaAbono,
        };
        this.participes.set(row.id, row);
        return { ...row };
      },
      actualizarParticipeVinculado: async (input) => {
        const actual = this.participes.get(input.participeId);
        if (!actual) throw new Error("Participe no encontrado");
        const updated: ParticipeCumplimientoDb = {
          ...actual,
          tipoPersona: input.tipoPersona,
          nombre: input.nombre,
          documentoEnmascarado: input.documentoEnmascarado,
          bancoAbono: input.bancoAbono ?? actual.bancoAbono,
          tipoCuentaAbono: input.tipoCuentaAbono ?? actual.tipoCuentaAbono,
          monedaCuentaAbono: input.monedaCuentaAbono ?? actual.monedaCuentaAbono,
          numeroCuentaAbono: input.numeroCuentaAbono ?? actual.numeroCuentaAbono,
        };
        this.participes.set(updated.id, updated);
        return { ...updated };
      },
      registrarAuditoria: async (input) => {
        this.auditoria.push({ ...input });
      },
    };

    try {
      return await fn(tx);
    } catch (error) {
      this.fichas = snapFichas;
      this.verificaciones = snapVerif;
      this.evidencias = snapEvid;
      this.revisiones = snapRev;
      this.participes = snapPart;
      this.auditoria.length = snapAuditLen;
      throw error;
    }
  }

  async buscarUsuarioPorId(usuarioId: string) {
    const row = this.usuarios.get(usuarioId);
    return row ? { ...row } : null;
  }

  async buscarFichaPorUsuarioId(usuarioId: string) {
    const row = this.fichas.get(usuarioId);
    return row ? { ...row } : null;
  }

  async buscarUltimaVerificacionPorUsuario(usuarioId: string) {
    const rows = Array.from(this.verificaciones.values())
      .filter((v) => v.usuarioId === usuarioId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    const top = rows[0];
    if (!top) return null;
    return {
      ...top,
      evidencias: Array.from(this.evidencias.values()).filter((e) => e.verificacionId === top.id),
    };
  }

  async buscarUltimaRevisionPorFicha(fichaClienteId: string) {
    const rows = Array.from(this.revisiones.values())
      .filter((r) => r.fichaClienteId === fichaClienteId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    return rows[0] ? { ...rows[0] } : null;
  }

  async listarRevisiones(decision?: RevisionCumplimientoDb["decision"]) {
    const rows = Array.from(this.revisiones.values())
      .filter((r) => (!decision ? true : r.decision === decision))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    return rows.map((r) => this.adjuntarRelaciones(r));
  }

  async contarRevisionesPorDecision() {
    const conteos = { PENDIENTE: 0, OBSERVADO: 0, APROBADO: 0, RECHAZADO: 0 };
    for (const r of this.revisiones.values()) {
      conteos[r.decision] += 1;
    }
    return conteos;
  }

  async buscarRevisionConRelaciones(revisionId: string) {
    const rev = this.revisiones.get(revisionId);
    return rev ? this.adjuntarRelaciones(rev) : null;
  }

  async buscarEvidenciaPorId(evidenciaId: string) {
    const ev = this.evidencias.get(evidenciaId);
    return ev ? { ...ev } : null;
  }

  async registrarAuditoria(input: AuditoriaCumplimientoInput) {
    this.auditoria.push({ ...input });
  }
}

function crearActor(
  overrides: Partial<ActorCumplimiento> & Pick<ActorCumplimiento, "id" | "rol">,
): ActorCumplimiento {
  return {
    email: `${overrides.rol.toLowerCase()}@ejemplo.pe`,
    nombre: `Usuario ${overrides.rol}`,
    twoFactorEnabled: true,
    autenticadoConMicrosoft: false,
    requiereCambioClave: false,
    ...overrides,
  };
}

describe("Identidad, prueba de vida y cumplimiento PLAFT (#32)", () => {
  let tmpDir: string;
  let repo: RepositorioCumplimientoMemoria;
  const investorUserId = "usr-inv-1";
  const investorEmail = "solicitante.ficticio@ejemplo.pe";
  const dniFicticio = "45128976";

  const actorInversionista = crearActor({
    id: investorUserId,
    rol: "INVERSIONISTA",
    email: investorEmail,
    twoFactorEnabled: false,
  });
  const actorBackoffice = crearActor({ id: "usr-bo-1", rol: "BACKOFFICE" });
  const actorAdmin = crearActor({ id: "usr-adm-1", rol: "ADMIN" });
  const actorInversiones = crearActor({ id: "usr-inv-eq", rol: "INVERSIONES" });
  const actorComite = crearActor({ id: "usr-com-1", rol: "COMITE" });

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "lb-cumplimiento-test-"));
    repo = new RepositorioCumplimientoMemoria();
    repo.usuarios.set(investorUserId, {
      id: investorUserId,
      email: investorEmail,
      name: "Camila Vega Paredes",
      rol: "INVERSIONISTA",
      emailVerified: true,
    });
    repo.fichas.set(investorUserId, {
      id: "ficha-1",
      usuarioId: investorUserId,
      estadoAlta: "EN_COMPLETADO",
      tipoDocumento: "DNI",
      numeroDocumento: dniFicticio,
      nombres: "Camila",
      apellidos: "Vega Paredes",
      razonSocial: null,
      telefono: "987654321",
      direccionCompleta: "Av. Primavera 1200",
      distrito: "Surco",
      ciudad: "Lima",
      ocupacion: "Arquitecta",
      origenFondos: "INGRESOS_TRABAJO",
      origenFondosDetalle: null,
      esPep: false,
      pepDetalle: null,
      vigenteHasta: new Date("2027-12-22T23:59:59Z"),
      bancoPago: "Interbank",
      tipoCuentaPago: "AHORROS",
      monedaCuentaPago: "USD",
      numeroCuentaPago: "200300400500",
      titularCuentaPago: "Camila Vega Paredes",
      titularidadConfirmada: true,
      enviadoRevisionEn: null,
      observacionCumplimiento: null,
    });
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it("selecciona el proveedor de identidad por variable de entorno IDENTIDAD_PROVEEDOR", async () => {
    expect(obtenerProveedorIdentidad({}).tipo).toBe("SIMULADO");
    expect(obtenerProveedorIdentidad({ IDENTIDAD_PROVEEDOR: "simulado" }).tipo).toBe("SIMULADO");
    expect(obtenerProveedorIdentidad({ IDENTIDAD_PROVEEDOR: "didit" }).tipo).toBe("DIDIT");
    expect(obtenerProveedorIdentidad({ IDENTIDAD_PROVEEDOR: "veridas" }).tipo).toBe("VERIDAS");
    expect(obtenerProveedorIdentidad({ IDENTIDAD_PROVEEDOR: "autentikar" }).tipo).toBe(
      "AUTENTIKAR",
    );
    expect(obtenerProveedorIdentidad({ IDENTIDAD_PROVEEDOR: "sovos" }).tipo).toBe("SOVOS");
    expect(() => obtenerProveedorIdentidad({ IDENTIDAD_PROVEEDOR: "desconocido" })).toThrow(
      ErrorProveedorIdentidad,
    );

    const didit = obtenerProveedorIdentidad({ IDENTIDAD_PROVEEDOR: "didit" });
    await expect(
      didit.verificarIdentidad({
        solicitudId: "sol-1",
        usuarioId: investorUserId,
        tipoDocumento: "DNI",
        numeroDocumento: dniFicticio,
        nombres: "Camila",
        apellidos: "Vega",
        dniAnverso: { nombreArchivo: "a.png", mimeType: "image/png", contenido: PNG_VALIDO },
        dniReverso: { nombreArchivo: "r.png", mimeType: "image/png", contenido: PNG_VALIDO },
        selfiePruebaVida: {
          nombreArchivo: "s.jpg",
          mimeType: "image/jpeg",
          contenido: JPEG_VALIDO,
        },
      }),
    ).rejects.toMatchObject({ codigo: "PROVEEDOR_NO_CONFIGURADO" });
  });

  it("el adaptador simulado retorna Decimal exacto y escenarios deterministas sin llamadas externas", async () => {
    const prov = new ProveedorIdentidadSimulado();
    const base = {
      solicitudId: "sol-sim-1",
      usuarioId: investorUserId,
      tipoDocumento: "DNI" as const,
      numeroDocumento: dniFicticio,
      nombres: "Camila",
      apellidos: "Vega",
      dniAnverso: { nombreArchivo: "anverso.png", mimeType: "image/png", contenido: PNG_VALIDO },
      dniReverso: { nombreArchivo: "reverso.png", mimeType: "image/png", contenido: PNG_VALIDO },
      selfiePruebaVida: {
        nombreArchivo: "selfie.jpg",
        mimeType: "image/jpeg",
        contenido: JPEG_VALIDO,
      },
    };

    const ok = await prov.verificarIdentidad(base);
    expect(ok.resultado).toBe("VERIFICADA");
    expect(ok.puntajeCoincidencia).toBeInstanceOf(Prisma.Decimal);
    expect(ok.puntajeCoincidencia?.toFixed(2)).toBe("98.60");
    expect(ok.documentoVigente).toBe(true);

    const obs = await prov.verificarIdentidad({
      ...base,
      selfiePruebaVida: { ...base.selfiePruebaVida, nombreArchivo: "selfie_observada.jpg" },
    });
    expect(obs.resultado).toBe("OBSERVADA");
    expect(obs.puntajeCoincidencia?.toFixed(2)).toBe("76.40");

    const rech = await prov.verificarIdentidad({
      ...base,
      dniReverso: { ...base.dniReverso, nombreArchivo: "reverso_rechazada.png" },
    });
    expect(rech.resultado).toBe("RECHAZADA");
    expect(rech.puntajeCoincidencia?.toFixed(2)).toBe("42.10");
    expect(rech.documentoVigente).toBe(false);
  });

  it("valida formato, firma mágica, tamaño máximo de 5 MB, nombres y rutas fuera de public/", () => {
    const pdfDoc = validarArchivoEvidencia({
      tipo: "DNI_ANVERSO",
      nombreArchivo: "../../evil/dni.pdf",
      mimeType: "application/pdf",
      contenido: PDF_VALIDO,
    });
    expect(pdfDoc.nombreArchivo).toBe("dni.pdf");
    expect(pdfDoc.mimeType).toBe("application/pdf");

    expect(() =>
      validarArchivoEvidencia({
        tipo: "SELFIE_PRUEBA_VIDA",
        nombreArchivo: "selfie.pdf",
        mimeType: "application/pdf",
        contenido: PDF_VALIDO,
      }),
    ).toThrow(ErrorCumplimiento);

    expect(() =>
      validarArchivoEvidencia({
        tipo: "DNI_REVERSO",
        nombreArchivo: "falso.png",
        mimeType: "image/png",
        contenido: Buffer.from("texto malicioso"),
      }),
    ).toThrow(ErrorCumplimiento);

    expect(() =>
      validarArchivoEvidencia({
        tipo: "DNI_ANVERSO",
        nombreArchivo: "grande.png",
        mimeType: "image/png",
        contenido: Buffer.concat([PNG_VALIDO, Buffer.alloc(TAMANO_MAXIMO_EVIDENCIA_BYTES)]),
      }),
    ).toThrow(ErrorCumplimiento);

    expect(sanitizarNombreArchivoEvidencia("../ruta\\maliciosa?.png", "image/png")).toBe(
      "maliciosa_.png",
    );
    expect(() => validarClaveRutaEvidencia("../secret.png")).toThrow(ErrorCumplimiento);
    expect(() => validarClaveRutaEvidencia("/abs/identidad/a.png")).toThrow(ErrorCumplimiento);
    expect(() => validarClaveRutaEvidencia("documentos/a.png")).toThrow(ErrorCumplimiento);
    expect(() => validarClaveRutaEvidencia("identidad/../a.png")).toThrow(ErrorCumplimiento);

    expect(construirContentDispositionEvidencia("dni.png", "image/png", true)).toBe(
      'inline; filename="dni.png"',
    );
    expect(construirContentDispositionEvidencia("dni.pdf", "application/pdf", true)).toBe(
      'attachment; filename="dni.pdf"',
    );

    const cwdFake = "/tmp/proyecto-prueba";
    expect(() =>
      resolverDirectorioEvidencias(
        { DOCUMENTOS_STORAGE_DIR: "/tmp/proyecto-prueba/public/evidencias" },
        cwdFake,
      ),
    ).toThrow(ErrorCumplimiento);
  });

  it("flujo completo: subida con hash privado, proyección sin datos internos, RBAC 403/200 y auditoría sin PII", async () => {
    const almacenamiento = new AlmacenamientoDiscoLocal(tmpDir);
    const servicio = crearServicioCumplimiento({
      repositorio: repo,
      almacenamiento,
      obtenerProveedor: () => new ProveedorIdentidadSimulado(),
    });

    const estadoInversionista = await servicio.enviarVerificacionIdentidad({
      actor: actorInversionista,
      dniAnverso: { nombreArchivo: "anverso.png", mimeType: "image/png", contenido: PNG_VALIDO },
      dniReverso: { nombreArchivo: "reverso.png", mimeType: "image/png", contenido: PNG_VALIDO },
      selfiePruebaVida: {
        nombreArchivo: "selfie.jpg",
        mimeType: "image/jpeg",
        contenido: JPEG_VALIDO,
      },
      ipAddress: "127.0.0.1",
    });

    // Verificar proyección segura: cero campos internos expuestos al inversionista
    const serializado = JSON.stringify(estadoInversionista);
    for (const prohibido of [
      "puntajeCoincidencia",
      "detalleInterno",
      "listasControl",
      "pepDetalleInterno",
      "nivelRiesgo",
      "notasInternas",
      "hashSha256",
      "ruta",
      "98.60",
      "OFAC",
      dniFicticio,
    ]) {
      expect(serializado).not.toContain(prohibido);
    }
    expect(estadoInversionista.estadoIdentidad).toBe("VERIFICADA");
    expect(estadoInversionista.revisionEstado).toBe("EN_REVISION");

    const bandeja = await servicio.listarBandeja({ actor: actorBackoffice });
    expect(bandeja.conteos.PENDIENTE).toBe(1);
    const revisionId = bandeja.items[0]!.id;

    // RBAC estricto: otros roles reciben 403
    for (const noAutorizado of [actorInversionista, actorInversiones, actorComite]) {
      await expect(servicio.listarBandeja({ actor: noAutorizado })).rejects.toMatchObject({
        status: 403,
      });
      await expect(
        servicio.obtenerExpediente({ actor: noAutorizado, revisionId }),
      ).rejects.toMatchObject({ status: 403 });
    }

    // 2FA obligatorio para BACKOFFICE/ADMIN salvo SSO Microsoft
    const backofficeSin2fa = crearActor({
      id: "usr-bo-no2fa",
      rol: "BACKOFFICE",
      twoFactorEnabled: false,
      autenticadoConMicrosoft: false,
    });
    const backofficeMicrosoft = crearActor({
      id: "usr-bo-ms",
      rol: "BACKOFFICE",
      twoFactorEnabled: false,
      autenticadoConMicrosoft: true,
    });
    const previoEnv = process.env.SEGUNDO_FACTOR_OBLIGATORIO;
    delete process.env.SEGUNDO_FACTOR_OBLIGATORIO;
    try {
      await expect(servicio.listarBandeja({ actor: backofficeSin2fa })).rejects.toMatchObject({
        status: 403,
      });
      const okMs = await servicio.listarBandeja({ actor: backofficeMicrosoft });
      expect(okMs.conteos.PENDIENTE).toBe(1);
    } finally {
      if (previoEnv !== undefined) {
        process.env.SEGUNDO_FACTOR_OBLIGATORIO = previoEnv;
      }
    }

    const expediente = await servicio.obtenerExpediente({
      actor: actorAdmin,
      revisionId,
      ipAddress: "127.0.0.1",
    });
    expect(expediente.verificacion?.evidencias).toHaveLength(3);
    const evidenciaAnverso = expediente.verificacion!.evidencias.find(
      (e) => e.tipo === "DNI_ANVERSO",
    )!;
    expect(evidenciaAnverso.hashSha256).toBe(calcularHashSha256(PNG_VALIDO));

    // Evidencia: roles no autorizados -> 403; ADMIN/BACKOFFICE -> 200 + AuditLog
    await expect(
      servicio.descargarEvidencia({
        actor: actorInversionista,
        evidenciaId: evidenciaAnverso.id,
      }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      servicio.descargarEvidencia({
        actor: actorInversiones,
        evidenciaId: evidenciaAnverso.id,
      }),
    ).rejects.toMatchObject({ status: 403 });

    const descarga = await servicio.descargarEvidencia({
      actor: actorBackoffice,
      evidenciaId: evidenciaAnverso.id,
      modoVista: true,
      ipAddress: "127.0.0.1",
    });
    expect(descarga.buffer.equals(PNG_VALIDO)).toBe(true);
    expect(descarga.hashSha256).toBe(calcularHashSha256(PNG_VALIDO));

    const auditEv = repo.auditoria.find((a) => a.action === "EVIDENCIA_IDENTIDAD_CONSULTADA");
    expect(auditEv).toBeDefined();
    expect(auditEv?.metadata).toMatchObject({
      evidenciaId: evidenciaAnverso.id,
      hashSha256: evidenciaAnverso.hashSha256,
    });

    // Manipulación del archivo en disco detectada por SHA-256
    const evDb = await repo.buscarEvidenciaPorId(evidenciaAnverso.id);
    const rutaFisica = path.join(tmpDir, evDb!.ruta);
    await fs.writeFile(rutaFisica, Buffer.from("alterado"));
    await expect(
      servicio.descargarEvidencia({ actor: actorAdmin, evidenciaId: evidenciaAnverso.id }),
    ).rejects.toMatchObject({ codigo: "INTEGRIDAD_ARCHIVO", status: 500 });

    // Ningún log de auditoría debe contener el número de documento ni imágenes
    const auditSerializada = JSON.stringify(repo.auditoria);
    expect(auditSerializada).not.toContain(dniFicticio);
    expect(auditSerializada).not.toContain(PNG_VALIDO.toString("base64"));
  });

  it("aprobar crea Participe vinculado solo por usuarioId y retorna 409 si otro Participe tiene el mismo correo sin vínculo", async () => {
    const almacenamiento = new AlmacenamientoDiscoLocal(tmpDir);
    const servicio = crearServicioCumplimiento({
      repositorio: repo,
      almacenamiento,
      obtenerProveedor: () => new ProveedorIdentidadSimulado(),
    });

    await servicio.enviarVerificacionIdentidad({
      actor: actorInversionista,
      dniAnverso: { nombreArchivo: "a.png", mimeType: "image/png", contenido: PNG_VALIDO },
      dniReverso: { nombreArchivo: "r.png", mimeType: "image/png", contenido: PNG_VALIDO },
      selfiePruebaVida: { nombreArchivo: "s.jpg", mimeType: "image/jpeg", contenido: JPEG_VALIDO },
    });
    const bandeja = await servicio.listarBandeja({ actor: actorBackoffice });
    const revisionId = bandeja.items[0]!.id;

    // Sembrar Participe SIN usuarioId con el mismo correo
    repo.participes.set("prt-existente-sin-vinculo", {
      id: "prt-existente-sin-vinculo",
      usuarioId: null,
      correo: investorEmail,
      tipoPersona: "NATURAL",
      nombre: "Registro Legado",
      documentoEnmascarado: "••••0000",
      bancoAbono: null,
      tipoCuentaAbono: null,
      monedaCuentaAbono: null,
      numeroCuentaAbono: null,
    });

    // Debe devolver 409 Conflict y NUNCA enlazar por correo
    await expect(
      servicio.decidirRevision({
        actor: actorBackoffice,
        revisionId,
        payload: { decision: "APROBADO" },
      }),
    ).rejects.toMatchObject({ codigo: "CONFLICTO_PARTICIPE_CORREO", status: 409 });

    const participeSinCambios = repo.participes.get("prt-existente-sin-vinculo");
    expect(participeSinCambios?.usuarioId).toBeNull();
    expect(repo.fichas.get(investorUserId)?.estadoAlta).toBe("PENDIENTE_VERIFICACION");

    // Retirar conflicto -> aprobar crea un nuevo Participe con usuarioId correcto
    repo.participes.delete("prt-existente-sin-vinculo");

    const aprobado = await servicio.decidirRevision({
      actor: actorAdmin,
      revisionId,
      payload: {
        decision: "APROBADO",
        listasControlResultado: "SIN_COINCIDENCIAS",
        nivelRiesgo: "BAJO",
        esPepVerificado: false,
        notasInternas: "Expediente conforme según revisión.",
      },
    });
    expect(aprobado.decision).toBe("APROBADO");
    expect(aprobado.participeCreadoId).toBeTruthy();

    const participeCreado = repo.participes.get(aprobado.participeCreadoId!);
    expect(participeCreado?.usuarioId).toBe(investorUserId);
    expect(participeCreado?.correo).toBe(investorEmail);
    expect(repo.fichas.get(investorUserId)?.estadoAlta).toBe("APROBADO");

    // No se puede revertir una aprobación
    await expect(
      servicio.decidirRevision({
        actor: actorAdmin,
        revisionId,
        payload: {
          decision: "OBSERVADO",
          observacionPublica: "Intento de regresión.",
        },
      }),
    ).rejects.toMatchObject({ status: 409 });

    const auditAprob = repo.auditoria.find((a) => a.action === "CUMPLIMIENTO_APROBADO");
    expect(auditAprob?.metadata).toMatchObject({
      participeCreadoId: aprobado.participeCreadoId,
      usuarioId: investorUserId,
    });
  });

  it("flujo de observación y rechazo actualiza FichaCliente y expone solo observacionPublica", async () => {
    const almacenamiento = new AlmacenamientoDiscoLocal(tmpDir);
    const servicio = crearServicioCumplimiento({
      repositorio: repo,
      almacenamiento,
      obtenerProveedor: () => new ProveedorIdentidadSimulado(),
    });

    await servicio.enviarVerificacionIdentidad({
      actor: actorInversionista,
      dniAnverso: { nombreArchivo: "a.png", mimeType: "image/png", contenido: PNG_VALIDO },
      dniReverso: {
        nombreArchivo: "r_observada.png",
        mimeType: "image/png",
        contenido: PNG_VALIDO,
      },
      selfiePruebaVida: { nombreArchivo: "s.jpg", mimeType: "image/jpeg", contenido: JPEG_VALIDO },
    });
    const revId = (await servicio.listarBandeja({ actor: actorBackoffice })).items[0]!.id;

    // Sin observación pública -> 400
    await expect(
      servicio.decidirRevision({
        actor: actorBackoffice,
        revisionId: revId,
        payload: { decision: "OBSERVADO" },
      }),
    ).rejects.toMatchObject({ status: 400 });

    await servicio.decidirRevision({
      actor: actorBackoffice,
      revisionId: revId,
      payload: {
        decision: "OBSERVADO",
        observacionPublica: "Carga nuevamente el reverso de tu DNI con mayor iluminación.",
        notasInternas: "Detalle interno confidencial OFAC.",
      },
    });
    expect(repo.fichas.get(investorUserId)?.estadoAlta).toBe("OBSERVADO");

    const vistaInv = await servicio.obtenerEstadoIdentidadInversionista(actorInversionista);
    expect(vistaInv.revisionEstado).toBe("OBSERVADA");
    expect(vistaInv.observacionPublica).toBe(
      "Carga nuevamente el reverso de tu DNI con mayor iluminación.",
    );
    expect(JSON.stringify(vistaInv)).not.toContain("OFAC");

    // Proyección directa excluye campos extra aunque se pasen en objetos con propiedades adicionales
    const directa = proyectarEstadoIdentidadInversionista({
      correoVerificado: true,
      fichaCompleta: true,
      estadoAlta: "PENDIENTE_VERIFICACION",
      verificacion: {
        resultado: "VERIFICADA",
        fechaValidacion: new Date("2026-12-22T00:00:00Z"),
        evidenciasTipos: ["DNI_ANVERSO"],
      },
      revision: {
        decision: "PENDIENTE",
        observacionPublica: "No debe mostrarse si está pendiente",
      },
    });
    expect(directa.observacionPublica).toBeNull();
    expect(crypto.createHash("sha256").update(PNG_VALIDO).digest("hex")).toBe(
      calcularHashSha256(PNG_VALIDO),
    );
  });
});
