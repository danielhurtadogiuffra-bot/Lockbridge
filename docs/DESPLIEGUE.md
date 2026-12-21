# Despliegue en Railway

Railway construye la imagen con el `Dockerfile` de la raíz cada vez que entra un cambio a `main`. Al arrancar, el contenedor aplica las migraciones pendientes (`prisma migrate deploy`) y levanta Next.js.

## Configuración inicial (una sola vez)

1. **Proyecto:** en Railway, crea un proyecto nuevo con **Deploy from GitHub repo** y elige `danielhurtadogiuffra-bot/Lockbridge`, rama `main`.
2. **Base de datos:** en el mismo proyecto, agrega **Database → PostgreSQL**.
3. **Volumen para documentos:** en el servicio de la app, agrega un volumen montado en `/data`. Sin volumen, los documentos subidos se pierden en cada despliegue.
4. **Variables del servicio de la app:**

| Variable                     | Valor                                                                                                                                                                                                                        |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`               | `${{Postgres.DATABASE_URL}}` (referencia a la base del proyecto)                                                                                                                                                             |
| `BETTER_AUTH_SECRET`         | Texto aleatorio de 32 o más caracteres, por ejemplo la salida de `openssl rand -base64 32`                                                                                                                                   |
| `BETTER_AUTH_URL`            | `https://${{RAILWAY_PUBLIC_DOMAIN}}`, o el dominio propio cuando exista                                                                                                                                                      |
| `STORAGE_LOCAL_DIR`          | `/data/documentos`                                                                                                                                                                                                           |
| `SEGUNDO_FACTOR_OBLIGATORIO` | `false` durante el piloto (el equipo entra solo con correo y clave). Quítala o ponla en `true` para volver a exigir la verificación en dos pasos. Al salir a producción se reemplaza por inicio de sesión con Microsoft 365. |

`PDF_CHROMIUM_PATH` ya viene definido en la imagen (`/usr/bin/chromium`).

5. **Red y salud:** en Settings → Networking genera un dominio público. En Settings → Deploy, pon `/api/salud` como healthcheck path.
6. **Región:** elige la región más cercana disponible (US East u otra en América).

## Primer administrador en Railway

Una vez que el servicio de Railway esté desplegado y las migraciones aplicadas, crea el primer usuario administrador desde la consola del servicio (CLI de Railway o shell del contenedor) pasando la contraseña temporal **solo en esa ejecución**:

```bash
ADMIN_PASSWORD_TEMPORAL="reemplazar-por-clave-temporal-segura" \
  pnpm admin:crear --correo admin@lockbridge.pe --nombre "Nombre Apellido"
```

- La variable `ADMIN_PASSWORD_TEMPORAL` no se guarda en Railway, no se imprime en la consola y no se versiona en el repositorio.
- El comando crea únicamente la cuenta `ADMIN`, su credencial y el registro `ADMIN_INICIAL_CREADO` en `AuditLog`. No inserta fondos, partícipes ni datos ficticios.
- En el primer ingreso a `/ingresar`, la plataforma exige cambiar la contraseña temporal en `/cambiar-clave` y luego activar la verificación en dos pasos en `/segundo-factor?configurar=1` antes de acceder a `/backoffice`.
- Con esa sesión ya activa, el resto del equipo e inversionistas se invitan desde `/backoffice/usuarios` (enlace de un solo uso con vigencia de 72 horas), donde también se vincula cada usuario `INVERSIONISTA` con su partícipe mediante `Participe.usuarioId`.

## Reglas

- **Nunca** ejecutar `pnpm db:seed` ni `pnpm db:seed:acceso` en producción: crean datos y usuarios ficticios con contraseñas de desarrollo.
- Los datos reales entran con la importación del tracker de cuotas, desde el backoffice.
- Los secretos solo viven en las variables de Railway, nunca en el repositorio.
