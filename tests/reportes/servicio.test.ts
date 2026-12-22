import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { AlmacenamientoDiscoLocal } from "../../src/integrations/almacenamiento";
import type { UsuarioAcceso } from "../../src/lib/acceso";
import { ErrorReporte } from "../../src/lib/reportes";
import {
  crearServicioReportes,
  type DocumentoMemoriaPersistido,
  type FondoResumenReporteDTO,
  type PublicarDocumentoMemoriaTxInput,
  type RegistroAuditoriaReporteInput,
  type RepositorioReportes,
  responderDescargaReporte,
} from "../../src/server/reportes";
import { crearDatosBasePrueba } from "./fixtures";

const ADMIN: UsuarioAcceso = {
  id: "u-admin",
  email: "admin@ejemplo.pe",
  nombre: "Admin",
  rol: "ADMIN",
  twoFactorEnabled: true,
  asignaciones: [],
};

const BACKOFFICE_ASIGNADO: UsuarioAcceso = {
  id: "u-bo-ok",
  email: "bo1@ejemplo.pe",
  nombre: "BO Asignado",
  rol: "BACKOFFICE",
  twoFactorEnabled: true,
  asignaciones: [{ fondoId: "fnd-prueba-01", rol: "BACKOFFICE" }],
};

const BACKOFFICE_NO_ASIGNADO: UsuarioAcceso = {
  id: "u-bo-otro",
  email: "bo2@ejemplo.pe",
  nombre: "BO Otro",
  rol: "BACKOFFICE",
  twoFactorEnabled: true,
  asignaciones: [{ fondoId: "fnd-ajeno", rol: "BACKOFFICE" }],
};

const BACKOFFICE_SIN_2FA: UsuarioAcceso = {
  id: "u-bo-no2fa",
  email: "bo3@ejemplo.pe",
  nombre: "BO Sin 2FA",
  rol: "BACKOFFICE",
  twoFactorEnabled: false,
  asignaciones: [{ fondoId: "fnd-prueba-01", rol: "BACKOFFICE" }],
};

const INVERSIONISTA: UsuarioAcceso = {
  id: "u-inv",
  email: "inv@ejemplo.pe",
  nombre: "Inversionista",
  rol: "INVERSIONISTA",
  twoFactorEnabled: false,
  asignaciones: [{ fondoId: "fnd-prueba-01", rol: "INVERSIONISTA" }],
};

const INVERSIONES: UsuarioAcceso = {
  id: "u-eq",
  email: "eq@ejemplo.pe",
  nombre: "Inversiones",
  rol: "INVERSIONES",
  twoFactorEnabled: true,
  asignaciones: [{ fondoId: "fnd-prueba-01", rol: "INVERSIONES" }],
};

const COMITE: UsuarioAcceso = {
  id: "u-com",
  email: "com@ejemplo.pe",
  nombre: "Comité",
  rol: "COMITE",
  twoFactorEnabled: true,
  asignaciones: [{ fondoId: "fnd-prueba-01", rol: "COMITE" }],
};

