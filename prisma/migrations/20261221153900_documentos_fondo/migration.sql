-- CreateEnum
CREATE TYPE "TipoDocumento" AS ENUM ('REGLAMENTO', 'CONTRATO', 'REPORTE', 'SESION_SEGUIMIENTO', 'OTRO');

-- CreateTable
CREATE TABLE "documentos" (
    "id" TEXT NOT NULL,
    "fondo_id" TEXT NOT NULL,
    "codigo_documento" TEXT NOT NULL,
    "tipo" "TipoDocumento" NOT NULL,
    "nombre" TEXT NOT NULL,
    "nombre_archivo" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "tamano_bytes" INTEGER NOT NULL,
    "version" INTEGER NOT NULL,
    "es_actual" BOOLEAN NOT NULL DEFAULT true,
    "ruta" TEXT NOT NULL,
    "hash_sha256" TEXT NOT NULL,
    "visible_para_inversionistas" BOOLEAN NOT NULL DEFAULT false,
    "subido_por_id" TEXT NOT NULL,
    "subido_por_correo" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "documentos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "documentos_fondo_id_es_actual_idx" ON "documentos"("fondo_id", "es_actual");

-- CreateIndex
CREATE INDEX "documentos_fondo_id_visible_para_inversionistas_idx" ON "documentos"("fondo_id", "visible_para_inversionistas");

-- CreateIndex
CREATE UNIQUE INDEX "documentos_fondo_id_codigo_documento_version_key" ON "documentos"("fondo_id", "codigo_documento", "version");

-- AddForeignKey
ALTER TABLE "documentos" ADD CONSTRAINT "documentos_fondo_id_fkey" FOREIGN KEY ("fondo_id") REFERENCES "fondos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
