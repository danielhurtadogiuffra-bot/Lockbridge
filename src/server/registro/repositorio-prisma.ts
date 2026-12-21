import type { Prisma, PrismaClient } from "@prisma/client";
import { PREFIJO_VERIFICACION_CORREO } from "./tokens";
import type {
  FichaClienteDb,
  PerfilInversionistaDb,
  RepositorioRegistro,
  RepositorioRegistroTx,
  UsuarioRegistroDb,
} from "./types";

function mapearUsuario(row: {
  id: string;
  email: string;
  name: string;
  rol: string;
  emailVerified: boolean;
}): UsuarioRegistroDb {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    rol: row.rol,
    emailVerified: row.emailVerified,
  };
}

function mapearFicha(row: {
  id: string;
  usuarioId: string;
  estadoAlta: FichaClienteDb["estadoAlta"];
  tipoDocumento: FichaClienteDb["tipoDocumento"];
  numeroDocumento: string | null;
  nombres: string | null;
  apellidos: string | null;
  razonSocial: string | null;
  telefono: string | null;
  direccionCompleta: string | null;
  distrito: string | null;
  ciudad: string | null;
  ocupacion: string | null;
  origenFondos: FichaClienteDb["origenFondos"];
  origenFondosDetalle: string | null;
  esPep: boolean;
  pepDetalle: string | null;
  aceptaPrivacidad: boolean;
  aceptaPrivacidadEn: Date | null;
  vigenteHasta: Date | null;
  completadaEn: Date | null;
  bancoPago: string | null;
  tipoCuentaPago: FichaClienteDb["tipoCuentaPago"];
  monedaCuentaPago: FichaClienteDb["monedaCuentaPago"];
  numeroCuentaPago: string | null;
  cciPago: string | null;
  titularCuentaPago: string | null;
  titularidadConfirmada: boolean;
  cuentaActualizadaEn: Date | null;
  enviadoRevisionEn: Date | null;
  observacionCumplimiento: string | null;
}): FichaClienteDb {
  return {
    id: row.id,
    usuarioId: row.usuarioId,
    estadoAlta: row.estadoAlta,
    tipoDocumento: row.tipoDocumento,
    numeroDocumento: row.numeroDocumento,
    nombres: row.nombres,
    apellidos: row.apellidos,
    razonSocial: row.razonSocial,
    telefono: row.telefono,
    direccionCompleta: row.direccionCompleta,
    distrito: row.distrito,
    ciudad: row.ciudad,
    ocupacion: row.ocupacion,
    origenFondos: row.origenFondos,
    origenFondosDetalle: row.origenFondosDetalle,
    esPep: row.esPep,
    pepDetalle: row.pepDetalle,
    aceptaPrivacidad: row.aceptaPrivacidad,
    aceptaPrivacidadEn: row.aceptaPrivacidadEn,
    vigenteHasta: row.vigenteHasta,
    completadaEn: row.completadaEn,
    bancoPago: row.bancoPago,
    tipoCuentaPago: row.tipoCuentaPago,
    monedaCuentaPago: row.monedaCuentaPago,
    numeroCuentaPago: row.numeroCuentaPago,
    cciPago: row.cciPago,
    titularCuentaPago: row.titularCuentaPago,
    titularidadConfirmada: row.titularidadConfirmada,
    cuentaActualizadaEn: row.cuentaActualizadaEn,
    enviadoRevisionEn: row.enviadoRevisionEn,
    observacionCumplimiento: row.observacionCumplimiento,
  };
}

function mapearPerfil(row: {
  id: string;
  usuarioId: string;
  respuestasJson: unknown;
  puntaje: number;
  resultado: PerfilInversionistaDb["resultado"];
  explicacion: string;
  esCalificadoDeclarado: boolean;
  completadoEn: Date;
}): PerfilInversionistaDb {
  return {
    id: row.id,
    usuarioId: row.usuarioId,
    respuestasJson: row.respuestasJson,
    puntaje: row.puntaje,
    resultado: row.resultado,
    explicacion: row.explicacion,
    esCalificadoDeclarado: row.esCalificadoDeclarado,
    completadoEn: row.completadoEn,
  };
}

