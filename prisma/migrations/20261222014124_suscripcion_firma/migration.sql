-- CreateEnum
CREATE TYPE "ProveedorFirmaTipo" AS ENUM ('SIMULADO', 'KEYNUA', 'SOVOS', 'ECERT');

-- CreateEnum
CREATE TYPE "EstadoSolicitudSuscripcion" AS ENUM ('BORRADOR_DOCUMENTOS', 'PENDIENTE_FIRMA', 'PENDIENTE_APORTE', 'CONFIRMADA', 'OBSERVADA', 'ANULADA');

-- CreateEnum
CREATE TYPE "TipoDocumentoSuscripcion" AS ENUM ('CONTRATO_SUSCRIPCION', 'DECLARACION_JURADA_PARTICIPE', 'CONSTANCIA_REGLAMENTO');

-- CreateTable
CREATE TABLE "solicitudes_suscripcion" (
    "id" TEXT NOT NULL,
    "usuario_id" TEXT NOT NULL,
    "participe_id" TEXT NOT NULL,
    "fondo_id" TEXT NOT NULL,
    "monto" DECIMAL(18,2) NOT NULL,
    "moneda" "Moneda" NOT NULL,
    "estado" "EstadoSolicitudSuscripcion" NOT NULL DEFAULT 'PENDIENTE_FIRMA',
    "cuenta_destino_fondo_id" TEXT,
    "codigo_referencia_aporte" TEXT NOT NULL,
    "firmado_en" TIMESTAMP(3),
    "confirmado_por_id" TEXT,
    "confirmado_por_correo" TEXT,
    "confirmado_en" TIMESTAMP(3),
    "suscripcion_creada_id" TEXT,
    "aporte_creado_id" TEXT,
    "observacion_backoffice" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "solicitudes_suscripcion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "firmas_documento" (
    "id" TEXT NOT NULL,
    "solicitud_id" TEXT NOT NULL,
    "tipo" "TipoDocumentoSuscripcion" NOT NULL,
    "proveedor" "ProveedorFirmaTipo" NOT NULL,
    "referencia_externa" TEXT NOT NULL,
    "nombre_archivo" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "tamano_bytes" INTEGER NOT NULL,
    "ruta" TEXT NOT NULL,
    "hash_sha256" TEXT NOT NULL,
    "firmante_nombre" TEXT NOT NULL,
    "firmante_documento_enmascarado" TEXT NOT NULL,
    "firmado_en" TIMESTAMP(3) NOT NULL,
    "ip_address" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "firmas_documento_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "solicitudes_suscripcion_codigo_referencia_aporte_key" ON "solicitudes_suscripcion"("codigo_referencia_aporte");

-- CreateIndex
CREATE INDEX "solicitudes_suscripcion_usuario_id_created_at_idx" ON "solicitudes_suscripcion"("usuario_id", "created_at");

-- CreateIndex
CREATE INDEX "solicitudes_suscripcion_participe_id_idx" ON "solicitudes_suscripcion"("participe_id");

-- CreateIndex
CREATE INDEX "solicitudes_suscripcion_fondo_id_estado_idx" ON "solicitudes_suscripcion"("fondo_id", "estado");

-- CreateIndex
CREATE INDEX "solicitudes_suscripcion_estado_created_at_idx" ON "solicitudes_suscripcion"("estado", "created_at");

-- CreateIndex
CREATE INDEX "firmas_documento_solicitud_id_idx" ON "firmas_documento"("solicitud_id");

-- CreateIndex
CREATE UNIQUE INDEX "firmas_documento_solicitud_id_tipo_key" ON "firmas_documento"("solicitud_id", "tipo");

-- AddForeignKey
ALTER TABLE "solicitudes_suscripcion" ADD CONSTRAINT "solicitudes_suscripcion_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "solicitudes_suscripcion" ADD CONSTRAINT "solicitudes_suscripcion_participe_id_fkey" FOREIGN KEY ("participe_id") REFERENCES "participes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "solicitudes_suscripcion" ADD CONSTRAINT "solicitudes_suscripcion_fondo_id_fkey" FOREIGN KEY ("fondo_id") REFERENCES "fondos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "solicitudes_suscripcion" ADD CONSTRAINT "solicitudes_suscripcion_cuenta_destino_fondo_id_fkey" FOREIGN KEY ("cuenta_destino_fondo_id") REFERENCES "cuentas_bancarias_fondo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "firmas_documento" ADD CONSTRAINT "firmas_documento_solicitud_id_fkey" FOREIGN KEY ("solicitud_id") REFERENCES "solicitudes_suscripcion"("id") ON DELETE CASCADE ON UPDATE CASCADE;
