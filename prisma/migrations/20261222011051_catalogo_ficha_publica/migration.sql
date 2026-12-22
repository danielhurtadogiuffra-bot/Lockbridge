-- CreateTable
CREATE TABLE "fichas_publicas_fondo" (
    "id" TEXT NOT NULL,
    "fondo_id" TEXT NOT NULL,
    "publicado" BOOLEAN NOT NULL DEFAULT false,
    "resumen_corto" TEXT,
    "tesis" TEXT NOT NULL,
    "estructura" TEXT NOT NULL,
    "preguntas_frecuentes_json" JSONB NOT NULL DEFAULT '[]',
    "monto_minimo" DECIMAL(18,2) NOT NULL,
    "moneda" "Moneda" NOT NULL,
    "rentabilidad_objetivo_pct" DECIMAL(5,2) NOT NULL,
    "plazo_meses" INTEGER NOT NULL,
    "track_record_resumen" TEXT,
    "frecuencia_pagos" TEXT,
    "publicado_en" TIMESTAMP(3),
    "actualizado_por_id" TEXT,
    "actualizado_por_correo" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fichas_publicas_fondo_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "fichas_publicas_fondo_fondo_id_key" ON "fichas_publicas_fondo"("fondo_id");

-- CreateIndex
CREATE INDEX "fichas_publicas_fondo_publicado_idx" ON "fichas_publicas_fondo"("publicado");

-- AddForeignKey
ALTER TABLE "fichas_publicas_fondo" ADD CONSTRAINT "fichas_publicas_fondo_fondo_id_fkey" FOREIGN KEY ("fondo_id") REFERENCES "fondos"("id") ON DELETE CASCADE ON UPDATE CASCADE;
