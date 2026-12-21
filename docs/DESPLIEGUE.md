# Despliegue en Railway

Railway construye la imagen con el `Dockerfile` de la raíz cada vez que entra un cambio a `main`. Al arrancar, el contenedor aplica las migraciones pendientes (`prisma migrate deploy`) y levanta Next.js.

## Configuración inicial (una sola vez)

1. **Proyecto:** en Railway, crea un proyecto nuevo con **Deploy from GitHub repo** y elige `danielhurtadogiuffra-bot/Lockbridge`, rama `main`.
2. **Base de datos:** en el mismo proyecto, agrega **Database → PostgreSQL**.
3. **Volumen para documentos:** en el servicio de la app, agrega un volumen montado en `/data`. Sin volumen, los documentos subidos se pierden en cada despliegue.
4. **Variables del servicio de la app:**

| Variable | Valor |
| --- | --- |
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` (referencia a la base del proyecto) |
| `BETTER_AUTH_SECRET` | Texto aleatorio de 32 o más caracteres, por ejemplo la salida de `openssl rand -base64 32` |
| `BETTER_AUTH_URL` | `https://${{RAILWAY_PUBLIC_DOMAIN}}`, o el dominio propio cuando exista |
| `STORAGE_LOCAL_DIR` | `/data/documentos` |

`PDF_CHROMIUM_PATH` ya viene definido en la imagen (`/usr/bin/chromium`).

5. **Red y salud:** en Settings → Networking genera un dominio público. En Settings → Deploy, pon `/api/salud` como healthcheck path.
6. **Región:** elige la región más cercana disponible (US East u otra en América).

## Reglas

- **Nunca** ejecutar `pnpm db:seed` ni `pnpm db:seed:acceso` en producción: crean datos y usuarios ficticios con contraseñas de desarrollo.
- El primer usuario administrador se crea con el script del paquete 8. Los datos reales entran con la importación del tracker de cuotas, desde el backoffice.
- Los secretos solo viven en las variables de Railway, nunca en el repositorio.