function crearTxAdapter(tx: Prisma.TransactionClient): RepositorioRegistroTx {
  return {
    async buscarUsuarioPorEmail(email) {
      const row = await tx.user.findUnique({
        where: { email },
        select: { id: true, email: true, name: true, rol: true, emailVerified: true },
      });
      return row ? mapearUsuario(row) : null;
    },

    async buscarUsuarioPorId(id) {
      const row = await tx.user.findUnique({
        where: { id },
        select: { id: true, email: true, name: true, rol: true, emailVerified: true },
      });
      return row ? mapearUsuario(row) : null;
    },

    async crearUsuarioInversionista(input) {
      const usuario = await tx.user.create({
        data: {
          id: input.id,
          email: input.email,
          name: input.nombre,
          rol: "INVERSIONISTA",
          emailVerified: false,
          twoFactorEnabled: false,
          requiereCambioClave: false,
        },
        select: { id: true, email: true, name: true, rol: true, emailVerified: true },
      });

      await tx.account.create({
        data: {
          id: `${usuario.id}-credential`,
          accountId: usuario.id,
          providerId: "credential",
          userId: usuario.id,
          password: input.passwordHash,
        },
      });

      return mapearUsuario(usuario);
    },

    async actualizarNombreUsuario(usuarioId, nombre) {
      await tx.user.update({
        where: { id: usuarioId },
        data: { name: nombre },
      });
    },

    async marcarCorreoVerificado(usuarioId) {
      const row = await tx.user.update({
        where: { id: usuarioId },
        data: { emailVerified: true },
        select: { id: true, email: true, name: true, rol: true, emailVerified: true },
      });
      return mapearUsuario(row);
    },

    async reemplazarTokenVerificacion(input) {
      await tx.verification.deleteMany({
        where: { identifier: input.identifier },
      });
      await tx.verification.create({
        data: {
          id: input.id,
          identifier: input.identifier,
          value: input.tokenHash,
          expiresAt: input.expiraEn,
        },
      });
    },

    async buscarTokenVerificacionPorHash(tokenHash) {
      const row = await tx.verification.findFirst({
        where: {
          value: tokenHash,
          identifier: { startsWith: PREFIJO_VERIFICACION_CORREO },
        },
        select: {
          id: true,
          identifier: true,
          value: true,
          expiresAt: true,
        },
      });
      return row ?? null;
    },

    async consumirTokenVerificacion(id, tokenHash) {
      const res = await tx.verification.deleteMany({
        where: { id, value: tokenHash },
      });
      return res.count === 1;
    },

    async buscarFichaPorUsuarioId(usuarioId) {
      const row = await tx.fichaCliente.findUnique({ where: { usuarioId } });
      return row ? mapearFicha(row) : null;
    },

    async buscarPerfilPorUsuarioId(usuarioId) {
      const row = await tx.perfilInversionista.findUnique({ where: { usuarioId } });
      return row ? mapearPerfil(row) : null;
    },

    async crearFichaInicial(input) {
      const row = await tx.fichaCliente.create({
        data: {
          usuarioId: input.usuarioId,
          estadoAlta: "CORREO_PENDIENTE",
          nombres: input.nombres,
          apellidos: input.apellidos,
          telefono: input.telefono,
          aceptaPrivacidad: true,
          aceptaPrivacidadEn: input.aceptaPrivacidadEn,
        },
      });
      return mapearFicha(row);
    },

    async guardarFichaDatos(input) {
      const row = await tx.fichaCliente.upsert({
        where: { usuarioId: input.usuarioId },
        create: {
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
          completadaEn: input.completadaEn,
          vigenteHasta: input.vigenteHasta,
        },
        update: {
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
          completadaEn: input.completadaEn,
          vigenteHasta: input.vigenteHasta,
          ...(input.invalidarTitularidadCuenta ? { titularidadConfirmada: false } : {}),
        },
      });
      return mapearFicha(row);
    },

    async actualizarEstadoAltaFicha(input) {
      const row = await tx.fichaCliente.upsert({
        where: { usuarioId: input.usuarioId },
        create: {
          usuarioId: input.usuarioId,
          estadoAlta: input.estadoAlta,
          enviadoRevisionEn: input.enviadoRevisionEn ?? null,
        },
        update: {
          estadoAlta: input.estadoAlta,
          ...(input.enviadoRevisionEn !== undefined
            ? { enviadoRevisionEn: input.enviadoRevisionEn }
            : {}),
          ...(input.limpiarObservacion ? { observacionCumplimiento: null } : {}),
        },
      });
      return mapearFicha(row);
    },

    async guardarCuentaPagosFicha(input) {
      const row = await tx.fichaCliente.update({
        where: { usuarioId: input.usuarioId },
        data: {
          bancoPago: input.bancoPago,
          tipoCuentaPago: input.tipoCuentaPago,
          monedaCuentaPago: input.monedaCuentaPago,
          numeroCuentaPago: input.numeroCuentaPago,
          cciPago: input.cciPago,
          titularCuentaPago: input.titularCuentaPago,
          titularidadConfirmada: input.titularidadConfirmada,
          cuentaActualizadaEn: input.cuentaActualizadaEn,
        },
      });
      return mapearFicha(row);
    },

    async upsertPerfilInversionista(input) {
      const row = await tx.perfilInversionista.upsert({
        where: { usuarioId: input.usuarioId },
        create: {
          usuarioId: input.usuarioId,
          respuestasJson: input.respuestasJson as Prisma.InputJsonValue,
          puntaje: input.puntaje,
          resultado: input.resultado,
          explicacion: input.explicacion,
          esCalificadoDeclarado: input.esCalificadoDeclarado,
          completadoEn: input.completadoEn,
        },
        update: {
          respuestasJson: input.respuestasJson as Prisma.InputJsonValue,
          puntaje: input.puntaje,
          resultado: input.resultado,
          explicacion: input.explicacion,
          esCalificadoDeclarado: input.esCalificadoDeclarado,
          completadoEn: input.completadoEn,
        },
      });
      return mapearPerfil(row);
    },

    async registrarAuditoria(input) {
      await tx.auditLog.create({
        data: {
          actorId: input.actorId,
          actorEmail: input.actorEmail,
          action: input.action,
          entityType: input.entityType,
          entityId: input.entityId,
          metadata: input.metadata as Prisma.InputJsonValue | undefined,
          ipAddress: input.ipAddress ?? null,
        },
      });
    },
  };
}

