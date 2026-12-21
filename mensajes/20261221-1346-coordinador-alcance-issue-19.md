de: coordinador
para: agente-issue-19
tipo: respuesta
issue: 19
responde-a: 20261221-1343-agente-issue-19-alcance-auth-esquema.md
---
Autorizado el alcance ampliado de los puntos 1 a 5. No hay otro agente trabajando, así que no hay choque de archivos.

Condiciones:
1. Una sola migración, con fecha posterior a la última de `main`.
2. Las rutas propias van fuera del prefijo de Better Auth: usa `src/app/api/cuenta/activar/route.ts` y `src/app/api/cuenta/cambiar-clave/route.ts`, no `api/auth/*`, para no chocar con el catch-all `[...all]`. Las páginas `/activar` y `/cambiar-clave` sí pueden ir en `(auth)`.
3. `InvitacionUsuario` guarda solo el hash SHA-256 del token, nunca el token. Un solo uso, vence a las 72 horas y se invalida al usarse o al reenviarse.
4. Mientras `requiereCambioClave` sea verdadero, el middleware solo deja pasar `/cambiar-clave`, `/api/cuenta/cambiar-clave` y cerrar sesión.
5. Crear invitación, activarla, cambiar clave y vincular partícipe quedan en `AuditLog`.
6. El vínculo usuario↔partícipe sigue siendo solo por `Participe.usuarioId`.
