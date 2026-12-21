-- CreateEnum
CREATE TYPE "EtapaOperacion" AS ENUM ('PROSPECTO', 'INFORMACION', 'EVALUACION', 'COMITE', 'FORMALIZACION', 'DESEMBOLSADO');

-- CreateEnum
CREATE TYPE "BloqueSolicitud" AS ENUM ('EMPRESA', 'PLAFT', 'PROYECTO');

-- CreateEnum
CREATE TYPE "EstadoItemSolicitud" AS ENUM ('PENDIENTE', 'ENTREGADO', 'OBSERVADO', 'APROBADO');

-- AlterTable
ALTER TABLE "operaciones" ADD COLUMN     "cobertura_deuda" DECIMAL(6,2),
ADD COLUMN     "etapa" "EtapaOperacion" NOT NULL DEFAULT 'PROSPECTO',
ADD COLUMN     "etapa_desde" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "garantia_resumen" TEXT,
ADD COLUMN     "ltv" DECIMAL(6,2),
ADD COLUMN     "originador_id" TEXT,
ADD COLUMN     "plazo_meses" INTEGER,
ADD COLUMN     "preventa_minima" DECIMAL(6,2),
ADD COLUMN     "proxima_accion" TEXT,
ADD COLUMN     "rating_interno" TEXT,
ADD COLUMN     "responsable_id" TEXT,
ADD COLUMN     "tasa_anual" DECIMAL(5,2),
ADD COLUMN     "tir_proyecto" DECIMAL(6,2),
ADD COLUMN     "van_proyecto" DECIMAL(18,2),
ALTER COLUMN "fondo_id" DROP NOT NULL;

-- CreateTable
CREATE TABLE "originadores" (
    "id" TEXT NOT NULL,
    "razon_social" TEXT NOT NULL,
    "ruc" TEXT NOT NULL,
    "contacto_nombre" TEXT NOT NULL,
    "contacto_correo" TEXT NOT NULL,
    "contacto_telefono" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "originadores_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "items_solicitud" (
    "id" TEXT NOT NULL,
    "operacion_id" TEXT NOT NULL,
    "orden" INTEGER NOT NULL DEFAULT 0,
    "bloque" "BloqueSolicitud" NOT NULL,
    "item" TEXT NOT NULL,
    "solicitado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "entregado_en" TIMESTAMP(3),
    "revisor" TEXT NOT NULL,
    "estado" "EstadoItemSolicitud" NOT NULL DEFAULT 'PENDIENTE',
    "observacion" TEXT,
    "documento_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "items_solicitud_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "archivos_evaluacion" (
    "id" TEXT NOT NULL,
    "operacion_id" TEXT NOT NULL,
    "categoria" TEXT NOT NULL,
    "documento_id" TEXT NOT NULL,
    "subido_por" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "archivos_evaluacion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "originadores_ruc_key" ON "originadores"("ruc");

-- CreateIndex
CREATE INDEX "items_solicitud_operacion_id_orden_idx" ON "items_solicitud"("operacion_id", "orden");

-- CreateIndex
CREATE INDEX "items_solicitud_estado_entregado_en_idx" ON "items_solicitud"("estado", "entregado_en");

-- CreateIndex
CREATE INDEX "archivos_evaluacion_operacion_id_idx" ON "archivos_evaluacion"("operacion_id");

-- CreateIndex
CREATE INDEX "operaciones_originador_id_idx" ON "operaciones"("originador_id");

-- CreateIndex
CREATE INDEX "operaciones_responsable_id_idx" ON "operaciones"("responsable_id");

-- CreateIndex
CREATE INDEX "operaciones_etapa_idx" ON "operaciones"("etapa");

-- AddForeignKey
ALTER TABLE "operaciones" ADD CONSTRAINT "operaciones_originador_id_fkey" FOREIGN KEY ("originador_id") REFERENCES "originadores"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "operaciones" ADD CONSTRAINT "operaciones_responsable_id_fkey" FOREIGN KEY ("responsable_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "items_solicitud" ADD CONSTRAINT "items_solicitud_operacion_id_fkey" FOREIGN KEY ("operacion_id") REFERENCES "operaciones"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "items_solicitud" ADD CONSTRAINT "items_solicitud_documento_id_fkey" FOREIGN KEY ("documento_id") REFERENCES "documentos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "archivos_evaluacion" ADD CONSTRAINT "archivos_evaluacion_operacion_id_fkey" FOREIGN KEY ("operacion_id") REFERENCES "operaciones"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "archivos_evaluacion" ADD CONSTRAINT "archivos_evaluacion_documento_id_fkey" FOREIGN KEY ("documento_id") REFERENCES "documentos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
