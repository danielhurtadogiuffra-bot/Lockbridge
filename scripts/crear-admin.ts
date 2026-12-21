import { PrismaClient } from "@prisma/client";
import {
  ErrorUsuarioDominio,
  crearRepositorioUsuariosPrisma,
  crearServicioUsuarios,
  parsearArgumentosCrearAdmin,
} from "../src/server/usuarios";

async function main(): Promise<void> {
  const { correo, nombre } = parsearArgumentosCrearAdmin(process.argv.slice(2));
  const passwordTemporal = process.env.ADMIN_PASSWORD_TEMPORAL;

  if (!passwordTemporal) {
    throw new ErrorUsuarioDominio(
      "Falta la variable de entorno ADMIN_PASSWORD_TEMPORAL. Defínela solo para esta ejecución.",
      "CLAVE_TEMPORAL_REQUERIDA",
      400,
    );
  }

  const prisma = new PrismaClient();
  try {
    const servicio = crearServicioUsuarios({
      repositorio: crearRepositorioUsuariosPrisma(prisma),
    });

    const creado = await servicio.crearPrimerAdmin({
      correo,
      nombre,
      passwordTemporal,
    });

    console.info(
      `Administrador inicial creado: ${creado.nombre} <${creado.email}> (id: ${creado.id}).`,
    );
    console.info(
      "En el primer ingreso se exigirá cambiar la contraseña temporal y activar el segundo factor.",
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  if (error instanceof ErrorUsuarioDominio) {
    console.error(`[admin:crear] ${error.message}`);
  } else {
    console.error("[admin:crear] No se pudo crear el administrador inicial.");
  }
  process.exit(1);
});
