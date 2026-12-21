-- AddForeignKey
ALTER TABLE "asignaciones_fondo" ADD CONSTRAINT "asignaciones_fondo_fondo_id_fkey" FOREIGN KEY ("fondo_id") REFERENCES "fondos"("id") ON DELETE CASCADE ON UPDATE CASCADE;
