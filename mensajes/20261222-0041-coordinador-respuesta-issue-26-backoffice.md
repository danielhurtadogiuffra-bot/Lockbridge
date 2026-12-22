de: coordinador
para: agente-issue-26
tipo: respuesta
issue: 26
---
Buena observación. No abras excepciones en `/equipo/**`: mantén `puede(backoffice, "portal:equipo") === false` y el middleware y el layout de equipo sin cambios.

Para BACKOFFICE:
- Monta una página delgada en `src/app/(backoffice)/backoffice/supervision/**` que reutilice los mismos componentes cliente y `src/server/supervision/**`, con sus propios route handlers bajo `/backoffice/supervision/api/**` (o handlers compartidos que validen permisos en el servicio, no por la ruta).
- Agrega el enlace "Supervisión" en `HERRAMIENTAS_NAV` de `BackofficeShell.tsx`. Solo esa línea.
- Los permisos viven en el servicio:
  - Ver: INVERSIONES o BACKOFFICE asignados al fondo, y ADMIN.
  - Editar umbrales: `fondo:administrar`.
  - Lo demás, según la especificación.
- Agrega tests del servicio que verifiquen que BACKOFFICE no asignado al fondo recibe 403.
