-- CreateEnum
CREATE TYPE "Moneda" AS ENUM ('PEN', 'USD');

-- CreateEnum
CREATE TYPE "TipoRenta" AS ENUM ('FIJA', 'VARIABLE');

-- CreateEnum
CREATE TYPE "EstadoFondo" AS ENUM ('EN_CAPTACION', 'ACTIVO', 'EN_LIQUIDACION', 'LIQUIDADO');

-- CreateEnum
CREATE TYPE "TipoOperacion" AS ENUM ('PRESTAMO', 'TITULIZACION_VARIABLE_CASCADA', 'TITULIZACION_VARIABLE_PURA', 'TITULIZACION_FIJA');

-- CreateEnum
CREATE TYPE "EstadoOperacion" AS ENUM ('EN_EVALUACION', 'EN_COMITE', 'VIGENTE', 'EN_VIGILANCIA', 'PAGADA');

-- CreateEnum
CREATE TYPE "TipoPersona" AS ENUM ('NATURAL', 'JURIDICA');

-- CreateEnum
CREATE TYPE "TipoAbono" AS ENUM ('INTERES', 'CAPITAL', 'DIVIDENDO');

-- CreateEnum
CREATE TYPE "EstadoAbono" AS ENUM ('PROGRAMADO', 'PAGADO', 'ANULADO');

