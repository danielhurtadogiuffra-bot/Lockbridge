-- AlterTable
ALTER TABLE "user" ADD COLUMN     "requiere_cambio_clave" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "invitaciones_usuario" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "rol" "RolUsuario" NOT NULL,
    "fondos_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "participe_id" TEXT,
    "token_hash" TEXT NOT NULL,
    "expira_en" TIMESTAMP(3) NOT NULL,
    "usada_en" TIMESTAMP(3),
    "revocada_en" TIMESTAMP(3),
    "invitado_por_id" TEXT NOT NULL,
    "invitado_por_correo" TEXT NOT NULL,
    "usuario_creado_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invitaciones_usuario_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "invitaciones_usuario_token_hash_key" ON "invitaciones_usuario"("token_hash");

-- CreateIndex
CREATE INDEX "invitaciones_usuario_email_idx" ON "invitaciones_usuario"("email");

-- CreateIndex
CREATE INDEX "invitaciones_usuario_expira_en_idx" ON "invitaciones_usuario"("expira_en");