export function crearRepositorioRegistroPrisma(prisma: PrismaClient): RepositorioRegistro {
  return {
    async enTransaccion<T>(fn: (tx: RepositorioRegistroTx) => Promise<T>): Promise<T> {
      return prisma.$transaction((tx) => fn(crearTxAdapter(tx)));
    },

    async buscarUsuarioPorId(id) {
      const row = await prisma.user.findUnique({
        where: { id },
        select: { id: true, email: true, name: true, rol: true, emailVerified: true },
      });
      return row ? mapearUsuario(row) : null;
    },

    async buscarFichaPorUsuarioId(usuarioId) {
      const row = await prisma.fichaCliente.findUnique({ where: { usuarioId } });
      return row ? mapearFicha(row) : null;
    },

    async buscarPerfilPorUsuarioId(usuarioId) {
      const row = await prisma.perfilInversionista.findUnique({ where: { usuarioId } });
      return row ? mapearPerfil(row) : null;
    },

    async existeParticipeVinculadoPorUsuarioId(usuarioId) {
      const row = await prisma.participe.findUnique({
        where: { usuarioId },
        select: { id: true },
      });
      return Boolean(row);
    },

    async registrarAuditoria(input) {
      await prisma.auditLog.create({
        data: {
          actorId: input.actorId,
          actorEmail: input.actorEmail,
          action: input.action,
          entityType: input.entityType,
          entityId: input.entityId,
          metadata: input.metadata as Prisma.InputJsonValue | undefined,
          ipAddress: input.ipAddress ?? null,
        },
      });
    },
  };
}
