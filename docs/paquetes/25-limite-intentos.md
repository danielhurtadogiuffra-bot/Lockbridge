# [Fase 4 · 25] Límite de intentos en registro, verificación e ingreso

## Objetivo
Evitar abuso de los formularios públicos (registro masivo, envío repetido de correos, prueba de claves) antes de abrir la plataforma a inversionistas.

## Mockup de referencia
No hay pantalla nueva. Solo un mensaje sobrio cuando se supera el límite.

## Alcance
- `src/server/limite/**` y `src/lib/limite/**`: limitador de intentos reutilizable (ventana deslizante o de tamaño fijo), persistido en PostgreSQL para que funcione tras reinicios y con más de una instancia.
- `prisma/schema.prisma`: tabla `IntentoLimitado` (clave, ventana, contador, expira). Una migración. Limpieza de registros vencidos.
- Aplicarlo en:
  - `src/app/(publico)/registro/api/route.ts`: por IP, 5 registros por hora.
  - `src/app/(publico)/registro/api/reenviar/route.ts`: por correo, 3 por hora; por IP, 10 por hora.
  - `src/app/(publico)/verificar-correo/api/route.ts`: por IP, 20 por hora.
  - `src/app/(inversionista)/inversionista/mis-datos/api/reenviar-verificacion/route.ts`: por usuario, 3 por hora.
  - Ingreso con correo y clave (`/api/auth/sign-in/email` de Better Auth): por correo, 5 intentos fallidos en 15 minutos; por IP, 30 en 15 minutos. Usa la configuración de rate limit de Better Auth con almacenamiento en base de datos si alcanza; si no, un hook antes del handler.
- Los límites se configuran con constantes en un solo archivo y se pueden ajustar por variable de entorno; documéntalos en `docs/DESPLIEGUE.md`.
- `tests/limite/**`

## Fuera de alcance
CAPTCHA, bloqueo de cuentas por tiempo largo, WAF de Railway.

## Criterios de aceptación
- [ ] Al superar el límite, la respuesta es 429 con `Retry-After` y un mensaje sobrio ("Has realizado demasiados intentos. Vuelve a intentarlo en unos minutos."), sin revelar si el correo existe.
- [ ] La IP sale de `x-forwarded-for` (primer valor) solo detrás del proxy de Railway; se reutiliza el helper existente.
- [ ] El conteo es atómico (sin carreras con peticiones concurrentes).
- [ ] Cada bloqueo queda en `AuditLog` sin datos sensibles (sin claves ni tokens).
- [ ] Pruebas: dentro del límite pasa, al superarlo da 429, al vencer la ventana vuelve a pasar, y el límite por correo no se evita cambiando mayúsculas.
- [ ] Pasan `pnpm typecheck`, `pnpm lint`, `pnpm test` y `pnpm build`.

## Dependencias
Paquetes 17 y 18 (terminados). Si tocas `prisma/schema.prisma` y otro paquete hizo merge antes, actualiza tu rama con `main` y regenera tu migración con fecha posterior.

## Notas de negocio
Pendiente señalado por el coordinador antes de abrir retail (2026-12-22).