-- CreateTable
CREATE TABLE "fondos" (
    "id" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "moneda" "Moneda" NOT NULL,
    "tipo_renta" "TipoRenta" NOT NULL,
    "estado" "EstadoFondo" NOT NULL,
    "fecha_inicio" TIMESTAMP(3) NOT NULL,
    "plazo_meses" INTEGER NOT NULL,
    "tasa_objetivo" DECIMAL(5,2) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fondos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cuentas_bancarias_fondo" (
    "id" TEXT NOT NULL,
    "fondo_id" TEXT NOT NULL,
    "banco" TEXT NOT NULL,
    "moneda" "Moneda" NOT NULL,
    "numero_enmascarado" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cuentas_bancarias_fondo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "operaciones" (
    "id" TEXT NOT NULL,
    "fondo_id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "tipo" "TipoOperacion" NOT NULL,
    "monto" DECIMAL(18,2) NOT NULL,
    "moneda" "Moneda" NOT NULL,
    "estado" "EstadoOperacion" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "operaciones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "participes" (
    "id" TEXT NOT NULL,
    "tipo_persona" "TipoPersona" NOT NULL,
    "nombre" TEXT NOT NULL,
    "documento_enmascarado" TEXT NOT NULL,
    "correo" TEXT NOT NULL,
    "usuario_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "participes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "suscripciones" (
    "id" TEXT NOT NULL,
    "participe_id" TEXT NOT NULL,
    "fondo_id" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL,
    "moneda" "Moneda" NOT NULL,
    "monto_comprometido" DECIMAL(18,2) NOT NULL,
    "cuotas" DECIMAL(18,8) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "suscripciones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "aportes" (
    "id" TEXT NOT NULL,
    "suscripcion_id" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL,
    "moneda" "Moneda" NOT NULL,
    "monto" DECIMAL(18,2) NOT NULL,
    "cuotas_emitidas" DECIMAL(18,8) NOT NULL,
    "valor_cuota_usado" DECIMAL(18,8) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "aportes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "valores_cuota" (
    "id" TEXT NOT NULL,
    "fondo_id" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL,
    "moneda" "Moneda" NOT NULL,
    "valor" DECIMAL(18,8) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "valores_cuota_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "abonos" (
    "id" TEXT NOT NULL,
    "suscripcion_id" TEXT NOT NULL,
    "fecha_programada" TIMESTAMP(3) NOT NULL,
    "fecha_pagada" TIMESTAMP(3),
    "tipo" "TipoAbono" NOT NULL,
    "moneda" "Moneda" NOT NULL,
    "monto" DECIMAL(18,2) NOT NULL,
    "estado" "EstadoAbono" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "abonos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "movimientos_bancarios" (
    "id" TEXT NOT NULL,
    "cuenta_id" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL,
    "descripcion" TEXT NOT NULL,
    "monto" DECIMAL(18,2) NOT NULL,
    "moneda" "Moneda" NOT NULL,
    "aporte_id" TEXT,
    "abono_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "movimientos_bancarios_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "fondos_codigo_key" ON "fondos"("codigo");

-- CreateIndex
CREATE INDEX "cuentas_bancarias_fondo_fondo_id_idx" ON "cuentas_bancarias_fondo"("fondo_id");

-- CreateIndex
CREATE INDEX "operaciones_fondo_id_idx" ON "operaciones"("fondo_id");

-- CreateIndex
CREATE UNIQUE INDEX "participes_correo_key" ON "participes"("correo");

-- CreateIndex
CREATE UNIQUE INDEX "participes_usuario_id_key" ON "participes"("usuario_id");

-- CreateIndex
CREATE INDEX "suscripciones_participe_id_idx" ON "suscripciones"("participe_id");

-- CreateIndex
CREATE INDEX "suscripciones_fondo_id_idx" ON "suscripciones"("fondo_id");

-- CreateIndex
CREATE INDEX "aportes_suscripcion_id_idx" ON "aportes"("suscripcion_id");

-- CreateIndex
CREATE INDEX "valores_cuota_fondo_id_idx" ON "valores_cuota"("fondo_id");

-- CreateIndex
CREATE UNIQUE INDEX "valores_cuota_fondo_id_fecha_key" ON "valores_cuota"("fondo_id", "fecha");

-- CreateIndex
CREATE INDEX "abonos_suscripcion_id_idx" ON "abonos"("suscripcion_id");

-- CreateIndex
CREATE INDEX "abonos_estado_fecha_programada_idx" ON "abonos"("estado", "fecha_programada");

-- CreateIndex
CREATE UNIQUE INDEX "movimientos_bancarios_aporte_id_key" ON "movimientos_bancarios"("aporte_id");

-- CreateIndex
CREATE UNIQUE INDEX "movimientos_bancarios_abono_id_key" ON "movimientos_bancarios"("abono_id");

-- CreateIndex
CREATE INDEX "movimientos_bancarios_cuenta_id_fecha_idx" ON "movimientos_bancarios"("cuenta_id", "fecha");

-- AddForeignKey
ALTER TABLE "cuentas_bancarias_fondo" ADD CONSTRAINT "cuentas_bancarias_fondo_fondo_id_fkey" FOREIGN KEY ("fondo_id") REFERENCES "fondos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "operaciones" ADD CONSTRAINT "operaciones_fondo_id_fkey" FOREIGN KEY ("fondo_id") REFERENCES "fondos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "suscripciones" ADD CONSTRAINT "suscripciones_participe_id_fkey" FOREIGN KEY ("participe_id") REFERENCES "participes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "suscripciones" ADD CONSTRAINT "suscripciones_fondo_id_fkey" FOREIGN KEY ("fondo_id") REFERENCES "fondos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aportes" ADD CONSTRAINT "aportes_suscripcion_id_fkey" FOREIGN KEY ("suscripcion_id") REFERENCES "suscripciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "valores_cuota" ADD CONSTRAINT "valores_cuota_fondo_id_fkey" FOREIGN KEY ("fondo_id") REFERENCES "fondos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "abonos" ADD CONSTRAINT "abonos_suscripcion_id_fkey" FOREIGN KEY ("suscripcion_id") REFERENCES "suscripciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimientos_bancarios" ADD CONSTRAINT "movimientos_bancarios_cuenta_id_fkey" FOREIGN KEY ("cuenta_id") REFERENCES "cuentas_bancarias_fondo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimientos_bancarios" ADD CONSTRAINT "movimientos_bancarios_aporte_id_fkey" FOREIGN KEY ("aporte_id") REFERENCES "aportes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimientos_bancarios" ADD CONSTRAINT "movimientos_bancarios_abono_id_fkey" FOREIGN KEY ("abono_id") REFERENCES "abonos"("id") ON DELETE SET NULL ON UPDATE CASCADE;
