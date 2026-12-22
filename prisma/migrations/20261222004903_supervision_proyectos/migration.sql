-- CreateEnum
CREATE TYPE "EstadoCuotaProyecto" AS ENUM ('PENDIENTE', 'PAGADA', 'ATRASADA');

-- CreateEnum
CREATE TYPE "TipoGarantiaProyecto" AS ENUM ('HIPOTECA', 'GARANTIA_MOBILIARIA', 'FIDEICOMISO_TITULIZACION', 'FIDEICOMISO_FLUJOS', 'PAGARE', 'POLIZA_SEGURO', 'OTRA');

-- CreateEnum
CREATE TYPE "EstadoGarantiaProyecto" AS ENUM ('VIGENTE', 'INSCRITA_SUNARP', 'EN_CUSTODIA', 'POR_VENCER', 'VENCIDA', 'LIBERADA');

-- CreateEnum
CREATE TYPE "EstadoRevisionReporteOriginador" AS ENUM ('FALTANTE', 'POR_REVISAR', 'OBSERVADO', 'APROBADO');

-- CreateEnum
CREATE TYPE "TipoAlertaSupervision" AS ENUM ('CUOTA_ATRASADA', 'LTV_SOBRE_ALERTA', 'LTV_SOBRE_TOPE', 'VENCIMIENTO_30_DIAS', 'REPORTE_FALTANTE');

-- CreateEnum
CREATE TYPE "EstadoAlertaSupervision" AS ENUM ('ACTIVA', 'ATENDIDA');

