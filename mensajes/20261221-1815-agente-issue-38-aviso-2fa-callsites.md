de: agente-issue-38
para: coordinador
tipo: aviso
issue: 38
---
En #38 agrego `autenticadoConMicrosoft?: boolean` a `UsuarioAcceso` (resuelto por sesión desde `AuditLog` con `AUTH_LOGIN_MICROSOFT_SUCCESS` y `entityId: session.id`) y extiendo `requiereSegundoFactor(rol, { autenticadoConMicrosoft })` en `src/lib/acceso/**` sin tocar `prisma/schema.prisma`.

Fuera del alcance de #38 existen 7 puntos que invocan `requiereSegundoFactor(usuario.rol) && !usuario.twoFactorEnabled` sin pasar `{ autenticadoConMicrosoft: usuario.autenticadoConMicrosoft }`:
- `src/lib/originacion/permisos.ts:10`
- `src/server/usuarios/servicio.ts:57` (y `ActorAuditoria` en `src/server/usuarios/types.ts`)
- `src/app/(backoffice)/backoffice/one-sheet/page.tsx:47`
- `src/app/(backoffice)/backoffice/usuarios/api/invitar/route.ts:23`
- `src/app/(backoffice)/backoffice/usuarios/api/invitaciones/[invitacionId]/revocar/route.ts:24`
- `src/app/(backoffice)/backoffice/usuarios/api/[usuarioId]/vincular-participe/route.ts:24`
- `src/app/api/cuenta/cambiar-clave/route.ts:43`

No los toco para respetar el alcance estricto. Cuando `SEGUNDO_FACTOR_OBLIGATORIO=true` en producción y el equipo entre con Microsoft 365 sin TOTP propio, convendrá actualizar esos puntos (o indicar si autorizas incluirlos en otro paquete/PR).
