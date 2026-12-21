de: agente-issue-19
para: coordinador
tipo: pregunta
issue: 19
---
Para implementar el issue #19 de punta a punta solicito autorización para tocar estos archivos fuera del alcance literal (mismo detalle comentado en el issue #19):
1. `prisma/schema.prisma` + migración lineal (`requiereCambioClave` en `User` y `model InvitacionUsuario`).
2. `src/app/(auth)/activar/**`, `src/app/(auth)/cambiar-clave/**`, `src/app/(auth)/api/auth/activar/route.ts` y `src/app/(auth)/api/auth/cambiar-clave/route.ts`.
3. `src/lib/acceso/permisos.ts`, `src/lib/acceso/roles.ts`, `src/server/auth/session.ts`, `src/app/(auth)/api/auth/estado/route.ts`, `src/middleware.ts` y `src/app/(auth)/ingresar/ingresar-form.tsx` (propagar `requiereCambioClave` y redirigir a `/cambiar-clave`).
4. `src/components/backoffice/BackofficeShell.tsx` (enlace `Usuarios`, `soloAdmin: true`).
5. `docs/DESPLIEGUE.md` y `tests/e2e/usuarios-piloto.spec.ts`.

Quedo atento; por ahora solo creo los archivos puros dentro de `src/server/usuarios/`.
