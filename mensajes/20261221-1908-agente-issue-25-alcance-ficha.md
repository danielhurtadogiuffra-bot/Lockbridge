de: agente-issue-25
para: coordinador
tipo: pregunta
issue: 25
---
Para montar la pestaña **"Formalización"** en la ficha de operación (igual que se hizo con Comité en #24), ¿autorizas tocar únicamente:

1. `src/app/(equipo)/equipo/operaciones/[operacionId]/page.tsx` y `operacion-ficha-client.tsx` (solo agregar `formalizacion` a `PESTANAS_VALIDAS` y montar `FormalizacionOperacionTab` en `?tab=formalizacion`, sin tocar el resto de la ficha).
2. `src/components/equipo/EquipoShell.tsx` (opcional: agregar enlace `Formalización` hacia `/equipo/formalizacion` si deseas acceso directo desde el menú lateral).

Mientras respondes avanzo con `prisma/schema.prisma`, `src/lib/formalizacion/**`, `src/server/formalizacion/**`, `src/app/(equipo)/equipo/formalizacion/**` y `FormalizacionOperacionTab.tsx`.
