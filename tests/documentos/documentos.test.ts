import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  AlmacenamientoDiscoLocal,
  ErrorClaveAlmacenamientoInvalida,
} from "../../src/integrations/almacenamiento";
import type { UsuarioAcceso } from "../../src/lib/acceso";
import {
  ErrorIntegridadDocumento,
  ErrorPermisoDocumento,
  ErrorValidacionDocumento,
  TAMANO_MAXIMO_BYTES,
  calcularSha256,
  construirContentDisposition,
  crearServicioDocumentos,
  sanitizarNombreArchivo,
  type CrearDocumentoPersistidoInput,
  type DocumentoDTO,
  type FiltrosAuditoriaNormalizados,
  type FondoBasicoDTO,
  type ReemplazarDocumentoTxInput,
  type RegistroAuditoriaDTO,
  type RegistroAuditoriaInput,
  type RepositorioDocumentos,
  type ResultadoAuditoriaDTO,
} from "../../src/server/documentos";
import { responderDescargaArchivo } from "../../src/server/documentos/http";
import {
  esArchivoHtml,
  validarArchivoPresentacionComite,
} from "../../src/server/documentos/validacion";

interface EstadoMemoria {
  fondos: FondoBasicoDTO[];
  documentos: DocumentoDTO[];
  auditoria: RegistroAuditoriaDTO[];
  suscripcionesPorUsuario: Record<string, string[]>;
}

