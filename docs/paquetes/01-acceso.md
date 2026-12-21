# [Fase 1 · 1] Inicio de sesión, segundo factor y roles por fondo

## Objetivo
Que cada persona entre con correo y contraseña más un segundo factor, y que solo vea los portales y fondos que su rol permite.

## Mockup de referencia
No hay pantalla de login en el mockup: usa la cabecera y los campos de `docs/mockup/InvOnboarding.dc.html` (estilo de campos, botones y foco). Una tarjeta centrada sobre fondo `bg`, logo color arriba.

## Alcance
- `src/server/auth/**`, `src/app/(auth)/**` (ingresar, segundo factor, recuperar contraseña, salir)
- `src/middleware.ts` (protección de rutas por portal)
- `prisma/schema.prisma`: **solo** la sección `// === Acceso ===` al final del archivo (modelos de usuario, sesión, cuenta, verificación y `AsignacionFondo`) y su migración
- `src/lib/acceso/**` (permisos: `puede(usuario, accion, fondoId)`)
- `tests/acceso/**`, `tests/e2e/acceso.spec.ts`
- `.env.example` (solo variables nuevas de autenticación)

## Fuera de alcance
Modelos de fondos y partícipes (paquete 2), invitaciones por correo reales (se simula el envío en consola).

## Criterios de aceptación
- [ ] Autenticación con Better Auth (o Auth.js si justificas por qué) con su plugin de dos factores TOTP; verifica en su documentación actual la versión compatible con Next.js 16
- [ ] Roles: `ADMIN`, `BACKOFFICE`, `INVERSIONES`, `COMITE`, `INVERSIONISTA`
- [ ] `AsignacionFondo(usuarioId, fondoId, rol)` con `fondoId` como texto por ahora; la relación con `Fondo` se agrega cuando el paquete 2 esté en `main`
- [ ] Segundo factor obligatorio para todos los roles internos; opcional para `INVERSIONISTA`
- [ ] `/inversionista` solo para `INVERSIONISTA`; `/equipo` para `INVERSIONES` y `COMITE`; `/backoffice` para `BACKOFFICE` y `ADMIN`; sin sesión redirige a ingresar
- [ ] Cada ingreso, salida y fallo de segundo factor queda en `AuditLog`
- [ ] Usuarios ficticios de prueba por rol en el seed (correos `@ejemplo.pe`), contraseñas solo en `.env.example` como valores de desarrollo
- [ ] Pruebas de `puede()` y un flujo Playwright de ingreso con segundo factor
- [ ] Pasan `pnpm typecheck`, `pnpm lint`, `pnpm test` y `pnpm build`

## Dependencias
Paquete 0. Corre en paralelo con el paquete 2: los dos tocan `prisma/schema.prisma` en secciones distintas. El segundo en hacer merge actualiza su rama con `main` y regenera su migración.