describe("servicio de reportes y memoria anual", () => {
  let tempDir = "";
  let almacenamiento: AlmacenamientoDiscoLocal;
  let documentos: DocumentoMemoriaPersistido[];
  let auditorias: RegistroAuditoriaReporteInput[];
  let repo: RepositorioReportes;

  beforeEach(async () => {
    if (!tempDir) {
      tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "lb-reportes-test-"));
    }
    almacenamiento = new AlmacenamientoDiscoLocal(tempDir);
    documentos = [];
    auditorias = [];

    repo = {
      async listarFondos(fondosIds): Promise<FondoResumenReporteDTO[]> {
        const todos: FondoResumenReporteDTO[] = [
          {
            id: "fnd-prueba-01",
            codigo: "FND-PRU-01",
            nombre: "Fondo Prueba",
            moneda: "PEN",
          },
        ];
        if (!fondosIds) return todos;
        return todos.filter((f) => fondosIds.includes(f.id));
      },
      async obtenerDatosBaseFondoAnio(fondoId, anio) {
        if (fondoId !== "fnd-prueba-01") return null;
        return crearDatosBasePrueba({
          anio,
          memoriasPublicadas: [...documentos],
        });
      },
      async publicarDocumentoMemoriaTx(input: PublicarDocumentoMemoriaTxInput) {
        const prevMax = documentos
          .filter((d) => d.codigoDocumento === input.codigoDocumento)
          .reduce((m, d) => Math.max(m, d.version), 0);
        for (const doc of documentos) {
          if (doc.codigoDocumento === input.codigoDocumento) {
            doc.esActual = false;
          }
        }
        const creado: DocumentoMemoriaPersistido = {
          id: `doc-${prevMax + 1}`,
          codigoDocumento: input.codigoDocumento,
          tipo: "REPORTE",
          nombre: input.nombre,
          nombreArchivo: input.nombreArchivo,
          version: prevMax + 1,
          esActual: true,
          visibleParaInversionistas: true,
          tamanoBytes: input.tamanoBytes,
          hashSha256: input.hashSha256,
          subidoPorCorreo: input.subidoPorCorreo,
          createdAt: new Date("2026-12-22T01:00:00.000Z"),
        };
        documentos.push(creado);
        auditorias.push({
          actorId: input.subidoPorId,
          actorEmail: input.subidoPorCorreo,
          action: "REPORTE_MEMORIA_PUBLICADO",
          entityType: "documento",
          entityId: creado.id,
          metadata: {
            fondoId: input.fondoId,
            anio: input.anio,
            codigoDocumento: input.codigoDocumento,
            version: creado.version,
          },
          ipAddress: input.ipAddress ?? null,
        });
        return creado;
      },
      async registrarAuditoria(input) {
        auditorias.push(input);
      },
    };
  });

  afterAll(async () => {
    if (tempDir) {
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  });

  it("bloquea usuarios no autenticados (401), sin 2FA (403) y roles no autorizados (403)", async () => {
    const servicio = crearServicioReportes({ repositorio: repo, almacenamiento });

    await expect(servicio.obtenerVistaReportesFondo(null, "fnd-prueba-01", 2026)).rejects.toThrow(
      ErrorReporte,
    );

    await expect(
      servicio.obtenerVistaReportesFondo(BACKOFFICE_SIN_2FA, "fnd-prueba-01", 2026),
    ).rejects.toMatchObject({ codigo: "SEGUNDO_FACTOR_REQUERIDO", statusHttp: 403 });

    for (const denegado of [BACKOFFICE_NO_ASIGNADO, INVERSIONISTA, INVERSIONES, COMITE]) {
      await expect(
        servicio.obtenerVistaReportesFondo(denegado, "fnd-prueba-01", 2026),
      ).rejects.toMatchObject({ codigo: "PERMISO_DENEGADO", statusHttp: 403 });

      await expect(
        servicio.publicarMemoriaEnDocumentos(denegado, "fnd-prueba-01", 2026),
      ).rejects.toMatchObject({ codigo: "PERMISO_DENEGADO", statusHttp: 403 });
    }
  });

  it("permite a ADMIN y BACKOFFICE asignado consultar, descargar con AuditLog y headers seguros", async () => {
    const servicio = crearServicioReportes({ repositorio: repo, almacenamiento });

    const vistaAdmin = await servicio.obtenerVistaReportesFondo(ADMIN, "fnd-prueba-01", 2026);
    expect(vistaAdmin.puedePublicar).toBe(true);
    expect(vistaAdmin.borradorMemoria.secciones).toHaveLength(8);
    expect(vistaAdmin.exportables).toHaveLength(4);

    const docx = await servicio.generarDescargaMemoriaDocx(
      BACKOFFICE_ASIGNADO,
      "fnd-prueba-01",
      2026,
      "127.0.0.1",
    );
    const respDocx = responderDescargaReporte(docx);
    expect(respDocx.headers.get("content-disposition")).toContain("attachment;");
    expect(respDocx.headers.get("x-content-type-options")).toBe("nosniff");
    expect(respDocx.headers.get("cache-control")).toBe("private, no-store");
    expect(respDocx.headers.get("x-document-sha256")).toBe(docx.hashSha256);

    const xlsx = await servicio.generarDescargaXlsx(
      BACKOFFICE_ASIGNADO,
      "fnd-prueba-01",
      2026,
      "pagos",
      "127.0.0.1",
    );
    const respXlsx = responderDescargaReporte(xlsx);
    expect(respXlsx.headers.get("content-disposition")).toContain("attachment;");
    expect(respXlsx.headers.get("x-content-type-options")).toBe("nosniff");
    expect(respXlsx.headers.get("cache-control")).toBe("private, no-store");

    expect(auditorias.map((a) => a.action)).toEqual([
      "REPORTE_MEMORIA_DOCX_DESCARGADO",
      "REPORTE_XLSX_DESCARGADO",
    ]);
  });

  it("publica la memoria anual en Documentos con versionado automático y visibilidad para inversionistas", async () => {
    const servicio = crearServicioReportes({ repositorio: repo, almacenamiento });

    const v1 = await servicio.publicarMemoriaEnDocumentos(
      BACKOFFICE_ASIGNADO,
      "fnd-prueba-01",
      2026,
      "127.0.0.1",
    );
    expect(v1.codigoDocumento).toBe("MEMORIA-ANUAL-2026");
    expect(v1.version).toBe(1);
    expect(v1.esActual).toBe(true);
    expect(v1.visibleParaInversionistas).toBe(true);

    const v2 = await servicio.publicarMemoriaEnDocumentos(
      ADMIN,
      "fnd-prueba-01",
      2026,
      "127.0.0.1",
    );
    expect(v2.version).toBe(2);
    expect(v2.esActual).toBe(true);
    expect(documentos[0]?.esActual).toBe(false);
    expect(documentos[1]?.esActual).toBe(true);

    expect(auditorias.filter((a) => a.action === "REPORTE_MEMORIA_PUBLICADO")).toHaveLength(2);
  });
});