function crearRepositorioMemoria(estado: EstadoMemoria): RepositorioDocumentos {
  let secuenciaDoc = 0;
  let secuenciaAudit = 0;

  return {
    async fondoExiste(fondoId) {
      return estado.fondos.some((f) => f.id === fondoId);
    },
    async listarFondos(fondosIds) {
      if (!fondosIds) {
        return [...estado.fondos];
      }
      const set = new Set(fondosIds);
      return estado.fondos.filter((f) => set.has(f.id));
    },
    async obtenerPorId(documentoId) {
      const encontrado = estado.documentos.find((d) => d.id === documentoId);
      return encontrado ? { ...encontrado } : null;
    },
    async existeCodigoEnFondo(fondoId, codigoDocumento) {
      return estado.documentos.some(
        (d) => d.fondoId === fondoId && d.codigoDocumento === codigoDocumento,
      );
    },
    async crearConAuditoria(data: CrearDocumentoPersistidoInput, auditoria) {
      const colision = estado.documentos.some(
        (d) =>
          d.fondoId === data.fondoId &&
          d.codigoDocumento === data.codigoDocumento &&
          d.version === data.version,
      );
      if (colision) {
        throw new Error("Violación de unicidad (fondoId, codigoDocumento, version)");
      }
      secuenciaDoc += 1;
      const fondo = estado.fondos.find((f) => f.id === data.fondoId);
      const doc: DocumentoDTO = {
        id: `doc-${secuenciaDoc}`,
        ...data,
        createdAt: new Date("2026-12-10T15:00:00.000Z"),
        fondo,
      };
      estado.documentos.push(doc);

      secuenciaAudit += 1;
      estado.auditoria.push({
        id: `aud-${secuenciaAudit}`,
        actorId: auditoria.actorId,
        actorEmail: auditoria.actorEmail,
        action: auditoria.action,
        entityType: auditoria.entityType,
        entityId: doc.id,
        metadata: auditoria.metadata ?? null,
        ipAddress: auditoria.ipAddress ?? null,
        createdAt: new Date("2026-12-10T15:00:00.000Z"),
      });

      return { ...doc };
    },
    async reemplazarEnTransaccion(input: ReemplazarDocumentoTxInput) {
      const existentes = estado.documentos.filter(
        (d) => d.fondoId === input.fondoId && d.codigoDocumento === input.codigoDocumento,
      );
      const versionAnterior = existentes.reduce((max, item) => Math.max(max, item.version), 0);
      const versionNueva = versionAnterior + 1;

      for (const item of existentes) {
        item.esActual = false;
      }

      secuenciaDoc += 1;
      const fondo = estado.fondos.find((f) => f.id === input.fondoId);
      const nuevo: DocumentoDTO = {
        id: `doc-${secuenciaDoc}`,
        ...input.nuevoDocumento,
        version: versionNueva,
        esActual: true,
        createdAt: new Date("2026-12-15T15:00:00.000Z"),
        fondo,
      };
      estado.documentos.push(nuevo);

      secuenciaAudit += 1;
      estado.auditoria.push({
        id: `aud-${secuenciaAudit}`,
        actorId: input.auditoria.actorId,
        actorEmail: input.auditoria.actorEmail,
        action: input.auditoria.action,
        entityType: input.auditoria.entityType,
        entityId: nuevo.id,
        metadata: {
          ...input.auditoria.metadataBase,
          versionAnterior,
          versionNueva,
        },
        ipAddress: input.auditoria.ipAddress ?? null,
        createdAt: new Date("2026-12-15T15:00:00.000Z"),
      });

      return { ...nuevo };
    },
    async actualizarVisibilidadConAuditoria(documentoId, visible, auditoria) {
      const encontrado = estado.documentos.find((d) => d.id === documentoId);
      if (!encontrado) {
        throw new Error("Documento inexistente");
      }
      encontrado.visibleParaInversionistas = visible;

      secuenciaAudit += 1;
      estado.auditoria.push({
        id: `aud-${secuenciaAudit}`,
        actorId: auditoria.actorId,
        actorEmail: auditoria.actorEmail,
        action: auditoria.action,
        entityType: auditoria.entityType,
        entityId: documentoId,
        metadata: auditoria.metadata ?? null,
        ipAddress: auditoria.ipAddress ?? null,
        createdAt: new Date("2026-12-16T15:00:00.000Z"),
      });

      return { ...encontrado };
    },
    async listarPorFondos(fondosIds) {
      if (!fondosIds) {
        return estado.documentos.map((d) => ({ ...d }));
      }
      const set = new Set(fondosIds);
      return estado.documentos.filter((d) => set.has(d.fondoId)).map((d) => ({ ...d }));
    },
    async listarActualesVisibles(fondosIds) {
      const set = new Set(fondosIds);
      return estado.documentos
        .filter((d) => set.has(d.fondoId) && d.esActual && d.visibleParaInversionistas)
        .map((d) => ({ ...d }));
    },
    async obtenerFondosSuscritosIds(usuarioId) {
      return [...(estado.suscripcionesPorUsuario[usuarioId] ?? [])];
    },
    async registrarAuditoria(input: RegistroAuditoriaInput) {
      secuenciaAudit += 1;
      estado.auditoria.push({
        id: `aud-${secuenciaAudit}`,
        actorId: input.actorId,
        actorEmail: input.actorEmail,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        metadata: input.metadata ?? null,
        ipAddress: input.ipAddress ?? null,
        createdAt: new Date("2026-12-18T15:00:00.000Z"),
      });
    },
    async listarAuditoria(filtros: FiltrosAuditoriaNormalizados): Promise<ResultadoAuditoriaDTO> {
      const registros = estado.auditoria
        .filter((reg) => {
          if (filtros.actor) {
            const needle = filtros.actor.toLowerCase();
            const coincideEmail = (reg.actorEmail ?? "").toLowerCase().includes(needle);
            const coincideId = (reg.actorId ?? "").toLowerCase().includes(needle);
            if (!coincideEmail && !coincideId) {
              return false;
            }
          }
          if (filtros.action && reg.action !== filtros.action) {
            return false;
          }
          if (filtros.entityType && reg.entityType !== filtros.entityType) {
            return false;
          }
          if (filtros.desde && reg.createdAt.getTime() < filtros.desde.getTime()) {
            return false;
          }
          if (filtros.hasta && reg.createdAt.getTime() > filtros.hasta.getTime()) {
            return false;
          }
          return true;
        })
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .slice(0, filtros.limit);

      return {
        registros,
        accionesDisponibles: Array.from(new Set(estado.auditoria.map((r) => r.action))).sort(),
        entidadesDisponibles: Array.from(new Set(estado.auditoria.map((r) => r.entityType))).sort(),
      };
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

const ADMIN_SIN_2FA: UsuarioAcceso = {
  ...ADMIN,
  id: "u-admin-no2fa",
  twoFactorEnabled: false,
};

const BACKOFFICE_F1: UsuarioAcceso = {
  id: "u-bo",
  email: "backoffice@ejemplo.pe",
  nombre: "Carlos Paredes",
  rol: "BACKOFFICE",
  twoFactorEnabled: true,
  asignaciones: [{ fondoId: "fondo-1", rol: "BACKOFFICE" }],
};

const INVERSIONES: UsuarioAcceso = {
  id: "u-inv",
  email: "inversiones@ejemplo.pe",
  nombre: "Valeria Quispe",
  rol: "INVERSIONES",
  twoFactorEnabled: true,
  asignaciones: [{ fondoId: "fondo-1", rol: "INVERSIONES" }],
};

const COMITE: UsuarioAcceso = {
  id: "u-com",
  email: "comite@ejemplo.pe",
  nombre: "Jorge Salazar",
  rol: "COMITE",
  twoFactorEnabled: true,
  asignaciones: [{ fondoId: "fondo-1", rol: "COMITE" }],
};

const INVERSIONISTA: UsuarioAcceso = {
  id: "u-participe-1",
  email: "inversionista@ejemplo.pe",
  nombre: "Ana Torres",
  rol: "INVERSIONISTA",
  twoFactorEnabled: false,
  asignaciones: [{ fondoId: "fondo-1", rol: "INVERSIONISTA" }],
};

describe("documentos por fondo, almacenamiento local y registro de auditoría", () => {
  let tmpDir: string;
  let almacenamiento: AlmacenamientoDiscoLocal;
  let estado: EstadoMemoria;
  let servicio: ReturnType<typeof crearServicioDocumentos>;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "lockbridge-docs-test-"));
    almacenamiento = new AlmacenamientoDiscoLocal(tmpDir);
    estado = {
      fondos: [
        { id: "fondo-1", codigo: "FND-AND-01", nombre: "Fondo Andino Renta Fija I" },
        { id: "fondo-2", codigo: "FND-PAC-02", nombre: "Fondo Pacífico Inmobiliario II" },
      ],
      documentos: [],
      auditoria: [],
      suscripcionesPorUsuario: {
        "u-participe-1": ["fondo-1"],
      },
    };
    servicio = crearServicioDocumentos({
      repositorio: crearRepositorioMemoria(estado),
      almacenamiento,
    });
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it("sube v1, reemplaza por v2 y conserva intacta v1 en disco y en estado", async () => {
    const contenidoV1 = Buffer.from("Reglamento version 1 - contenido original", "utf8");
    const contenidoV2 = Buffer.from("Reglamento version 2 - contenido actualizado", "utf8");

    const v1 = await servicio.subirDocumento(BACKOFFICE_F1, {
      fondoId: "fondo-1",
      codigoDocumento: "reglamento-vigente",
      tipo: "REGLAMENTO",
      nombre: "Reglamento de participación",
      nombreArchivo: "reglamento-v1.pdf",
      mimeType: "application/pdf",
      contenido: contenidoV1,
      visibleParaInversionistas: true,
      ipAddress: "127.0.0.1",
    });

    expect(v1.version).toBe(1);
    expect(v1.esActual).toBe(true);
    expect(v1.hashSha256).toBe(calcularSha256(contenidoV1));

    const v1Persistido = estado.documentos.find((d) => d.id === v1.id);
    expect(v1Persistido).toBeDefined();
    const rutaV1 = v1Persistido!.ruta;

    const v2 = await servicio.reemplazarDocumento(BACKOFFICE_F1, v1.id, {
      nombreArchivo: "reglamento-v2.pdf",
      mimeType: "application/pdf",
      contenido: contenidoV2,
      ipAddress: "127.0.0.2",
    });

    expect(v2.version).toBe(2);
    expect(v2.esActual).toBe(true);
    expect(v2.codigoDocumento).toBe("reglamento-vigente");
    expect(v2.hashSha256).toBe(calcularSha256(contenidoV2));

    const v1Despues = estado.documentos.find((d) => d.id === v1.id)!;
    const v2Despues = estado.documentos.find((d) => d.id === v2.id)!;
    expect(v1Despues.esActual).toBe(false);
    expect(v2Despues.esActual).toBe(true);
    expect(v1Despues.ruta).not.toBe(v2Despues.ruta);

    // Ambas versiones siguen existiendo intactas en disco
    expect(await almacenamiento.existe(rutaV1)).toBe(true);
    expect(await almacenamiento.existe(v2Despues.ruta)).toBe(true);
    expect(await almacenamiento.leer(rutaV1)).toEqual(contenidoV1);
    expect(await almacenamiento.leer(v2Despues.ruta)).toEqual(contenidoV2);

    // Rechaza duplicar codigoDocumento usando subirDocumento
    await expect(
      servicio.subirDocumento(BACKOFFICE_F1, {
        fondoId: "fondo-1",
        codigoDocumento: "reglamento-vigente",
        tipo: "REGLAMENTO",
        nombre: "Reglamento duplicado",
        nombreArchivo: "otro.pdf",
        mimeType: "application/pdf",
        contenido: contenidoV1,
      }),
    ).rejects.toThrow(ErrorValidacionDocumento);

    // Verifica eventos AuditLog emitidos
    expect(estado.auditoria.map((a) => a.action)).toEqual([
      "DOCUMENTO_SUBIDO",
      "DOCUMENTO_REEMPLAZADO",
    ]);
    expect(estado.auditoria[1]?.metadata).toMatchObject({
      documentoAnteriorId: v1.id,
      versionAnterior: 1,
      versionNueva: 2,
    });
  });

  it("verifica SHA-256 al descargar y falla registrando incidente si el archivo fue alterado", async () => {
    const original = Buffer.from("One Sheet noviembre 2026", "utf8");
    const subido = await servicio.subirDocumento(ADMIN, {
      fondoId: "fondo-1",
      tipo: "REPORTE",
      nombre: "One Sheet noviembre 2026",
      nombreArchivo: "one-sheet-nov-2026.pdf",
      mimeType: "application/pdf",
      contenido: original,
      visibleParaInversionistas: true,
    });

    const descargaOk = await servicio.descargarDocumento(INVERSIONISTA, subido.id, ["fondo-1"]);
    expect(descargaOk.bytes).toEqual(original);
    expect(descargaOk.hashSha256).toBe(subido.hashSha256);
    expect(estado.auditoria.some((a) => a.action === "DOCUMENTO_DESCARGADO")).toBe(true);

    // Alterar el archivo directamente en disco
    const rutaInterna = estado.documentos.find((d) => d.id === subido.id)!.ruta;
    const rutaFisica = path.join(tmpDir, ...rutaInterna.split("/"));
    await fs.writeFile(rutaFisica, Buffer.from("CONTENIDO ALTERADO", "utf8"));

    await expect(servicio.descargarDocumento(ADMIN, subido.id)).rejects.toThrow(
      ErrorIntegridadDocumento,
    );

    const incidente = estado.auditoria.find((a) => a.action === "DOCUMENTO_INTEGRIDAD_INVALIDA");
    expect(incidente).toBeDefined();
    expect(incidente?.entityId).toBe(subido.id);
    expect(incidente?.metadata).toMatchObject({
      hashEsperado: subido.hashSha256,
      hashCalculado: calcularSha256(Buffer.from("CONTENIDO ALTERADO", "utf8")),
    });
  });

  it("previene path traversal y escape por symlink en AlmacenamientoDiscoLocal", async () => {
    const clavesInvalidas = [
      "",
      "../secreto.txt",
      "fondo-1/../../etc/passwd",
      "/etc/passwd",
      "fondo-1\\..\\secreto.txt",
      "fondo-1/./archivo.pdf",
      "fondo-1//archivo.pdf",
      "C:/windows/system32/config",
      "fondo-1/doc\0.pdf",
    ];

    for (const clave of clavesInvalidas) {
      await expect(almacenamiento.guardar(clave, Buffer.from("x"), "text/plain")).rejects.toThrow(
        ErrorClaveAlmacenamientoInvalida,
      );
      await expect(almacenamiento.leer(clave)).rejects.toThrow(ErrorClaveAlmacenamientoInvalida);
      await expect(almacenamiento.existe(clave)).rejects.toThrow(ErrorClaveAlmacenamientoInvalida);
    }

    // Probar escape mediante symlink que apunta fuera de tmpDir
    const exteriorDir = await fs.mkdtemp(path.join(os.tmpdir(), "lockbridge-ext-"));
    try {
      const archivoExterno = path.join(exteriorDir, "secreto.txt");
      await fs.writeFile(archivoExterno, "dato sensible");
      const enlace = path.join(tmpDir, "enlace-malicioso.txt");
      await fs.symlink(archivoExterno, enlace);

      await expect(almacenamiento.leer("enlace-malicioso.txt")).rejects.toThrow(
        ErrorClaveAlmacenamientoInvalida,
      );
      await expect(almacenamiento.existe("enlace-malicioso.txt")).rejects.toThrow(
        ErrorClaveAlmacenamientoInvalida,
      );
    } finally {
      await fs.rm(exteriorDir, { recursive: true, force: true });
    }
  });

  it("aísla descargas y listado del inversionista y restringe gestión por rol y fondo", async () => {
    const pdf = Buffer.from("Contenido PDF ficticio", "utf8");

    const docVisibleF1 = await servicio.subirDocumento(ADMIN, {
      fondoId: "fondo-1",
      tipo: "REPORTE",
      nombre: "Reporte visible F1",
      nombreArchivo: "reporte-f1.pdf",
      mimeType: "application/pdf",
      contenido: pdf,
      visibleParaInversionistas: true,
    });

    const docOcultoF1 = await servicio.subirDocumento(ADMIN, {
      fondoId: "fondo-1",
      tipo: "OTRO",
      nombre: "Borrador interno F1",
      nombreArchivo: "borrador-f1.pdf",
      mimeType: "application/pdf",
      contenido: pdf,
      visibleParaInversionistas: false,
    });

    const docVisibleF2 = await servicio.subirDocumento(ADMIN, {
      fondoId: "fondo-2",
      tipo: "REGLAMENTO",
      nombre: "Reglamento F2",
      nombreArchivo: "reglamento-f2.pdf",
      mimeType: "application/pdf",
      contenido: pdf,
      visibleParaInversionistas: true,
    });

    // Reemplaza docVisibleF1 para comprobar que la versión antigua v1 no sale en listado inversionista
    const docVisibleF1V2 = await servicio.reemplazarDocumento(ADMIN, docVisibleF1.id, {
      nombreArchivo: "reporte-f1-v2.pdf",
      mimeType: "application/pdf",
      contenido: Buffer.from("Contenido PDF v2", "utf8"),
    });

    // Inversionista ve solo v2 visible de fondo-1
    const vistaInversionista = await servicio.listarDocumentosInversionista(INVERSIONISTA);
    expect(vistaInversionista.fondos.map((f) => f.id)).toEqual(["fondo-1"]);
    expect(vistaInversionista.documentos.map((d) => d.id)).toEqual([docVisibleF1V2.id]);

    // Inversionista no descarga documento oculto ni de fondo sin suscripción
    await expect(servicio.descargarDocumento(INVERSIONISTA, docOcultoF1.id)).rejects.toThrow(
      ErrorPermisoDocumento,
    );
    await expect(servicio.descargarDocumento(INVERSIONISTA, docVisibleF2.id)).rejects.toThrow(
      ErrorPermisoDocumento,
    );

    // BACKOFFICE asignado solo a fondo-1 no accede a fondo-2
    await expect(servicio.descargarDocumento(BACKOFFICE_F1, docVisibleF2.id)).rejects.toThrow(
      ErrorPermisoDocumento,
    );
    await expect(
      servicio.subirDocumento(BACKOFFICE_F1, {
        fondoId: "fondo-2",
        tipo: "OTRO",
        nombre: "Intento no autorizado",
        nombreArchivo: "x.txt",
        mimeType: "text/plain",
        contenido: pdf,
      }),
    ).rejects.toThrow(ErrorPermisoDocumento);

    // ADMIN sin 2FA no puede descargar ni subir; COMITE no puede subir
    for (const rolSinSubida of [COMITE, ADMIN_SIN_2FA]) {
      await expect(
        servicio.subirDocumento(rolSinSubida, {
          fondoId: "fondo-1",
          tipo: "OTRO",
          nombre: "No permitido",
          nombreArchivo: "x.txt",
          mimeType: "text/plain",
          contenido: pdf,
        }),
      ).rejects.toThrow(ErrorPermisoDocumento);
    }
    await expect(servicio.descargarDocumento(ADMIN_SIN_2FA, docVisibleF1V2.id)).rejects.toThrow(
      ErrorPermisoDocumento,
    );

    // Cambiar visibilidad emite evento de auditoría
    const ocultado = await servicio.cambiarVisibilidadDocumento(
      BACKOFFICE_F1,
      docVisibleF1V2.id,
      false,
    );
    expect(ocultado.visibleParaInversionistas).toBe(false);
    expect(estado.auditoria.some((a) => a.action === "DOCUMENTO_VISIBILIDAD_ACTUALIZADA")).toBe(
      true,
    );
  });

  it("permite a INVERSIONES subir/reemplazar solo internos en fondos asignados y a INVERSIONES/COMITE descargar con auditoría", async () => {
    const pdfV1 = Buffer.from("Documento interno v1", "utf8");
    const pdfV2 = Buffer.from("Documento interno v2", "utf8");

    const docVisibleF1 = await servicio.subirDocumento(ADMIN, {
      fondoId: "fondo-1",
      tipo: "REGLAMENTO",
      nombre: "Reglamento visible F1",
      nombreArchivo: "reglamento-f1.pdf",
      mimeType: "application/pdf",
      contenido: pdfV1,
      visibleParaInversionistas: true,
    });

    const docOcultoF2 = await servicio.subirDocumento(ADMIN, {
      fondoId: "fondo-2",
      tipo: "OTRO",
      nombre: "Interno F2",
      nombreArchivo: "interno-f2.pdf",
      mimeType: "application/pdf",
      contenido: pdfV1,
      visibleParaInversionistas: false,
    });

    // INVERSIONES puede subir un documento interno en fondo asignado
    const internoF1 = await servicio.subirDocumento(INVERSIONES, {
      fondoId: "fondo-1",
      tipo: "REPORTE",
      nombre: "Evaluación interna F1",
      nombreArchivo: "eval-f1.pdf",
      mimeType: "application/pdf",
      contenido: pdfV1,
      visibleParaInversionistas: false,
    });
    expect(internoF1.visibleParaInversionistas).toBe(false);

    // INVERSIONES puede reemplazar un documento interno manteniéndolo interno
    const internoF1V2 = await servicio.reemplazarDocumento(INVERSIONES, internoF1.id, {
      nombreArchivo: "eval-f1-v2.pdf",
      mimeType: "application/pdf",
      contenido: pdfV2,
      visibleParaInversionistas: false,
    });
    expect(internoF1V2.version).toBe(2);
    expect(internoF1V2.visibleParaInversionistas).toBe(false);

    // INVERSIONES NO puede subir con visibleParaInversionistas: true
    await expect(
      servicio.subirDocumento(INVERSIONES, {
        fondoId: "fondo-1",
        tipo: "OTRO",
        nombre: "Intento visible",
        nombreArchivo: "x.pdf",
        mimeType: "application/pdf",
        contenido: pdfV1,
        visibleParaInversionistas: true,
      }),
    ).rejects.toThrow(ErrorPermisoDocumento);

    // INVERSIONES NO puede subir en fondo no asignado
    await expect(
      servicio.subirDocumento(INVERSIONES, {
        fondoId: "fondo-2",
        tipo: "OTRO",
        nombre: "Intento fondo ajeno",
        nombreArchivo: "x.pdf",
        mimeType: "application/pdf",
        contenido: pdfV1,
        visibleParaInversionistas: false,
      }),
    ).rejects.toThrow(ErrorPermisoDocumento);

    // INVERSIONES NO puede reemplazar un documento ya publicado para inversionistas
    await expect(
      servicio.reemplazarDocumento(INVERSIONES, docVisibleF1.id, {
        nombreArchivo: "tamper.pdf",
        mimeType: "application/pdf",
        contenido: pdfV2,
        visibleParaInversionistas: false,
      }),
    ).rejects.toThrow(ErrorPermisoDocumento);

    // INVERSIONES NO puede volver visible un documento interno al reemplazarlo ni con cambiarVisibilidadDocumento
    await expect(
      servicio.reemplazarDocumento(INVERSIONES, internoF1V2.id, {
        nombreArchivo: "eval-f1-v3.pdf",
        mimeType: "application/pdf",
        contenido: pdfV2,
        visibleParaInversionistas: true,
      }),
    ).rejects.toThrow(ErrorPermisoDocumento);
    await expect(
      servicio.cambiarVisibilidadDocumento(INVERSIONES, internoF1V2.id, true),
    ).rejects.toThrow(ErrorPermisoDocumento);

    // INVERSIONES y COMITE descargan en fondo asignado (tanto interno como visible)
    const descInv = await servicio.descargarDocumento(INVERSIONES, internoF1V2.id);
    expect(descInv.bytes).toEqual(pdfV2);
    const descCom = await servicio.descargarDocumento(COMITE, internoF1V2.id);
    expect(descCom.bytes).toEqual(pdfV2);
    const descComVis = await servicio.descargarDocumento(COMITE, docVisibleF1.id);
    expect(descComVis.bytes).toEqual(pdfV1);

    // INVERSIONES y COMITE NO descargan en fondo no asignado
    await expect(servicio.descargarDocumento(INVERSIONES, docOcultoF2.id)).rejects.toThrow(
      ErrorPermisoDocumento,
    );
    await expect(servicio.descargarDocumento(COMITE, docOcultoF2.id)).rejects.toThrow(
      ErrorPermisoDocumento,
    );

    // Verificar eventos AuditLog completos
    const accionesInv = estado.auditoria
      .filter((a) => a.actorId === INVERSIONES.id)
      .map((a) => a.action);
    expect(accionesInv).toEqual([
      "DOCUMENTO_SUBIDO",
      "DOCUMENTO_REEMPLAZADO",
      "DOCUMENTO_DESCARGADO",
    ]);
    const accionesCom = estado.auditoria
      .filter((a) => a.actorId === COMITE.id)
      .map((a) => a.action);
    expect(accionesCom).toEqual(["DOCUMENTO_DESCARGADO", "DOCUMENTO_DESCARGADO"]);
  });

  it("restringe listarRegistrosAuditoria estrictamente a ADMIN y aplica filtros", async () => {
    estado.auditoria.push(
      {
        id: "a-1",
        actorId: "u-admin",
        actorEmail: "admin@ejemplo.pe",
        action: "DOCUMENTO_SUBIDO",
        entityType: "documento",
        entityId: "doc-10",
        metadata: { fondoId: "fondo-1" },
        ipAddress: "10.0.0.1",
        createdAt: new Date("2026-12-01T15:00:00.000Z"),
      },
      {
        id: "a-2",
        actorId: "u-bo",
        actorEmail: "backoffice@ejemplo.pe",
        action: "DOCUMENTO_REEMPLAZADO",
        entityType: "documento",
        entityId: "doc-11",
        metadata: { fondoId: "fondo-1" },
        ipAddress: "10.0.0.2",
        createdAt: new Date("2026-12-10T15:00:00.000Z"),
      },
      {
        id: "a-3",
        actorId: "u-participe-1",
        actorEmail: "inversionista@ejemplo.pe",
        action: "AUTH_LOGIN_SUCCESS",
        entityType: "auth",
        entityId: "ses-1",
        metadata: null,
        ipAddress: "10.0.0.3",
        createdAt: new Date("2026-12-15T15:00:00.000Z"),
      },
    );

    for (const noAdmin of [
      BACKOFFICE_F1,
      INVERSIONES,
      COMITE,
      INVERSIONISTA,
      ADMIN_SIN_2FA,
      null,
    ]) {
      await expect(servicio.listarRegistrosAuditoria(noAdmin, {})).rejects.toThrow();
    }

    const todos = await servicio.listarRegistrosAuditoria(ADMIN, {});
    expect(todos.registros).toHaveLength(3);

    const porActor = await servicio.listarRegistrosAuditoria(ADMIN, { actor: "backoffice" });
    expect(porActor.registros.map((r) => r.id)).toEqual(["a-2"]);

    const porAccion = await servicio.listarRegistrosAuditoria(ADMIN, {
      action: "DOCUMENTO_SUBIDO",
    });
    expect(porAccion.registros.map((r) => r.id)).toEqual(["a-1"]);

    const porEntidad = await servicio.listarRegistrosAuditoria(ADMIN, { entityType: "auth" });
    expect(porEntidad.registros.map((r) => r.id)).toEqual(["a-3"]);

    const porFecha = await servicio.listarRegistrosAuditoria(ADMIN, {
      desde: "2026-12-05",
      hasta: "2026-12-12",
    });
    expect(porFecha.registros.map((r) => r.id)).toEqual(["a-2"]);

    await expect(
      servicio.listarRegistrosAuditoria(ADMIN, {
        desde: "2026-12-20",
        hasta: "2026-12-01",
      }),
    ).rejects.toThrow(ErrorValidacionDocumento);
  });

  it("valida tipos, tamaños y sanitiza nombres de archivo para Content-Disposition", async () => {
    expect(sanitizarNombreArchivo('../../malicioso\r\n;"test.pdf')).toBe("maliciosotest.pdf");
    const disposition = construirContentDisposition('reporte "anual"\r\nñ.pdf');
    expect(disposition).not.toContain("\r");
    expect(disposition).not.toContain("\n");
    expect(disposition.startsWith('attachment; filename="')).toBe(true);
    expect(disposition).toContain("filename*=UTF-8''");

    await expect(
      servicio.subirDocumento(ADMIN, {
        fondoId: "fondo-1",
        tipo: "OTRO",
        nombre: "Ejecutable",
        nombreArchivo: "virus.exe",
        mimeType: "application/octet-stream",
        contenido: Buffer.from("MZ"),
      }),
    ).rejects.toThrow(ErrorValidacionDocumento);

    await expect(
      servicio.subirDocumento(ADMIN, {
        fondoId: "fondo-1",
        tipo: "OTRO",
        nombre: "Archivo vacío",
        nombreArchivo: "vacio.pdf",
        mimeType: "application/pdf",
        contenido: Buffer.alloc(0),
      }),
    ).rejects.toThrow(ErrorValidacionDocumento);

    await expect(
      servicio.subirDocumento(ADMIN, {
        fondoId: "fondo-1",
        tipo: "OTRO",
        nombre: "Excede límite",
        nombreArchivo: "grande.txt",
        mimeType: "text/plain",
        contenido: Buffer.alloc(TAMANO_MAXIMO_BYTES + 1, 65),
      }),
    ).rejects.toThrow(ErrorValidacionDocumento);
  });

  it("rechaza .html, .pptx y .ppt en documentos generales y los admite solo para presentaciones a comité", async () => {
    for (const tipo of [
      "REGLAMENTO",
      "CONTRATO",
      "REPORTE",
      "SESION_SEGUIMIENTO",
      "OTRO",
    ] as const) {
      await expect(
        servicio.subirDocumento(ADMIN, {
          fondoId: "fondo-1",
          tipo,
          nombre: `Archivo HTML en ${tipo}`,
          nombreArchivo: "pagina.html",
          mimeType: "text/html",
          contenido: Buffer.from("<html><body>test</body></html>"),
        }),
      ).rejects.toThrow(ErrorValidacionDocumento);
    }

    await expect(
      servicio.subirDocumento(ADMIN, {
        fondoId: "fondo-1",
        tipo: "REPORTE",
        nombre: "Deck en reporte general",
        nombreArchivo: "deck.pptx",
        mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        contenido: Buffer.from("PK\x03\x04"),
      }),
    ).rejects.toThrow(ErrorValidacionDocumento);

    await expect(
      servicio.subirDocumento(ADMIN, {
        fondoId: "fondo-1",
        tipo: "OTRO",
        nombre: "Deck legacy en otro",
        nombreArchivo: "deck.ppt",
        mimeType: "application/vnd.ms-powerpoint",
        contenido: Buffer.from("PPT"),
      }),
    ).rejects.toThrow(ErrorValidacionDocumento);

    expect(
      validarArchivoPresentacionComite({
        nombreArchivo: "comite.pptx",
        mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        contenido: Buffer.from("PK\x03\x04"),
      }).extension,
    ).toBe(".pptx");
    expect(
      validarArchivoPresentacionComite({
        nombreArchivo: "comite.ppt",
        mimeType: "application/vnd.ms-powerpoint",
        contenido: Buffer.from("PPT"),
      }).extension,
    ).toBe(".ppt");
    expect(
      validarArchivoPresentacionComite({
        nombreArchivo: "comite.pdf",
        mimeType: "application/pdf",
        contenido: Buffer.from("%PDF-1.4"),
      }).extension,
    ).toBe(".pdf");
    expect(
      validarArchivoPresentacionComite({
        nombreArchivo: "comite.html",
        mimeType: "text/html",
        contenido: Buffer.from("<h1>Hola</h1>"),
      }).extension,
    ).toBe(".html");

    expect(() =>
      validarArchivoPresentacionComite({
        nombreArchivo: "comite.html",
        mimeType: "application/pdf",
        contenido: Buffer.from("<h1>Mismatch</h1>"),
      }),
    ).toThrow(ErrorValidacionDocumento);

    expect(esArchivoHtml("text/html; charset=utf-8", "deck.bin")).toBe(true);
    expect(esArchivoHtml("application/octet-stream", "deck.html")).toBe(true);
    expect(esArchivoHtml("application/pdf", "deck.pdf")).toBe(false);

    const resHtml = responderDescargaArchivo({
      bytes: Buffer.from("<script>alert(1)</script>"),
      nombreArchivo: "presentacion.html",
      mimeType: "text/html",
      hashSha256: "abc123",
    });
    expect(resHtml.headers.get("Content-Disposition")).toContain("attachment;");
    expect(resHtml.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(resHtml.headers.get("Content-Security-Policy")).toBe("sandbox");

    const resPdf = responderDescargaArchivo({
      bytes: Buffer.from("%PDF-1.4"),
      nombreArchivo: "presentacion.pdf",
      mimeType: "application/pdf",
      hashSha256: "def456",
    });
    expect(resPdf.headers.get("Content-Disposition")).toContain("attachment;");
    expect(resPdf.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(resPdf.headers.get("Content-Security-Policy")).toBeNull();
  });
});
