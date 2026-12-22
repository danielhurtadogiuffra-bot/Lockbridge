-- CreateEnum
CREATE TYPE "ProveedorIdentidadTipo" AS ENUM ('SIMULADO', 'DIDIT', 'VERIDAS', 'AUTENTIKAR', 'SOVOS');

-- CreateEnum
CREATE TYPE "ResultadoIdentidad" AS ENUM ('PENDIENTE', 'VERIFICADA', 'OBSERVADA', 'RECHAZADA');

-- CreateEnum
CREATE TYPE "TipoEvidenciaIdentidad" AS ENUM ('DNI_ANVERSO', 'DNI_REVERSO', 'SELFIE_PRUEBA_VIDA');

-- CreateEnum
CREATE TYPE "NivelRiesgoPlaft" AS ENUM ('BAJO', 'MEDIO', 'ALTO');

-- CreateEnum
CREATE TYPE "DecisionCumplimiento" AS ENUM ('PENDIENTE', 'OBSERVADO', 'APROBADO', 'RECHAZADO');

-- CreateEnum
CREATE TYPE "ResultadoListasControl" AS ENUM ('SIN_COINCIDENCIAS', 'COINCIDENCIA_EN_REVISION', 'COINCIDENCIA_CONFIRMADA');

-- CreateTable
CREATE TABLE "verificaciones_identidad" (
    "id" TEXT NOT NULL,
    "usuario_id" TEXT NOT NULL,
    "ficha_cliente_id" TEXT,
    "proveedor" "ProveedorIdentidadTipo" NOT NULL,
    "referencia_externa" TEXT NOT NULL,
    "resultado" "ResultadoIdentidad" NOT NULL DEFAULT 'PENDIENTE',
    "puntaje_coincidencia" DECIMAL(5,2),
    "documento_vigente" BOOLEAN,
    "fecha_validacion" TIMESTAMP(3),
    "detalle_interno" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "verificaciones_identidad_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "evidencias_identidad" (
    "id" TEXT NOT NULL,
    "verificacion_id" TEXT NOT NULL,
    "tipo" "TipoEvidenciaIdentidad" NOT NULL,
    "nombre_archivo" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "tamano_bytes" INTEGER NOT NULL,
    "ruta" TEXT NOT NULL,
    "hash_sha256" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "evidencias_identidad_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "revisiones_cumplimiento" (
    "id" TEXT NOT NULL,
    "usuario_id" TEXT NOT NULL,
    "ficha_cliente_id" TEXT NOT NULL,
    "verificacion_id" TEXT,
    "listas_control_resultado" "ResultadoListasControl" NOT NULL DEFAULT 'SIN_COINCIDENCIAS',
    "listas_control_detalle" TEXT,
    "es_pep_verificado" BOOLEAN NOT NULL DEFAULT false,
    "pep_detalle_interno" TEXT,
    "nivel_riesgo" "NivelRiesgoPlaft" NOT NULL DEFAULT 'BAJO',
    "decision" "DecisionCumplimiento" NOT NULL DEFAULT 'PENDIENTE',
    "observacion_publica" TEXT,
    "notas_internas" TEXT,
    "revisor_id" TEXT,
    "revisor_correo" TEXT,
    "revisado_en" TIMESTAMP(3),
    "participe_creado_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "revisiones_cumplimiento_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "verificaciones_identidad_usuario_id_created_at_idx" ON "verificaciones_identidad"("usuario_id", "created_at");

-- CreateIndex
CREATE INDEX "verificaciones_identidad_ficha_cliente_id_idx" ON "verificaciones_identidad"("ficha_cliente_id");

-- CreateIndex
CREATE INDEX "verificaciones_identidad_resultado_idx" ON "verificaciones_identidad"("resultado");

-- CreateIndex
CREATE INDEX "evidencias_identidad_verificacion_id_idx" ON "evidencias_identidad"("verificacion_id");

-- CreateIndex
CREATE UNIQUE INDEX "evidencias_identidad_verificacion_id_tipo_key" ON "evidencias_identidad"("verificacion_id", "tipo");

-- CreateIndex
CREATE INDEX "revisiones_cumplimiento_decision_created_at_idx" ON "revisiones_cumplimiento"("decision", "created_at");

-- CreateIndex
CREATE INDEX "revisiones_cumplimiento_usuario_id_idx" ON "revisiones_cumplimiento"("usuario_id");

-- CreateIndex
CREATE INDEX "revisiones_cumplimiento_ficha_cliente_id_idx" ON "revisiones_cumplimiento"("ficha_cliente_id");

-- CreateIndex
CREATE INDEX "revisiones_cumplimiento_verificacion_id_idx" ON "revisiones_cumplimiento"("verificacion_id");

-- AddForeignKey
ALTER TABLE "verificaciones_identidad" ADD CONSTRAINT "verificaciones_identidad_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verificaciones_identidad" ADD CONSTRAINT "verificaciones_identidad_ficha_cliente_id_fkey" FOREIGN KEY ("ficha_cliente_id") REFERENCES "fichas_cliente"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidencias_identidad" ADD CONSTRAINT "evidencias_identidad_verificacion_id_fkey" FOREIGN KEY ("verificacion_id") REFERENCES "verificaciones_identidad"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "revisiones_cumplimiento" ADD CONSTRAINT "revisiones_cumplimiento_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "revisiones_cumplimiento" ADD CONSTRAINT "revisiones_cumplimiento_ficha_cliente_id_fkey" FOREIGN KEY ("ficha_cliente_id") REFERENCES "fichas_cliente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "revisiones_cumplimiento" ADD CONSTRAINT "revisiones_cumplimiento_verificacion_id_fkey" FOREIGN KEY ("verificacion_id") REFERENCES "verificaciones_identidad"("id") ON DELETE SET NULL ON UPDATE CASCADE;
