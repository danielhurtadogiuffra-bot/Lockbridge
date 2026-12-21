-- CreateEnum
CREATE TYPE "EstadoCierreMensual" AS ENUM ('BORRADOR', 'APROBADO', 'AJUSTE');

-- CreateTable
CREATE TABLE "cierres_mensuales" (
    "id" TEXT NOT NULL,
    "fondo_id" TEXT NOT NULL,
    "mes" TEXT NOT NULL,
    "moneda" "Moneda" NOT NULL,
    "patrimonio_neto" DECIMAL(18,2) NOT NULL,
    "numero_cuotas" DECIMAL(18,8) NOT NULL,
    "valor_cuota" DECIMAL(18,8) NOT NULL,
    "estado" "EstadoCierreMensual" NOT NULL DEFAULT 'BORRADOR',
    "version" INTEGER NOT NULL DEFAULT 1,
    "cierre_origen_id" TEXT,
    "motivo_ajuste" TEXT,
    "observaciones" TEXT,
    "creado_por_id" TEXT NOT NULL,
    "creado_por_correo" TEXT,
    "aprobado_por_id" TEXT,
    "aprobado_por_correo" TEXT,
    "aprobado_en" TIMESTAMP(3),
    "one_sheet_reporte_id" TEXT,
    "one_sheet_generado_en" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cierres_mensuales_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "flujos_mensuales" (
    "id" TEXT NOT NULL,
    "fondo_id" TEXT NOT NULL,
    "mes" TEXT NOT NULL,
    "moneda" "Moneda" NOT NULL,
    "flujo_proyectado" DECIMAL(18,2) NOT NULL,
    "flujo_real" DECIMAL(18,2) NOT NULL,
    "comentario" TEXT,
    "actualizado_por_id" TEXT NOT NULL,
    "actualizado_por_correo" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "flujos_mensuales_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "cierres_mensuales_fondo_id_mes_idx" ON "cierres_mensuales"("fondo_id", "mes");

-- CreateIndex
CREATE INDEX "cierres_mensuales_fondo_id_estado_idx" ON "cierres_mensuales"("fondo_id", "estado");

-- CreateIndex
CREATE INDEX "cierres_mensuales_cierre_origen_id_idx" ON "cierres_mensuales"("cierre_origen_id");

-- CreateIndex
CREATE UNIQUE INDEX "cierres_mensuales_fondo_id_mes_version_key" ON "cierres_mensuales"("fondo_id", "mes", "version");

-- CreateIndex
CREATE INDEX "flujos_mensuales_fondo_id_mes_idx" ON "flujos_mensuales"("fondo_id", "mes");

-- CreateIndex
CREATE UNIQUE INDEX "flujos_mensuales_fondo_id_mes_key" ON "flujos_mensuales"("fondo_id", "mes");

-- AddForeignKey
ALTER TABLE "cierres_mensuales" ADD CONSTRAINT "cierres_mensuales_fondo_id_fkey" FOREIGN KEY ("fondo_id") REFERENCES "fondos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cierres_mensuales" ADD CONSTRAINT "cierres_mensuales_cierre_origen_id_fkey" FOREIGN KEY ("cierre_origen_id") REFERENCES "cierres_mensuales"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "flujos_mensuales" ADD CONSTRAINT "flujos_mensuales_fondo_id_fkey" FOREIGN KEY ("fondo_id") REFERENCES "fondos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
