-- AlterEnum
ALTER TYPE "RolUsuario" ADD VALUE 'EMPRESA';

-- AlterTable
ALTER TABLE "invitaciones_usuario" ADD COLUMN     "originador_id" TEXT;

-- AlterTable
ALTER TABLE "originadores" ADD COLUMN     "usuario_id" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "originadores_usuario_id_key" ON "originadores"("usuario_id");

-- AddForeignKey
ALTER TABLE "originadores" ADD CONSTRAINT "originadores_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

