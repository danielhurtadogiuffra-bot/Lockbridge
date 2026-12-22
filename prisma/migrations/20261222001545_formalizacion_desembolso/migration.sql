-- CreateEnum
CREATE TYPE "ViaFormalizacion" AS ENUM ('NOTARIAL', 'NOTARIAL_SUNARP', 'FIRMA_ELECTRONICA', 'CARGA_PLATAFORMA', 'PLATAFORMA', 'SUNAT_BANCO', 'REGISTRO_TITULIZADORA');

-- CreateEnum
CREATE TYPE "EstadoItemFormalizacion" AS ENUM ('BORRADOR', 'PENDIENTE', 'EN_FIRMA', 'FIRMADO', 'NO_APLICA');

-- CreateTable
CREATE TABLE "items_formalizacion" (
    "id" TEXT NOT NULL,
    "operacion_id" TEXT NOT NULL,
    "orden" INTEGER NOT NULL DEFAULT 0,
    "nombre" TEXT NOT NULL,
    "firmantes" TEXT NOT NULL,
    "via" "ViaFormalizacion" NOT NULL,
    "es_opcional" BOOLEAN NOT NULL DEFAULT false,
    "estado" "EstadoItemFormalizacion" NOT NULL DEFAULT 'PENDIENTE',
    "documento_id" TEXT,
    "notas" TEXT,
    "actualizado_por_id" TEXT,
    "actualizado_por_correo" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "items_formalizacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expedientes_formalizacion" (
    "id" TEXT NOT NULL,
    "operacion_id" TEXT NOT NULL,
    "notaria_nombre" TEXT,
    "cita_notaria_fecha" TIMESTAMP(3),
    "cita_notaria_firmantes" TEXT,
    "cita_notaria_notas" TEXT,
    "actualizado_por_id" TEXT,
    "actualizado_por_correo" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "expedientes_formalizacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "desembolsos" (
    "id" TEXT NOT NULL,
    "operacion_id" TEXT NOT NULL,
    "cuenta_fondo_id" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL,
    "monto" DECIMAL(18,2) NOT NULL,
    "moneda" "Moneda" NOT NULL,
    "referencia_bancaria" TEXT,
    "notas" TEXT,
    "registrado_por_id" TEXT NOT NULL,
    "registrado_por_correo" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "desembolsos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "items_formalizacion_operacion_id_orden_idx" ON "items_formalizacion"("operacion_id", "orden");

-- CreateIndex
CREATE INDEX "items_formalizacion_estado_idx" ON "items_formalizacion"("estado");

-- CreateIndex
CREATE UNIQUE INDEX "expedientes_formalizacion_operacion_id_key" ON "expedientes_formalizacion"("operacion_id");

-- CreateIndex
CREATE UNIQUE INDEX "desembolsos_operacion_id_key" ON "desembolsos"("operacion_id");

-- CreateIndex
CREATE INDEX "desembolsos_cuenta_fondo_id_idx" ON "desembolsos"("cuenta_fondo_id");

-- CreateIndex
CREATE INDEX "desembolsos_fecha_idx" ON "desembolsos"("fecha");

-- AddForeignKey
ALTER TABLE "items_formalizacion" ADD CONSTRAINT "items_formalizacion_operacion_id_fkey" FOREIGN KEY ("operacion_id") REFERENCES "operaciones"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "items_formalizacion" ADD CONSTRAINT "items_formalizacion_documento_id_fkey" FOREIGN KEY ("documento_id") REFERENCES "documentos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expedientes_formalizacion" ADD CONSTRAINT "expedientes_formalizacion_operacion_id_fkey" FOREIGN KEY ("operacion_id") REFERENCES "operaciones"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "desembolsos" ADD CONSTRAINT "desembolsos_operacion_id_fkey" FOREIGN KEY ("operacion_id") REFERENCES "operaciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "desembolsos" ADD CONSTRAINT "desembolsos_cuenta_fondo_id_fkey" FOREIGN KEY ("cuenta_fondo_id") REFERENCES "cuentas_bancarias_fondo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
