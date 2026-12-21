-- CreateEnum
CREATE TYPE "EstadoAlta" AS ENUM ('CORREO_PENDIENTE', 'EN_COMPLETADO', 'PENDIENTE_VERIFICACION', 'APROBADO', 'OBSERVADO', 'RECHAZADO');

-- CreateEnum
CREATE TYPE "TipoDocumentoCliente" AS ENUM ('DNI', 'CE', 'RUC');

-- CreateEnum
CREATE TYPE "OrigenFondos" AS ENUM ('INGRESOS_TRABAJO', 'VENTA_INMUEBLE', 'HERENCIA', 'AHORROS', 'UTILIDADES_EMPRESA', 'OTRO');

-- CreateEnum
CREATE TYPE "PerfilResultado" AS ENUM ('CONSERVADOR', 'MODERADO', 'DINAMICO');

-- CreateEnum
CREATE TYPE "TipoCuentaBancaria" AS ENUM ('AHORROS', 'CORRIENTE');

-- CreateTable
CREATE TABLE "fichas_cliente" (
    "id" TEXT NOT NULL,
    "usuario_id" TEXT NOT NULL,
    "estado_alta" "EstadoAlta" NOT NULL DEFAULT 'CORREO_PENDIENTE',
    "tipo_documento" "TipoDocumentoCliente",
    "numero_documento" TEXT,
    "nombres" TEXT,
    "apellidos" TEXT,
    "razon_social" TEXT,
    "telefono" TEXT,
    "direccion_completa" TEXT,
    "distrito" TEXT,
    "ciudad" TEXT,
    "ocupacion" TEXT,
    "origen_fondos" "OrigenFondos",
    "origen_fondos_detalle" TEXT,
    "es_pep" BOOLEAN NOT NULL DEFAULT false,
    "pep_detalle" TEXT,
    "acepta_privacidad" BOOLEAN NOT NULL DEFAULT false,
    "acepta_privacidad_en" TIMESTAMP(3),
    "vigente_hasta" TIMESTAMP(3),
    "completada_en" TIMESTAMP(3),
    "banco_pago" TEXT,
    "tipo_cuenta_pago" "TipoCuentaBancaria",
    "moneda_cuenta_pago" "Moneda",
    "numero_cuenta_pago" TEXT,
    "cci_pago" TEXT,
    "titular_cuenta_pago" TEXT,
    "titularidad_confirmada" BOOLEAN NOT NULL DEFAULT false,
    "cuenta_actualizada_en" TIMESTAMP(3),
    "enviado_revision_en" TIMESTAMP(3),
    "observacion_cumplimiento" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fichas_cliente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "perfiles_inversionista" (
    "id" TEXT NOT NULL,
    "usuario_id" TEXT NOT NULL,
    "respuestas_json" JSONB NOT NULL,
    "puntaje" INTEGER NOT NULL,
    "resultado" "PerfilResultado" NOT NULL,
    "explicacion" TEXT NOT NULL,
    "es_calificado_declarado" BOOLEAN NOT NULL DEFAULT false,
    "completado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "perfiles_inversionista_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "fichas_cliente_usuario_id_key" ON "fichas_cliente"("usuario_id");

-- CreateIndex
CREATE INDEX "fichas_cliente_estado_alta_idx" ON "fichas_cliente"("estado_alta");

-- CreateIndex
CREATE INDEX "fichas_cliente_vigente_hasta_idx" ON "fichas_cliente"("vigente_hasta");

-- CreateIndex
CREATE UNIQUE INDEX "perfiles_inversionista_usuario_id_key" ON "perfiles_inversionista"("usuario_id");

-- CreateIndex
CREATE INDEX "perfiles_inversionista_resultado_idx" ON "perfiles_inversionista"("resultado");

-- AddForeignKey
ALTER TABLE "fichas_cliente" ADD CONSTRAINT "fichas_cliente_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "perfiles_inversionista" ADD CONSTRAINT "perfiles_inversionista_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
