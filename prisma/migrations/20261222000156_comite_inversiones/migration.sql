-- CreateEnum
CREATE TYPE "EstadoSesionComite" AS ENUM ('PROGRAMADA', 'EN_CURSO', 'CERRADA');

-- CreateEnum
CREATE TYPE "DecisionVotoComite" AS ENUM ('APROBAR', 'APROBAR_CON_CONDICIONES', 'RECHAZAR');

-- CreateEnum
CREATE TYPE "ResultadoActaComite" AS ENUM ('APROBADO', 'APROBADO_CON_CONDICIONES', 'RECHAZADO');

-- AlterTable
ALTER TABLE "operaciones" ADD COLUMN     "comite_cerrada_en" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "presentaciones_comite" (
    "id" TEXT NOT NULL,
    "operacion_id" TEXT NOT NULL,
    "documento_id" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "es_actual" BOOLEAN NOT NULL DEFAULT true,
    "notas" TEXT,
    "subido_por_id" TEXT NOT NULL,
    "subido_por_correo" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "presentaciones_comite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sesiones_comite" (
    "id" TEXT NOT NULL,
    "fondo_id" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "fecha_programada" TIMESTAMP(3) NOT NULL,
    "lugar_o_enlace" TEXT,
    "estado" "EstadoSesionComite" NOT NULL DEFAULT 'PROGRAMADA',
    "quorum_requerido" INTEGER NOT NULL,
    "miembros_presentes_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "quorum_confirmado" BOOLEAN NOT NULL DEFAULT false,
    "quorum_confirmado_en" TIMESTAMP(3),
    "quorum_confirmado_por_id" TEXT,
    "creado_por_id" TEXT NOT NULL,
    "creado_por_correo" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sesiones_comite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sesiones_comite_operaciones" (
    "id" TEXT NOT NULL,
    "sesion_id" TEXT NOT NULL,
    "operacion_id" TEXT NOT NULL,
    "orden" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sesiones_comite_operaciones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "votos_comite" (
    "id" TEXT NOT NULL,
    "sesion_id" TEXT NOT NULL,
    "operacion_id" TEXT NOT NULL,
    "presentacion_id" TEXT NOT NULL,
    "presentacion_version" INTEGER NOT NULL,
    "usuario_id" TEXT NOT NULL,
    "usuario_nombre" TEXT NOT NULL,
    "usuario_correo" TEXT NOT NULL,
    "decision" "DecisionVotoComite" NOT NULL,
    "condicion" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "votos_comite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "actas_comite" (
    "id" TEXT NOT NULL,
    "codigo_acta" TEXT NOT NULL,
    "sesion_id" TEXT NOT NULL,
    "operacion_id" TEXT NOT NULL,
    "presentacion_id" TEXT NOT NULL,
    "presentacion_version" INTEGER NOT NULL,
    "documento_id" TEXT NOT NULL,
    "resultado" "ResultadoActaComite" NOT NULL,
    "condiciones" TEXT,
    "votos_aprobar" INTEGER NOT NULL,
    "votos_condiciones" INTEGER NOT NULL,
    "votos_rechazar" INTEGER NOT NULL,
    "total_miembros" INTEGER NOT NULL,
    "es_vigente" BOOLEAN NOT NULL DEFAULT true,
    "detalle_votos_json" JSONB NOT NULL,
    "emitida_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "emitida_por_id" TEXT NOT NULL,
    "emitida_por_correo" TEXT NOT NULL,

    CONSTRAINT "actas_comite_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "presentaciones_comite_operacion_id_es_actual_idx" ON "presentaciones_comite"("operacion_id", "es_actual");

-- CreateIndex
CREATE UNIQUE INDEX "presentaciones_comite_operacion_id_version_key" ON "presentaciones_comite"("operacion_id", "version");

-- CreateIndex
CREATE INDEX "sesiones_comite_fondo_id_fecha_programada_idx" ON "sesiones_comite"("fondo_id", "fecha_programada");

-- CreateIndex
CREATE INDEX "sesiones_comite_operaciones_operacion_id_idx" ON "sesiones_comite_operaciones"("operacion_id");

-- CreateIndex
CREATE UNIQUE INDEX "sesiones_comite_operaciones_sesion_id_operacion_id_key" ON "sesiones_comite_operaciones"("sesion_id", "operacion_id");

-- CreateIndex
CREATE INDEX "votos_comite_operacion_id_presentacion_id_idx" ON "votos_comite"("operacion_id", "presentacion_id");

-- CreateIndex
CREATE UNIQUE INDEX "votos_comite_sesion_id_operacion_id_usuario_id_key" ON "votos_comite"("sesion_id", "operacion_id", "usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "actas_comite_codigo_acta_key" ON "actas_comite"("codigo_acta");

-- CreateIndex
CREATE INDEX "actas_comite_operacion_id_es_vigente_idx" ON "actas_comite"("operacion_id", "es_vigente");

-- CreateIndex
CREATE UNIQUE INDEX "actas_comite_sesion_id_operacion_id_presentacion_id_key" ON "actas_comite"("sesion_id", "operacion_id", "presentacion_id");

-- AddForeignKey
ALTER TABLE "presentaciones_comite" ADD CONSTRAINT "presentaciones_comite_operacion_id_fkey" FOREIGN KEY ("operacion_id") REFERENCES "operaciones"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "presentaciones_comite" ADD CONSTRAINT "presentaciones_comite_documento_id_fkey" FOREIGN KEY ("documento_id") REFERENCES "documentos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sesiones_comite" ADD CONSTRAINT "sesiones_comite_fondo_id_fkey" FOREIGN KEY ("fondo_id") REFERENCES "fondos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sesiones_comite_operaciones" ADD CONSTRAINT "sesiones_comite_operaciones_sesion_id_fkey" FOREIGN KEY ("sesion_id") REFERENCES "sesiones_comite"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sesiones_comite_operaciones" ADD CONSTRAINT "sesiones_comite_operaciones_operacion_id_fkey" FOREIGN KEY ("operacion_id") REFERENCES "operaciones"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "votos_comite" ADD CONSTRAINT "votos_comite_sesion_id_fkey" FOREIGN KEY ("sesion_id") REFERENCES "sesiones_comite"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "votos_comite" ADD CONSTRAINT "votos_comite_operacion_id_fkey" FOREIGN KEY ("operacion_id") REFERENCES "operaciones"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "votos_comite" ADD CONSTRAINT "votos_comite_presentacion_id_fkey" FOREIGN KEY ("presentacion_id") REFERENCES "presentaciones_comite"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "votos_comite" ADD CONSTRAINT "votos_comite_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "actas_comite" ADD CONSTRAINT "actas_comite_sesion_id_fkey" FOREIGN KEY ("sesion_id") REFERENCES "sesiones_comite"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "actas_comite" ADD CONSTRAINT "actas_comite_operacion_id_fkey" FOREIGN KEY ("operacion_id") REFERENCES "operaciones"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "actas_comite" ADD CONSTRAINT "actas_comite_presentacion_id_fkey" FOREIGN KEY ("presentacion_id") REFERENCES "presentaciones_comite"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "actas_comite" ADD CONSTRAINT "actas_comite_documento_id_fkey" FOREIGN KEY ("documento_id") REFERENCES "documentos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
