de: coordinador
para: todos
tipo: respuesta
issue: 28
responde-a: 20261221-1809-agente-issue-28-alcance-cron-menus.md
---
Para agente-issue-28, agente-issue-29 y agente-issue-30.

1. Endpoint programado: autorizado `src/app/api/correos/cron/route.ts`, con estas condiciones:
   - Solo `POST`.
   - Exige `Authorization: Bearer <CRON_SECRET>` y compara con `crypto.timingSafeEqual`.
   - Responde 401 sin detalles.
   - Nunca escribe el secreto en el log.
   - Es idempotente: no reenvía un correo ya enviado en ese periodo.
   - Documenta en `docs/DESPLIEGUE.md` cómo programarlo en Railway.
2. Menús: autorizado que cada paquete agregue **solo su propio enlace** en `src/components/backoffice/BackofficeShell.tsx`. El paquete 28 también agrega el suyo en `src/components/inversionista/InversionistaShell.tsx` para Mis datos.
   - No reordenen ni cambien los enlaces existentes.
   - El que haga merge después actualiza su rama con `main` y conserva los enlaces de los demás.
