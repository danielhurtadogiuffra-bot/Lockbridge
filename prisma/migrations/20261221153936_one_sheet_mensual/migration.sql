-- CreateEnum
CREATE TYPE "EstadoReporteMensual" AS ENUM ('BORRADOR', 'PUBLICADO');

-- CreateTable
CREATE TABLE "reportes_mensuales" (
    "id" TEXT NOT NULL,
    "fondo_id" TEXT NOT NULL,
    "mes" TEXT NOT NULL,
    "resumen_ejecutivo" TEXT NOT NULL,
    "indicadores_json" JSONB NOT NULL,
    "estado" "EstadoReporteMensual" NOT NULL DEFAULT 'BORRADOR',
    "publicado_por_id" TEXT,
    "publicado_por_correo" TEXT,
    "publicado_en" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "reportes_mensuales_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "reportes_mensuales_fondo_id_estado_idx" ON "reportes_mensuales"("fondo_id", "estado");

-- CreateIndex
CREATE UNIQUE INDEX "reportes_mensuales_fondo_id_mes_key" ON "reportes_mensuales"("fondo_id", "mes");

-- AddForeignKey
ALTER TABLE "reportes_mensuales" ADD CONSTRAINT "reportes_mensuales_fondo_id_fkey" FOREIGN KEY ("fondo_id") REFERENCES "fondos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
