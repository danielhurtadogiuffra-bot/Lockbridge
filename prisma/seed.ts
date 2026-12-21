import { Prisma, PrismaClient } from "@prisma/client";
import {
  SEED_ABONOS,
  SEED_APORTES,
  SEED_CUENTAS_BANCARIAS,
  SEED_FONDOS,
  SEED_MOVIMIENTOS_BANCARIOS,
  SEED_OPERACIONES,
  SEED_PARTICIPES,
  SEED_SUSCRIPCIONES,
  SEED_VALORES_CUOTA,
} from "./seed-data";

const prisma = new PrismaClient();

async function main(): Promise<void> {
  for (const fondo of SEED_FONDOS) {
    await prisma.fondo.upsert({
      where: { codigo: fondo.codigo },
      update: {
        nombre: fondo.nombre,
        moneda: fondo.moneda,
        tipoRenta: fondo.tipoRenta,
        estado: fondo.estado,
        fechaInicio: fondo.fechaInicio,
        plazoMeses: fondo.plazoMeses,
        tasaObjetivo: new Prisma.Decimal(fondo.tasaObjetivo),
      },
      create: {
        id: fondo.id,
        codigo: fondo.codigo,
        nombre: fondo.nombre,
        moneda: fondo.moneda,
        tipoRenta: fondo.tipoRenta,
        estado: fondo.estado,
        fechaInicio: fondo.fechaInicio,
        plazoMeses: fondo.plazoMeses,
        tasaObjetivo: new Prisma.Decimal(fondo.tasaObjetivo),
      },
    });
  }

  for (const cuenta of SEED_CUENTAS_BANCARIAS) {
    await prisma.cuentaBancariaFondo.upsert({
      where: { id: cuenta.id },
      update: {
        fondoId: cuenta.fondoId,
        banco: cuenta.banco,
        moneda: cuenta.moneda,
        numeroEnmascarado: cuenta.numeroEnmascarado,
      },
      create: {
        id: cuenta.id,
        fondoId: cuenta.fondoId,
        banco: cuenta.banco,
        moneda: cuenta.moneda,
        numeroEnmascarado: cuenta.numeroEnmascarado,
      },
    });
  }

  for (const operacion of SEED_OPERACIONES) {
    await prisma.operacion.upsert({
      where: { id: operacion.id },
      update: {
        fondoId: operacion.fondoId,
        nombre: operacion.nombre,
        tipo: operacion.tipo,
        monto: new Prisma.Decimal(operacion.monto),
        moneda: operacion.moneda,
        estado: operacion.estado,
      },
      create: {
        id: operacion.id,
        fondoId: operacion.fondoId,
        nombre: operacion.nombre,
        tipo: operacion.tipo,
        monto: new Prisma.Decimal(operacion.monto),
        moneda: operacion.moneda,
        estado: operacion.estado,
      },
    });
  }

  for (const participe of SEED_PARTICIPES) {
    await prisma.participe.upsert({
      where: { correo: participe.correo },
      update: {
        tipoPersona: participe.tipoPersona,
        nombre: participe.nombre,
        documentoEnmascarado: participe.documentoEnmascarado,
      },
      create: {
        id: participe.id,
        tipoPersona: participe.tipoPersona,
        nombre: participe.nombre,
        documentoEnmascarado: participe.documentoEnmascarado,
        correo: participe.correo,
      },
    });
  }

  for (const vc of SEED_VALORES_CUOTA) {
    await prisma.valorCuota.upsert({
      where: {
        fondoId_fecha: {
          fondoId: vc.fondoId,
          fecha: vc.fecha,
        },
      },
      update: {
        moneda: vc.moneda,
        valor: new Prisma.Decimal(vc.valor),
      },
      create: {
        id: vc.id,
        fondoId: vc.fondoId,
        fecha: vc.fecha,
        moneda: vc.moneda,
        valor: new Prisma.Decimal(vc.valor),
      },
    });
  }

  for (const suscripcion of SEED_SUSCRIPCIONES) {
    await prisma.suscripcion.upsert({
      where: { id: suscripcion.id },
      update: {
        participeId: suscripcion.participeId,
        fondoId: suscripcion.fondoId,
        fecha: suscripcion.fecha,
        moneda: suscripcion.moneda,
        montoComprometido: new Prisma.Decimal(suscripcion.montoComprometido),
        cuotas: new Prisma.Decimal(suscripcion.cuotas),
      },
      create: {
        id: suscripcion.id,
        participeId: suscripcion.participeId,
        fondoId: suscripcion.fondoId,
        fecha: suscripcion.fecha,
        moneda: suscripcion.moneda,
        montoComprometido: new Prisma.Decimal(suscripcion.montoComprometido),
        cuotas: new Prisma.Decimal(suscripcion.cuotas),
      },
    });
  }

  for (const aporte of SEED_APORTES) {
    await prisma.aporte.upsert({
      where: { id: aporte.id },
      update: {
        suscripcionId: aporte.suscripcionId,
        fecha: aporte.fecha,
        moneda: aporte.moneda,
        monto: new Prisma.Decimal(aporte.monto),
        cuotasEmitidas: new Prisma.Decimal(aporte.cuotasEmitidas),
        valorCuotaUsado: new Prisma.Decimal(aporte.valorCuotaUsado),
      },
      create: {
        id: aporte.id,
        suscripcionId: aporte.suscripcionId,
        fecha: aporte.fecha,
        moneda: aporte.moneda,
        monto: new Prisma.Decimal(aporte.monto),
        cuotasEmitidas: new Prisma.Decimal(aporte.cuotasEmitidas),
        valorCuotaUsado: new Prisma.Decimal(aporte.valorCuotaUsado),
      },
    });
  }

  for (const abono of SEED_ABONOS) {
    await prisma.abono.upsert({
      where: { id: abono.id },
      update: {
        suscripcionId: abono.suscripcionId,
        fechaProgramada: abono.fechaProgramada,
        fechaPagada: abono.fechaPagada,
        tipo: abono.tipo,
        moneda: abono.moneda,
        monto: new Prisma.Decimal(abono.monto),
        estado: abono.estado,
      },
      create: {
        id: abono.id,
        suscripcionId: abono.suscripcionId,
        fechaProgramada: abono.fechaProgramada,
        fechaPagada: abono.fechaPagada,
        tipo: abono.tipo,
        moneda: abono.moneda,
        monto: new Prisma.Decimal(abono.monto),
        estado: abono.estado,
      },
    });
  }

  for (const movimiento of SEED_MOVIMIENTOS_BANCARIOS) {
    await prisma.movimientoBancario.upsert({
      where: { id: movimiento.id },
      update: {
        cuentaId: movimiento.cuentaId,
        fecha: movimiento.fecha,
        descripcion: movimiento.descripcion,
        monto: new Prisma.Decimal(movimiento.monto),
        moneda: movimiento.moneda,
        aporteId: movimiento.aporteId,
        abonoId: movimiento.abonoId,
      },
      create: {
        id: movimiento.id,
        cuentaId: movimiento.cuentaId,
        fecha: movimiento.fecha,
        descripcion: movimiento.descripcion,
        monto: new Prisma.Decimal(movimiento.monto),
        moneda: movimiento.moneda,
        aporteId: movimiento.aporteId,
        abonoId: movimiento.abonoId,
      },
    });
  }

  const [
    fondos,
    cuentas,
    operaciones,
    participes,
    valoresCuota,
    suscripciones,
    aportes,
    abonos,
    movimientos,
  ] = await Promise.all([
    prisma.fondo.count(),
    prisma.cuentaBancariaFondo.count(),
    prisma.operacion.count(),
    prisma.participe.count(),
    prisma.valorCuota.count(),
    prisma.suscripcion.count(),
    prisma.aporte.count(),
    prisma.abono.count(),
    prisma.movimientoBancario.count(),
  ]);

  console.log(
    JSON.stringify(
      {
        fondos,
        cuentasBancarias: cuentas,
        operaciones,
        participes,
        valoresCuota,
        suscripciones,
        aportes,
        abonos,
        movimientosBancarios: movimientos,
      },
      null,
      2,
    ),
  );
}

main()
  .catch((error) => {
    console.error("Error ejecutando prisma/seed.ts:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
