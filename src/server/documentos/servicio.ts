import { randomUUID } from "node:crypto";
import { puede, type UsuarioAcceso } from "../../lib/acceso";
import {
  type DependenciasDocumentos,
  type DocumentoDTO,
  type DocumentoPublicoDTO,
  type EntradaReemplazarDocumento,
  type EntradaSubirDocumento,
  ErrorAutenticacionDocumento,
  ErrorDocumentoNoEncontrado,
  ErrorIntegridadDocumento,
  ErrorPermisoDocumento,
  ErrorValidacionDocumento,
  type FiltrosAuditoria,
  type FiltrosAuditoriaNormalizados,
  type FondoBasicoDTO,
  type ResultadoAuditoriaDTO,
  type ResultadoDescargaDocumento,
  type ResultadoListaInversionistaDTO,
} from "./types";
import {
  calcularSha256,
  esTipoDocumento,
  normalizarCodigoDocumento,
  parsearFechaFiltro,
  validarArchivoDocumento,
  validarNombreDocumento,
  validarSegmentoClave,
} from "./validacion";

function exigirUsuario(usuario: UsuarioAcceso | null | undefined): UsuarioAcceso {
  if (!usuario) {
    throw new ErrorAutenticacionDocumento();
  }
  return usuario;
}

function exigirGestionFondo(
  usuario: UsuarioAcceso | null | undefined,
  fondoId: string,
): UsuarioAcceso {
  const actor = exigirUsuario(usuario);
  const esRolGestor = actor.rol === "ADMIN" || actor.rol === "BACKOFFICE";
  if (!esRolGestor || !puede(actor, "fondo:administrar", fondoId)) {
    throw new ErrorPermisoDocumento("No tienes permiso para administrar documentos de este fondo.");
  }
  return actor;
}

function exigirSubidaOReemplazoDocumento(
  usuario: UsuarioAcceso | null | undefined,
  fondoId: string,
  visibleParaInversionistas: boolean,
): UsuarioAcceso {
  const actor = exigirUsuario(usuario);
  if (actor.rol === "ADMIN" || actor.rol === "BACKOFFICE") {
    if (!puede(actor, "fondo:administrar", fondoId)) {
      throw new ErrorPermisoDocumento(
        "No tienes permiso para administrar documentos de este fondo.",
      );
    }
    return actor;
  }

  if (actor.rol === "INVERSIONES") {
    if (!puede(actor, "fondo:evaluar", fondoId)) {
      throw new ErrorPermisoDocumento("No tienes permiso para subir documentos en este fondo.");
    }
    if (visibleParaInversionistas) {
      throw new ErrorPermisoDocumento(
        "El equipo de inversiones solo puede subir o reemplazar documentos internos.",
      );
    }
    return actor;
  }

  throw new ErrorPermisoDocumento("No tienes permiso para gestionar documentos de este fondo.");
}

function obtenerFondosBackofficePermitidos(usuario: UsuarioAcceso): string[] | undefined {
  if (usuario.rol === "ADMIN") {
    return undefined;
  }

  const ids = new Set<string>();
  for (const asignacion of usuario.asignaciones) {
    if (
      (asignacion.rol === "BACKOFFICE" || asignacion.rol === "ADMIN") &&
      puede(usuario, "fondo:ver", asignacion.fondoId)
    ) {
      ids.add(asignacion.fondoId);
    }
  }
  return Array.from(ids);
}

function mapearDocumentoPublico(doc: DocumentoDTO): DocumentoPublicoDTO {
  return {
    id: doc.id,
    fondoId: doc.fondoId,
    codigoDocumento: doc.codigoDocumento,
    tipo: doc.tipo,
    nombre: doc.nombre,
    nombreArchivo: doc.nombreArchivo,
    mimeType: doc.mimeType,
    tamanoBytes: doc.tamanoBytes,
    version: doc.version,
    esActual: doc.esActual,
    hashSha256: doc.hashSha256,
    visibleParaInversionistas: doc.visibleParaInversionistas,
    subidoPorCorreo: doc.subidoPorCorreo,
    createdAt: doc.createdAt,
    fondo: doc.fondo,
  };
}

function construirClaveAlmacenamiento(
  fondoId: string,
  codigoDocumento: string,
  extension: string,
): string {
  const fondoSeguro = validarSegmentoClave(fondoId, "fondo");
  const codigoSeguro = validarSegmentoClave(codigoDocumento, "documento");
  const extensionSegura = extension.replace(/[^a-z0-9.]/g, "");
  return `documentos/${fondoSeguro}/${codigoSeguro}/${randomUUID()}${extensionSegura}`;
}

