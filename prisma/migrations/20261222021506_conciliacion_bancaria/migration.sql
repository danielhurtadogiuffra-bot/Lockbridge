-- CreateEnum
CREATE TYPE "EstadoConciliacionMovimiento" AS ENUM ('PENDIENTE', 'CONCILIADO', 'GASTO_BANCARIO');

-- CreateEnum
CREATE TYPE "NivelConfianzaConciliacion" AS ENUM ('ALTA', 'MEDIA', 'BAJA');

-- CreateEnum
CREATE TYPE "TipoVinculoConciliacion" AS ENUM ('APORTE', 'SOLICITUD_SUSCRIPCION', 'ABONO', 'CUOTA_PROYECTO', 'GASTO_BANCARIO');

-- AlterTable
ALTER TABLE "movimientos_bancarios" ADD COLUMN     "categoria_gasto" TEXT,
ADD COLUMN     "clave_deduplicacion" TEXT,
ADD COLUMN     "conciliado_en" TIMESTAMP(3),
ADD COLUMN     "conciliado_por_correo" TEXT,
ADD COLUMN     "conciliado_por_id" TEXT,
ADD COLUMN     "cuota_proyecto_id" TEXT,
ADD COLUMN     "estado_conciliacion" "EstadoConciliacionMovimiento" NOT NULL DEFAULT 'PENDIENTE',
ADD COLUMN     "nota_conciliacion" TEXT,
ADD COLUMN     "referencia_banco" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "movimientos_bancarios_clave_deduplicacion_key" ON "movimientos_bancarios"("clave_deduplicacion");

-- CreateIndex
CREATE UNIQUE INDEX "movimientos_bancarios_cuota_proyecto_id_key" ON "movimientos_bancarios"("cuota_proyecto_id");

-- CreateIndex
CREATE INDEX "movimientos_bancarios_cuenta_id_estado_conciliacion_idx" ON "movimientos_bancarios"("cuenta_id", "estado_conciliacion");

-- AddForeignKey
ALTER TABLE "movimientos_bancarios" ADD CONSTRAINT "movimientos_bancarios_cuota_proyecto_id_fkey" FOREIGN KEY ("cuota_proyecto_id") REFERENCES "cuotas_proyecto"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Marcar como conciliados los movimientos semilla que ya tienen aporte o abono vinculado
UPDATE "movimientos_bancarios"
SET "estado_conciliacion" = 'CONCILIADO'
WHERE "aporte_id" IS NOT NULL OR "abono_id" IS NOT NULL;
