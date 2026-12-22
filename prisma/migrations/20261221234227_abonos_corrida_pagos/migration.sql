-- CreateEnum
CREATE TYPE "TipoCuentaBancaria" AS ENUM ('CORRIENTE', 'AHORROS', 'CCI');

-- CreateEnum
CREATE TYPE "EstadoCorridaPagos" AS ENUM ('POR_APROBAR', 'ENVIADO_BANCO', 'PAGADA_PARCIAL', 'PAGADA', 'ANULADA');

-- CreateEnum
CREATE TYPE "EstadoItemCorrida" AS ENUM ('PENDIENTE', 'ENVIADO_BANCO', 'PAGADO', 'MANUAL');

-- AlterTable
ALTER TABLE "participes" ADD COLUMN     "banco_abono" TEXT,
ADD COLUMN     "moneda_cuenta_abono" "Moneda",
ADD COLUMN     "numero_cuenta_abono" TEXT,
ADD COLUMN     "tipo_cuenta_abono" "TipoCuentaBancaria";

-- CreateTable
CREATE TABLE "corridas_pagos" (
    "id" TEXT NOT NULL,
    "fondo_id" TEXT NOT NULL,
    "fecha_pago" TIMESTAMP(3) NOT NULL,
    "concepto" TEXT NOT NULL,
    "moneda" "Moneda" NOT NULL,
    "tasa_retencion_ir" DECIMAL(5,2) NOT NULL,
    "estado" "EstadoCorridaPagos" NOT NULL DEFAULT 'POR_APROBAR',
    "total_bruto" DECIMAL(18,2) NOT NULL,
    "total_retencion_ir" DECIMAL(18,2) NOT NULL,
    "total_neto" DECIMAL(18,2) NOT NULL,
    "cantidad_items" INTEGER NOT NULL,
    "cantidad_banco" INTEGER NOT NULL DEFAULT 0,
    "cantidad_manuales" INTEGER NOT NULL DEFAULT 0,
    "banco_formato" TEXT NOT NULL DEFAULT 'INTERBANK_CSV',
    "preparado_por_id" TEXT NOT NULL,
    "preparado_por_correo" TEXT NOT NULL,
    "aprobado_por_id" TEXT,
    "aprobado_por_correo" TEXT,
    "aprobado_en" TIMESTAMP(3),
    "archivo_clave" TEXT,
    "archivo_nombre" TEXT,
    "archivo_mime_type" TEXT,
    "archivo_hash_sha256" TEXT,
    "archivo_tamano_bytes" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "corridas_pagos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "items_corrida_pagos" (
    "id" TEXT NOT NULL,
    "corrida_id" TEXT NOT NULL,
    "abono_id" TEXT NOT NULL,
    "participe_id" TEXT NOT NULL,
    "moneda" "Moneda" NOT NULL,
    "aporte" DECIMAL(18,2) NOT NULL,
    "rendimiento_bruto" DECIMAL(18,2) NOT NULL,
    "retencion_ir" DECIMAL(18,2) NOT NULL,
    "neto_a_pagar" DECIMAL(18,2) NOT NULL,
    "banco_destino" TEXT,
    "tipo_cuenta_destino" "TipoCuentaBancaria",
    "moneda_cuenta_destino" "Moneda",
    "cuenta_destino_numero" TEXT,
    "cuenta_destino_enmascarada" TEXT,
    "estado" "EstadoItemCorrida" NOT NULL DEFAULT 'PENDIENTE',
    "motivo_manual" TEXT,
    "marcado_manual_por_id" TEXT,
    "marcado_manual_en" TIMESTAMP(3),
    "fecha_pagada" TIMESTAMP(3),
    "pagado_por_id" TEXT,
    "pagado_en" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "items_corrida_pagos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "corridas_pagos_fondo_id_fecha_pago_idx" ON "corridas_pagos"("fondo_id", "fecha_pago");

-- CreateIndex
CREATE INDEX "corridas_pagos_estado_idx" ON "corridas_pagos"("estado");

-- CreateIndex
CREATE INDEX "items_corrida_pagos_abono_id_idx" ON "items_corrida_pagos"("abono_id");

-- CreateIndex
CREATE INDEX "items_corrida_pagos_participe_id_idx" ON "items_corrida_pagos"("participe_id");

-- CreateIndex
CREATE INDEX "items_corrida_pagos_corrida_id_estado_idx" ON "items_corrida_pagos"("corrida_id", "estado");

-- CreateIndex
CREATE UNIQUE INDEX "items_corrida_pagos_corrida_id_abono_id_key" ON "items_corrida_pagos"("corrida_id", "abono_id");

-- AddForeignKey
ALTER TABLE "corridas_pagos" ADD CONSTRAINT "corridas_pagos_fondo_id_fkey" FOREIGN KEY ("fondo_id") REFERENCES "fondos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "corridas_pagos" ADD CONSTRAINT "corridas_pagos_preparado_por_id_fkey" FOREIGN KEY ("preparado_por_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "corridas_pagos" ADD CONSTRAINT "corridas_pagos_aprobado_por_id_fkey" FOREIGN KEY ("aprobado_por_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "items_corrida_pagos" ADD CONSTRAINT "items_corrida_pagos_corrida_id_fkey" FOREIGN KEY ("corrida_id") REFERENCES "corridas_pagos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "items_corrida_pagos" ADD CONSTRAINT "items_corrida_pagos_abono_id_fkey" FOREIGN KEY ("abono_id") REFERENCES "abonos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "items_corrida_pagos" ADD CONSTRAINT "items_corrida_pagos_participe_id_fkey" FOREIGN KEY ("participe_id") REFERENCES "participes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
