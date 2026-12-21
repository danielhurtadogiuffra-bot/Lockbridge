import fs from "node:fs";
import path from "node:path";
import { PrismaClient, type RolUsuario } from "@prisma/client";
import { generateRandomString, hashPassword, symmetricEncrypt } from "better-auth/crypto";

function cargarEnvLocalSiFalta(): void {
  const rutaEnv = path.resolve(process.cwd(), ".env");
  if (!fs.existsSync(rutaEnv)) {
    return;
  }
  const contenido = fs.readFileSync(rutaEnv, "utf8");
  for (const lineaCruda of contenido.split(/\r?\n/)) {
    const linea = lineaCruda.trim();
    if (!linea || linea.startsWith("#")) {
      continue;
    }
    const separador = linea.indexOf("=");
    if (separador === -1) {
      continue;
    }
    const clave = linea.slice(0, separador).trim();
    if (!clave || process.env[clave] !== undefined) {
      continue;
    }
    let valor = linea.slice(separador + 1).trim();
    if (
      (valor.startsWith('"') && valor.endsWith('"')) ||
      (valor.startsWith("'") && valor.endsWith("'"))
    ) {
      valor = valor.slice(1, -1);
    }
    process.env[clave] = valor;
  }
}

interface DefinicionUsuarioSeed {
  id: string;
  email: string;
  name: string;
  rol: RolUsuario;
  habilitar2fa: boolean;
  fondos: string[];
  participeId?: string;
}

const USUARIOS_SEED: DefinicionUsuarioSeed[] = [
  {
    id: "seed-user-admin",
    email: "admin@ejemplo.pe",
    name: "Lucía Mendoza",
    rol: "ADMIN",
    habilitar2fa: true,
    fondos: ["fnd-and-01", "fnd-pac-02"],
  },
  {
    id: "seed-user-backoffice",
    email: "backoffice@ejemplo.pe",
    name: "Carlos Paredes",
    rol: "BACKOFFICE",
    habilitar2fa: true,
    fondos: ["fnd-and-01"],
  },
  {
    id: "seed-user-inversiones",
    email: "inversiones@ejemplo.pe",
    name: "Valeria Quispe",
    rol: "INVERSIONES",
    habilitar2fa: true,
    fondos: ["fnd-and-01"],
  },
  {
    id: "seed-user-comite",
    email: "comite@ejemplo.pe",
    name: "Jorge Salazar",
    rol: "COMITE",
    habilitar2fa: true,
    fondos: ["fnd-and-01"],
  },
  {
    id: "seed-user-inversionista",
    email: "inversionista@ejemplo.pe",
    name: "Diego Morales Salas",
    rol: "INVERSIONISTA",
    habilitar2fa: false,
    fondos: ["fnd-and-01"],
    participeId: "prt-01",
  },
];

function generarCodigosRespaldo(): string[] {
  return Array.from({ length: 8 }, () => {
    const crudo = generateRandomString(10, "a-z", "0-9", "A-Z");
    return `${crudo.slice(0, 5)}-${crudo.slice(5)}`;
  });
}

async function main(): Promise<void> {
  cargarEnvLocalSiFalta();

  const devPassword = process.env.AUTH_DEV_PASSWORD;
  if (!devPassword) {
    throw new Error(
      "Falta la variable de entorno AUTH_DEV_PASSWORD. Configúrala en .env tomando como referencia .env.example.",
    );
  }

  const devTotpSeedRaw = process.env.AUTH_DEV_TOTP_SEED;
  if (!devTotpSeedRaw) {
    throw new Error(
      "Falta la variable de entorno AUTH_DEV_TOTP_SEED. Configúrala en .env tomando como referencia .env.example.",
    );
  }

  const authSecret = process.env.BETTER_AUTH_SECRET;
  if (!authSecret || authSecret.length < 32) {
    throw new Error(
      "Falta la variable de entorno BETTER_AUTH_SECRET o tiene menos de 32 caracteres.",
    );
  }

  const devTotpSeed = devTotpSeedRaw.trim().toUpperCase().replace(/\s+/g, "");
  if (!/^[A-Z2-7]+=*$/.test(devTotpSeed)) {
    throw new Error("AUTH_DEV_TOTP_SEED debe ser una semilla válida en Base32.");
  }

  const prisma = new PrismaClient();
  try {
    const passwordHash = await hashPassword(devPassword);
    const secretoCifrado = await symmetricEncrypt({
      key: authSecret,
      data: `base32:${devTotpSeed}`,
    });

    for (const definicion of USUARIOS_SEED) {
      const usuario = await prisma.user.upsert({
        where: { email: definicion.email },
        update: {
          name: definicion.name,
          rol: definicion.rol,
          emailVerified: true,
          twoFactorEnabled: definicion.habilitar2fa,
        },
        create: {
          id: definicion.id,
          email: definicion.email,
          name: definicion.name,
          rol: definicion.rol,
          emailVerified: true,
          twoFactorEnabled: definicion.habilitar2fa,
        },
      });

      const cuentaExistente = await prisma.account.findFirst({
        where: {
          userId: usuario.id,
          providerId: "credential",
        },
      });

      if (cuentaExistente) {
        await prisma.account.update({
          where: { id: cuentaExistente.id },
          data: {
            accountId: usuario.id,
            password: passwordHash,
          },
        });
      } else {
        await prisma.account.create({
          data: {
            id: `${usuario.id}-credential`,
            accountId: usuario.id,
            providerId: "credential",
            userId: usuario.id,
            password: passwordHash,
          },
        });
      }

      if (definicion.habilitar2fa) {
        const twoFactorExistente = await prisma.twoFactor.findFirst({
          where: { userId: usuario.id },
        });

        if (twoFactorExistente) {
          await prisma.twoFactor.update({
            where: { id: twoFactorExistente.id },
            data: {
              secret: secretoCifrado,
              verified: true,
              failedVerificationCount: 0,
              lockedUntil: null,
            },
          });
        } else {
          const codigosRespaldoCifrados = await symmetricEncrypt({
            key: authSecret,
            data: JSON.stringify(generarCodigosRespaldo()),
          });
          await prisma.twoFactor.create({
            data: {
              id: `${usuario.id}-totp`,
              userId: usuario.id,
              secret: secretoCifrado,
              backupCodes: codigosRespaldoCifrados,
              verified: true,
              failedVerificationCount: 0,
              lockedUntil: null,
            },
          });
        }
      } else {
        await prisma.twoFactor.deleteMany({
          where: { userId: usuario.id },
        });
      }

      for (const fondoId of definicion.fondos) {
        await prisma.asignacionFondo.upsert({
          where: {
            usuarioId_fondoId_rol: {
              usuarioId: usuario.id,
              fondoId,
              rol: definicion.rol,
            },
          },
          update: {},
          create: {
            usuarioId: usuario.id,
            fondoId,
            rol: definicion.rol,
          },
        });
      }
      if (definicion.participeId) {
        const participeExistente = await prisma.participe.findUnique({
          where: { id: definicion.participeId },
          select: { id: true },
        });
        if (participeExistente) {
          await prisma.participe.update({
            where: { id: definicion.participeId },
            data: { usuarioId: usuario.id },
          });
        }
      }
    }

    console.info(
      `Seed de acceso completado: ${USUARIOS_SEED.length} usuarios ficticios verificados.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error("[Seed acceso] Error:", error);
  process.exit(1);
});