-- CreateTable
CREATE TABLE "configuracion_supervision_fondo" (
    "id" TEXT NOT NULL,
    "fondo_id" TEXT NOT NULL,
    "ltv_alerta_pct" DECIMAL(5,2) NOT NULL DEFAULT 65.00,
    "ltv_tope_pct" DECIMAL(5,2) NOT NULL DEFAULT 75.00,
    "actualizado_por_id" TEXT,
    "actualizado_por_correo" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "configuracion_supervision_fondo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cuotas_proyecto" (
    "id" TEXT NOT NULL,
    "operacion_id" TEXT NOT NULL,
    "numero" INTEGER NOT NULL,
    "fecha_vencimiento" TIMESTAMP(3) NOT NULL,
    "capital" DECIMAL(18,2) NOT NULL,
    "interes" DECIMAL(18,2) NOT NULL,
    "moneda" "Moneda" NOT NULL,
    "monto_pagado" DECIMAL(18,2),
    "pagado_en" TIMESTAMP(3),
    "referencia_pago" TEXT,
    "estado" "EstadoCuotaProyecto" NOT NULL DEFAULT 'PENDIENTE',
    "registrado_por_id" TEXT,
    "registrado_por_correo" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cuotas_proyecto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "garantias" (
    "id" TEXT NOT NULL,
    "operacion_id" TEXT NOT NULL,
    "tipo" "TipoGarantiaProyecto" NOT NULL,
    "titulo" TEXT NOT NULL,
    "detalle" TEXT NOT NULL,
    "moneda" "Moneda",
    "valor_declarado" DECIMAL(18,2),
    "tasacion_vigente" DECIMAL(18,2),
    "fecha_tasacion" TIMESTAMP(3),
    "vence_tasacion_en" TIMESTAMP(3),
    "vence_poliza_o_renueva_en" TIMESTAMP(3),
    "estado" "EstadoGarantiaProyecto" NOT NULL DEFAULT 'VIGENTE',
    "computa_en_ltv" BOOLEAN NOT NULL DEFAULT false,
    "actualizado_por_id" TEXT,
    "actualizado_por_correo" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "garantias_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reportes_originador" (
    "id" TEXT NOT NULL,
    "operacion_id" TEXT NOT NULL,
    "periodo" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "subido_por_nombre" TEXT,
    "subido_por_id" TEXT,
    "documento_id" TEXT,
    "estado_revision" "EstadoRevisionReporteOriginador" NOT NULL DEFAULT 'POR_REVISAR',
    "observacion_revision" TEXT,
    "revisado_por_id" TEXT,
    "revisado_por_correo" TEXT,
    "revisado_en" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "reportes_originador_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comentarios_supervision" (
    "id" TEXT NOT NULL,
    "operacion_id" TEXT NOT NULL,
    "mes" TEXT NOT NULL,
    "texto" TEXT NOT NULL,
    "avance_obra_pct" DECIMAL(5,2),
    "unidades_vendidas_pct" DECIMAL(5,2),
    "cobranza_ventas_pct" DECIMAL(5,2),
    "es_hecho_relevante_publicable" BOOLEAN NOT NULL DEFAULT false,
    "titulo_hecho_relevante" TEXT,
    "autor_id" TEXT NOT NULL,
    "autor_nombre" TEXT NOT NULL,
    "autor_correo" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "comentarios_supervision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "alertas_supervision" (
    "id" TEXT NOT NULL,
    "fondo_id" TEXT NOT NULL,
    "operacion_id" TEXT NOT NULL,
    "tipo" "TipoAlertaSupervision" NOT NULL,
    "clave_unica" TEXT NOT NULL,
    "mensaje" TEXT NOT NULL,
    "severidad" TEXT NOT NULL,
    "estado" "EstadoAlertaSupervision" NOT NULL DEFAULT 'ACTIVA',
    "detectada_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resuelta_en" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "alertas_supervision_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "configuracion_supervision_fondo_fondo_id_key" ON "configuracion_supervision_fondo"("fondo_id");

-- CreateIndex
CREATE INDEX "cuotas_proyecto_operacion_id_fecha_vencimiento_idx" ON "cuotas_proyecto"("operacion_id", "fecha_vencimiento");

-- CreateIndex
CREATE INDEX "cuotas_proyecto_estado_idx" ON "cuotas_proyecto"("estado");

-- CreateIndex
CREATE UNIQUE INDEX "cuotas_proyecto_operacion_id_numero_key" ON "cuotas_proyecto"("operacion_id", "numero");

-- CreateIndex
CREATE INDEX "garantias_operacion_id_idx" ON "garantias"("operacion_id");

-- CreateIndex
CREATE INDEX "garantias_estado_idx" ON "garantias"("estado");

-- CreateIndex
CREATE INDEX "reportes_originador_operacion_id_periodo_idx" ON "reportes_originador"("operacion_id", "periodo");

-- CreateIndex
CREATE INDEX "reportes_originador_estado_revision_idx" ON "reportes_originador"("estado_revision");

-- CreateIndex
CREATE INDEX "comentarios_supervision_operacion_id_mes_idx" ON "comentarios_supervision"("operacion_id", "mes");

-- CreateIndex
CREATE INDEX "comentarios_supervision_es_hecho_relevante_publicable_idx" ON "comentarios_supervision"("es_hecho_relevante_publicable");

-- CreateIndex
CREATE UNIQUE INDEX "alertas_supervision_clave_unica_key" ON "alertas_supervision"("clave_unica");

-- CreateIndex
CREATE INDEX "alertas_supervision_fondo_id_estado_idx" ON "alertas_supervision"("fondo_id", "estado");

-- CreateIndex
CREATE INDEX "alertas_supervision_operacion_id_estado_idx" ON "alertas_supervision"("operacion_id", "estado");

-- CreateIndex
CREATE INDEX "alertas_supervision_tipo_idx" ON "alertas_supervision"("tipo");

-- AddForeignKey
ALTER TABLE "configuracion_supervision_fondo" ADD CONSTRAINT "configuracion_supervision_fondo_fondo_id_fkey" FOREIGN KEY ("fondo_id") REFERENCES "fondos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cuotas_proyecto" ADD CONSTRAINT "cuotas_proyecto_operacion_id_fkey" FOREIGN KEY ("operacion_id") REFERENCES "operaciones"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "garantias" ADD CONSTRAINT "garantias_operacion_id_fkey" FOREIGN KEY ("operacion_id") REFERENCES "operaciones"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reportes_originador" ADD CONSTRAINT "reportes_originador_operacion_id_fkey" FOREIGN KEY ("operacion_id") REFERENCES "operaciones"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reportes_originador" ADD CONSTRAINT "reportes_originador_documento_id_fkey" FOREIGN KEY ("documento_id") REFERENCES "documentos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comentarios_supervision" ADD CONSTRAINT "comentarios_supervision_operacion_id_fkey" FOREIGN KEY ("operacion_id") REFERENCES "operaciones"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alertas_supervision" ADD CONSTRAINT "alertas_supervision_fondo_id_fkey" FOREIGN KEY ("fondo_id") REFERENCES "fondos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alertas_supervision" ADD CONSTRAINT "alertas_supervision_operacion_id_fkey" FOREIGN KEY ("operacion_id") REFERENCES "operaciones"("id") ON DELETE CASCADE ON UPDATE CASCADE;
