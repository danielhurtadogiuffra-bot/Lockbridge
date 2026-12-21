-- CreateEnum
CREATE TYPE "PlantillaCorreo" AS ENUM ('ONE_SHEET_MENSUAL', 'AVISO_PROXIMO_ABONO', 'CONFIRMACION_ABONO', 'INVITACION_ENTRAR', 'HECHO_RELEVANTE', 'SESION_SEGUIMIENTO', 'ACTUALIZAR_DATOS', 'INVITACION_USUARIO');

-- CreateEnum
CREATE TYPE "ProveedorCorreoTipo" AS ENUM ('SIMULADO', 'RESEND');

-- CreateEnum
CREATE TYPE "EstadoEnvioCorreo" AS ENUM ('ENVIADO', 'FALLIDO', 'OMITIDO');

-- CreateTable
CREATE TABLE "envios_correo" (
    "id" TEXT NOT NULL,
    "plantilla" "PlantillaCorreo" NOT NULL,
    "destinatario" TEXT NOT NULL,
    "asunto" TEXT NOT NULL,
    "proveedor" "ProveedorCorreoTipo" NOT NULL,
    "estado" "EstadoEnvioCorreo" NOT NULL,
    "clave_idempotencia" TEXT,
    "es_prueba" BOOLEAN NOT NULL DEFAULT false,
    "participe_id" TEXT,
    "usuario_id" TEXT,
    "fondo_id" TEXT,
    "proveedor_mensaje_id" TEXT,
    "html" TEXT,
    "texto" TEXT,
    "error_detalle" TEXT,
    "enviado_en" TIMESTAMP(3),
    "abierto_en" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "envios_correo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "preferencias_correo" (
    "id" TEXT NOT NULL,
    "participe_id" TEXT NOT NULL,
    "one_sheet_mensual" BOOLEAN NOT NULL DEFAULT true,
    "aviso_proximo_abono" BOOLEAN NOT NULL DEFAULT true,
    "invitacion_entrar" BOOLEAN NOT NULL DEFAULT true,
    "sesion_seguimiento" BOOLEAN NOT NULL DEFAULT true,
    "nuevas_oportunidades" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "preferencias_correo_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "envios_correo_clave_idempotencia_key" ON "envios_correo"("clave_idempotencia");

-- CreateIndex
CREATE INDEX "envios_correo_plantilla_created_at_idx" ON "envios_correo"("plantilla", "created_at");

-- CreateIndex
CREATE INDEX "envios_correo_destinatario_idx" ON "envios_correo"("destinatario");

-- CreateIndex
CREATE INDEX "envios_correo_participe_id_idx" ON "envios_correo"("participe_id");

-- CreateIndex
CREATE INDEX "envios_correo_estado_idx" ON "envios_correo"("estado");

-- CreateIndex
CREATE UNIQUE INDEX "preferencias_correo_participe_id_key" ON "preferencias_correo"("participe_id");

-- AddForeignKey
ALTER TABLE "envios_correo" ADD CONSTRAINT "envios_correo_participe_id_fkey" FOREIGN KEY ("participe_id") REFERENCES "participes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "preferencias_correo" ADD CONSTRAINT "preferencias_correo_participe_id_fkey" FOREIGN KEY ("participe_id") REFERENCES "participes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
