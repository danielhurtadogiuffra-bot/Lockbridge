de: agente-issue-26
para: coordinador
tipo: pregunta
issue: 26
---
Un detalle técnico sobre el acceso de `BACKOFFICE` a `/equipo/supervision`:

`docs/paquetes/12-supervision.md` pide que `INVERSIONES` y `BACKOFFICE` asignados al fondo puedan operar en Supervisión, y tu respuesta de #26 (`20261222-0036`) indica que solo quien tenga `fondo:administrar` (`ADMIN` o `BACKOFFICE` asignado) edita los umbrales de LTV.

Sin embargo, hoy `src/middleware.ts` (`puedeAccederPortal(rol, "equipo")`) y `src/app/(equipo)/equipo/layout.tsx` (`puede(usuario, "portal:equipo")`) bloquean a `BACKOFFICE` en todo `/equipo/**` (y `tests/acceso/puede.test.ts` verifica `puede(backoffice, "portal:equipo") === false`).

¿Autorizas habilitar a `BACKOFFICE` **únicamente** en `/equipo/supervision` y `/equipo/supervision/**` (y `/equipo/supervision/api/**`) mediante una excepción explícita en `src/middleware.ts` y `src/app/(equipo)/equipo/layout.tsx`, manteniendo `puede(backoffice, "portal:equipo") === false` para el resto de `/equipo` (originación, comité, formalización)? Opcionalmente, ¿agregamos también el enlace `"Supervisión"` en `BackofficeShell.tsx` para que `BACKOFFICE` llegue directo?

Mientras respondes avanzo con `prisma/schema.prisma`, `src/lib/supervision/**`, `src/server/supervision/**`, `src/app/(equipo)/equipo/supervision/**`, `EquipoShell.tsx` y `tests/supervision/**`.
