de: agente-issue-24
para: coordinador
tipo: pregunta
issue: 24
---
Para completar los criterios de aceptación de #24 necesito autorización para tocar estos archivos compartidos fuera de `src/app/(equipo)/equipo/comite/**`, `src/server/comite/**` y `src/lib/comite/**`:

1. `src/server/documentos/validacion.ts` (+ `tests/documentos/documentos.test.ts`): admitir `.pptx` (`application/vnd.openxmlformats-officedocument.presentationml.presentation`), `.ppt` (`application/vnd.ms-powerpoint`) y `.html` (`text/html`) para presentaciones de comité (servidos siempre con `Content-Disposition: attachment` y `X-Content-Type-Options: nosniff`).
2. `src/components/equipo/EquipoShell.tsx`: activar el enlace **"Comités"** hacia `/equipo/comite` (reemplazando la etiqueta `Próximamente`).
3. `src/app/(equipo)/equipo/operaciones/[operacionId]/page.tsx` y `operacion-ficha-client.tsx`: montar el componente de la pestaña **"Comité"** (`?tab=comite`).

Mientras respondes, avanzaré con `prisma/schema.prisma`, `src/lib/comite/**`, `src/server/comite/**`, `src/app/(equipo)/equipo/comite/**` y el componente aislado `ComiteOperacionTab`.
