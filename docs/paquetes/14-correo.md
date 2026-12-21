# [Fase 2 · 14] Correos automáticos a partícipes y equipo

## Objetivo
Que la plataforma envíe sus correos por un proveedor de correo transaccional, con plantillas de marca, registro de envío y preferencias del partícipe.

## Mockup de referencia
`docs/mockup/Backoffice.dc.html`: "Correos automáticos a partícipes" con vista previa, último envío y apertura.

## Alcance
- `src/integrations/correo/**`: interfaz `ProveedorCorreo`, versión simulada (guarda en base y muestra en pantalla) y una implementación con Resend activada por `CORREO_PROVEEDOR=resend` y `RESEND_API_KEY`
- `src/server/correo/**`, `src/lib/correo/**` (plantillas HTML con marca)
- `src/app/(backoffice)/backoffice/correos/**`
- `src/app/(inversionista)/inversionista/mis-datos/**` solo la sección de preferencias de correo
- `src/server/usuarios/**` solo para enviar la invitación por correo además del enlace copiable
- `prisma/schema.prisma`: `EnvioCorreo` (plantilla, destinatario, estado, enviado, abierto) y `PreferenciaCorreo`. Una migración.
- `docs/DESPLIEGUE.md` (variables de correo), `tests/correo/**`

## Fuera de alcance
Envío masivo de marketing. Contenido del One Sheet (ya existe en el paquete 6).

## Criterios de aceptación
- [ ] Plantillas: One Sheet mensual (día 5), aviso de próximo abono (3 días antes), confirmación de abono, invitación a entrar (60 días sin ingresar), hecho relevante, sesión de seguimiento (10 días antes), actualizar datos (30 días antes de vencer la ficha), invitación de usuario
- [ ] Todos invitan a entrar al portal y no incluyen montos sensibles más allá de lo del mockup
- [ ] El partícipe elige qué correos recibir, salvo los obligatorios
- [ ] Sin `CORREO_PROVEEDOR`, todo funciona con el simulado; nunca se envía correo real en pruebas
- [ ] Tareas programadas en un endpoint protegido por `CRON_SECRET` para que Railway las llame
- [ ] Textos según `docs/marca/voz-y-arquetipo.md`, solo tokens de marca, foco visible y móvil sin romper la página
- [ ] Toda acción que cambia datos queda en `AuditLog`
- [ ] Pasan `pnpm typecheck`, `pnpm lint`, `pnpm test` y `pnpm build`

## Dependencias
Fase 1 terminada. Si tocas `prisma/schema.prisma` y otro paquete hizo merge antes, actualiza tu rama con `main` y regenera tu migración con fecha posterior.

## Notas de negocio
Nunca "rentabilidad garantizada". Sesiones de seguimiento, no asambleas. El proveedor final (SES, Postmark o Resend) aún no está decidido: todo pasa por el adaptador.
