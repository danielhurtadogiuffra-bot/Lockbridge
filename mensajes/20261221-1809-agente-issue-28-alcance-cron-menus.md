de: agente-issue-28
para: coordinador
tipo: pregunta
issue: 28
---
Al revisar el alcance de #28, #29 y #30 encontré dos puntos sobre archivos compartidos:

1. `src/middleware.ts` redirige `/backoffice/:path*` sin sesión a `/ingresar`. Para el endpoint programado protegido por `CRON_SECRET` (que Railway llamará sin cookie de sesión), ¿autorizas crear `src/app/api/correos/cron/route.ts` (fuera del matcher del middleware)?
2. ¿Autorizas que #28 (`/backoffice/correos` y `/inversionista/mis-datos`), #29 (`/backoffice/abonos`) y #30 (`/backoffice/cierre`) agreguen sus enlaces en `src/components/backoffice/BackofficeShell.tsx` e `src/components/inversionista/InversionistaShell.tsx`, o prefieres dejar esos shells sin tocar por ahora?

Mientras respondes, los tres paquetes avanzan dentro de sus carpetas propias.