export function crearServicioDocumentos(deps: DependenciasDocumentos) {
  const { repositorio, almacenamiento } = deps;

  return {
    async subirDocumento(
      usuario: UsuarioAcceso | null | undefined,
      input: EntradaSubirDocumento,
    ): Promise<DocumentoPublicoDTO> {
      const visibleParaInversionistas = Boolean(input.visibleParaInversionistas);
      const actor = exigirSubidaOReemplazoDocumento(
        usuario,
        input.fondoId,
        visibleParaInversionistas,
      );

      if (!esTipoDocumento(input.tipo)) {
        throw new ErrorValidacionDocumento("El tipo de documento seleccionado no es válido.");
      }

      const existeFondo = await repositorio.fondoExiste(input.fondoId);
      if (!existeFondo) {
        throw new ErrorValidacionDocumento("El fondo seleccionado no existe.", 404);
      }

      const nombre = validarNombreDocumento(input.nombre);
      const codigoDocumento = normalizarCodigoDocumento(input.codigoDocumento, nombre);
      const yaExisteCodigo = await repositorio.existeCodigoEnFondo(input.fondoId, codigoDocumento);
      if (yaExisteCodigo) {
        throw new ErrorValidacionDocumento(
          "Ya existe un documento con ese código en el fondo. Usa la opción de reemplazar para crear una nueva versión.",
          409,
        );
      }

      const archivo = validarArchivoDocumento({
        nombreArchivo: input.nombreArchivo,
        mimeType: input.mimeType,
        contenido: input.contenido,
      });

      const hashSha256 = calcularSha256(archivo.buffer);
      const ruta = construirClaveAlmacenamiento(input.fondoId, codigoDocumento, archivo.extension);

      await almacenamiento.guardar(ruta, archivo.buffer, archivo.mimeType);

      const creado = await repositorio.crearConAuditoria(
        {
          fondoId: input.fondoId,
          codigoDocumento,
          tipo: input.tipo,
          nombre,
          nombreArchivo: archivo.nombreArchivo,
          mimeType: archivo.mimeType,
          tamanoBytes: archivo.tamanoBytes,
          version: 1,
          esActual: true,
          ruta,
          hashSha256,
          visibleParaInversionistas,
          subidoPorId: actor.id,
          subidoPorCorreo: actor.email ?? "",
        },
        {
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: "DOCUMENTO_SUBIDO",
          entityType: "documento",
          metadata: {
            fondoId: input.fondoId,
            codigoDocumento,
            tipo: input.tipo,
            nombre,
            nombreArchivo: archivo.nombreArchivo,
            version: 1,
            tamanoBytes: archivo.tamanoBytes,
            hashSha256,
            visibleParaInversionistas,
          },
          ipAddress: input.ipAddress ?? null,
        },
      );

      return mapearDocumentoPublico(creado);
    },

    async reemplazarDocumento(
      usuario: UsuarioAcceso | null | undefined,
      documentoId: string,
      input: EntradaReemplazarDocumento,
    ): Promise<DocumentoPublicoDTO> {
      const actual = await repositorio.obtenerPorId(documentoId);
      if (!actual) {
        throw new ErrorDocumentoNoEncontrado();
      }

      const visibleParaInversionistas =
        input.visibleParaInversionistas !== undefined
          ? Boolean(input.visibleParaInversionistas)
          : actual.visibleParaInversionistas;
      const actor = exigirSubidaOReemplazoDocumento(
        usuario,
        actual.fondoId,
        actual.visibleParaInversionistas || visibleParaInversionistas,
      );
      const nombre = input.nombre ? validarNombreDocumento(input.nombre) : actual.nombre;

      const archivo = validarArchivoDocumento({
        nombreArchivo: input.nombreArchivo,
        mimeType: input.mimeType,
        contenido: input.contenido,
      });

      const hashSha256 = calcularSha256(archivo.buffer);
      const nuevaRuta = construirClaveAlmacenamiento(
        actual.fondoId,
        actual.codigoDocumento,
        archivo.extension,
      );

      await almacenamiento.guardar(nuevaRuta, archivo.buffer, archivo.mimeType);

      const nuevo = await repositorio.reemplazarEnTransaccion({
        fondoId: actual.fondoId,
        codigoDocumento: actual.codigoDocumento,
        documentoAnteriorId: actual.id,
        nuevoDocumento: {
          fondoId: actual.fondoId,
          codigoDocumento: actual.codigoDocumento,
          tipo: actual.tipo,
          nombre,
          nombreArchivo: archivo.nombreArchivo,
          mimeType: archivo.mimeType,
          tamanoBytes: archivo.tamanoBytes,
          ruta: nuevaRuta,
          hashSha256,
          visibleParaInversionistas,
          subidoPorId: actor.id,
          subidoPorCorreo: actor.email ?? "",
        },
        auditoria: {
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: "DOCUMENTO_REEMPLAZADO",
          entityType: "documento",
          metadataBase: {
            fondoId: actual.fondoId,
            codigoDocumento: actual.codigoDocumento,
            documentoAnteriorId: actual.id,
            tipo: actual.tipo,
            nombre,
            nombreArchivo: archivo.nombreArchivo,
            tamanoBytes: archivo.tamanoBytes,
            hashSha256,
            visibleParaInversionistas,
          },
          ipAddress: input.ipAddress ?? null,
        },
      });

      return mapearDocumentoPublico(nuevo);
    },

    async cambiarVisibilidadDocumento(
      usuario: UsuarioAcceso | null | undefined,
      documentoId: string,
      visible: boolean,
      ipAddress?: string | null,
    ): Promise<DocumentoPublicoDTO> {
      const actual = await repositorio.obtenerPorId(documentoId);
      if (!actual) {
        throw new ErrorDocumentoNoEncontrado();
      }

      const actor = exigirGestionFondo(usuario, actual.fondoId);

      const actualizado = await repositorio.actualizarVisibilidadConAuditoria(
        documentoId,
        Boolean(visible),
        {
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: "DOCUMENTO_VISIBILIDAD_ACTUALIZADA",
          entityType: "documento",
          entityId: actual.id,
          metadata: {
            fondoId: actual.fondoId,
            codigoDocumento: actual.codigoDocumento,
            version: actual.version,
            visibleAnterior: actual.visibleParaInversionistas,
            visibleNuevo: Boolean(visible),
          },
          ipAddress: ipAddress ?? null,
        },
      );

      return mapearDocumentoPublico(actualizado);
    },

    async descargarDocumento(
      usuario: UsuarioAcceso | null | undefined,
      documentoId: string,
      fondosSuscritosIds?: readonly string[],
      ipAddress?: string | null,
    ): Promise<ResultadoDescargaDocumento> {
      const actor = exigirUsuario(usuario);
      const doc = await repositorio.obtenerPorId(documentoId);
      if (!doc) {
        throw new ErrorDocumentoNoEncontrado();
      }

      let autorizado = false;
      if (actor.rol === "ADMIN") {
        autorizado = puede(actor, "fondo:ver", doc.fondoId);
      } else if (actor.rol === "BACKOFFICE") {
        autorizado = puede(actor, "fondo:ver", doc.fondoId);
      } else if (actor.rol === "INVERSIONES" || actor.rol === "COMITE") {
        autorizado = puede(actor, "fondo:ver", doc.fondoId);
      } else if (actor.rol === "INVERSIONISTA") {
        if (doc.visibleParaInversionistas) {
          const suscritos =
            fondosSuscritosIds ?? (await repositorio.obtenerFondosSuscritosIds(actor.id));
          autorizado = suscritos.includes(doc.fondoId);
        }
      }

      if (!autorizado) {
        throw new ErrorPermisoDocumento("No tienes permiso para descargar este documento.");
      }

      const bytes = await almacenamiento.leer(doc.ruta);
      const hashCalculado = calcularSha256(bytes);

      if (hashCalculado !== doc.hashSha256) {
        await repositorio.registrarAuditoria({
          actorId: actor.id,
          actorEmail: actor.email ?? null,
          action: "DOCUMENTO_INTEGRIDAD_INVALIDA",
          entityType: "documento",
          entityId: doc.id,
          metadata: {
            fondoId: doc.fondoId,
            codigoDocumento: doc.codigoDocumento,
            version: doc.version,
            hashEsperado: doc.hashSha256,
            hashCalculado,
          },
          ipAddress: ipAddress ?? null,
        });
        throw new ErrorIntegridadDocumento();
      }

      await repositorio.registrarAuditoria({
        actorId: actor.id,
        actorEmail: actor.email ?? null,
        action: "DOCUMENTO_DESCARGADO",
        entityType: "documento",
        entityId: doc.id,
        metadata: {
          fondoId: doc.fondoId,
          codigoDocumento: doc.codigoDocumento,
          version: doc.version,
          nombreArchivo: doc.nombreArchivo,
          hashSha256: hashCalculado,
        },
        ipAddress: ipAddress ?? null,
      });

      return {
        bytes,
        nombreArchivo: doc.nombreArchivo,
        mimeType: doc.mimeType,
        hashSha256: hashCalculado,
      };
    },

    async listarFondosBackoffice(
      usuario: UsuarioAcceso | null | undefined,
    ): Promise<FondoBasicoDTO[]> {
      const actor = exigirUsuario(usuario);
      if ((actor.rol !== "ADMIN" && actor.rol !== "BACKOFFICE") || !puede(actor, "fondo:ver")) {
        throw new ErrorPermisoDocumento("No tienes permiso para consultar los fondos.");
      }

      const permitidos = obtenerFondosBackofficePermitidos(actor);
      return repositorio.listarFondos(permitidos);
    },

    async listarDocumentosBackoffice(
      usuario: UsuarioAcceso | null | undefined,
      fondoId?: string,
    ): Promise<DocumentoPublicoDTO[]> {
      const actor = exigirUsuario(usuario);
      if (actor.rol !== "ADMIN" && actor.rol !== "BACKOFFICE") {
        throw new ErrorPermisoDocumento("No tienes permiso para listar documentos de gestión.");
      }

      const fondoFiltro = fondoId?.trim() || undefined;
      if (fondoFiltro) {
        if (!puede(actor, "fondo:ver", fondoFiltro)) {
          throw new ErrorPermisoDocumento(
            "No tienes permiso para ver los documentos de este fondo.",
          );
        }
        const docs = await repositorio.listarPorFondos([fondoFiltro]);
        return docs.map(mapearDocumentoPublico);
      }

      if (!puede(actor, "fondo:ver")) {
        throw new ErrorPermisoDocumento("No tienes permiso para ver los documentos.");
      }

      const permitidos = obtenerFondosBackofficePermitidos(actor);
      const docs = await repositorio.listarPorFondos(permitidos);
      return docs.map(mapearDocumentoPublico);
    },

    async listarDocumentosInversionista(
      usuario: UsuarioAcceso | null | undefined,
    ): Promise<ResultadoListaInversionistaDTO> {
      const actor = exigirUsuario(usuario);
      if (!puede(actor, "portal:inversionista")) {
        throw new ErrorPermisoDocumento(
          "No tienes permiso para acceder a los documentos del inversionista.",
        );
      }

      const fondosSuscritosIds = await repositorio.obtenerFondosSuscritosIds(actor.id);
      if (fondosSuscritosIds.length === 0) {
        return { fondos: [], documentos: [] };
      }

      const [fondos, docs] = await Promise.all([
        repositorio.listarFondos(fondosSuscritosIds),
        repositorio.listarActualesVisibles(fondosSuscritosIds),
      ]);

      return {
        fondos,
        documentos: docs.map(mapearDocumentoPublico),
      };
    },

    async listarRegistrosAuditoria(
      usuario: UsuarioAcceso | null | undefined,
      filtros: FiltrosAuditoria = {},
    ): Promise<ResultadoAuditoriaDTO> {
      const actor = exigirUsuario(usuario);
      if (!puede(actor, "auditoria:ver")) {
        throw new ErrorPermisoDocumento(
          "Solo administración puede consultar el registro de auditoría.",
        );
      }

      const desde = parsearFechaFiltro(filtros.desde, false);
      const hasta = parsearFechaFiltro(filtros.hasta, true);
      if (desde && hasta && desde.getTime() > hasta.getTime()) {
        throw new ErrorValidacionDocumento(
          "La fecha inicial no puede ser posterior a la fecha final.",
        );
      }

      const limitBruto = filtros.limit ?? 100;
      const limit = Number.isFinite(limitBruto)
        ? Math.min(500, Math.max(1, Math.trunc(limitBruto)))
        : 100;

      const normalizados: FiltrosAuditoriaNormalizados = {
        actor: filtros.actor?.trim() || undefined,
        action: filtros.action?.trim() || undefined,
        entityType: filtros.entityType?.trim() || undefined,
        desde,
        hasta,
        limit,
      };

      return repositorio.listarAuditoria(normalizados);
    },
  };
}

export type ServicioDocumentos = ReturnType<typeof crearServicioDocumentos>;
