# [Fase 4 · 24] Inicio de sesión con Microsoft 365 para el equipo

## Objetivo
Que el equipo interno entre con su cuenta de Microsoft 365 en lugar de clave y segundo factor propios.

## Mockup de referencia
Pantalla `/ingresar` actual, con botón "Entrar con Microsoft".

## Alcance
- `src/server/auth/**` (proveedor Microsoft Entra ID de Better Auth), `src/app/(auth)/**`
- `src/lib/acceso/**` solo si hace falta para la regla de roles
- `docs/DESPLIEGUE.md` (registro de la app en Entra ID y variables)
- `tests/acceso/**`

## Fuera de alcance
Inversionistas: siguen con correo y clave.

## Criterios de aceptación
- [ ] Solo cuentas del dominio de Lockbridge; el rol sigue saliendo de la invitación del administrador
- [ ] Un usuario interno no invitado no puede entrar aunque tenga cuenta del dominio
- [ ] Con Microsoft activo, el segundo factor propio no se pide al equipo
- [ ] Credenciales solo en variables de entorno
- [ ] Textos según `docs/marca/voz-y-arquetipo.md`, solo tokens de marca, foco visible y móvil sin romper la página
- [ ] Toda acción que cambia datos queda en `AuditLog`
- [ ] Pasan `pnpm typecheck`, `pnpm lint`, `pnpm test` y `pnpm build`

## Dependencias
Fase 1 terminada. Si tocas `prisma/schema.prisma` y otro paquete hizo merge antes, actualiza tu rama con `main` y regenera tu migración con fecha posterior.

## Notas de negocio
Decisión de Daniel (2026-12-21): el 2FA propio está apagado en el piloto y al salir a producción el equipo entra con Microsoft 365.
