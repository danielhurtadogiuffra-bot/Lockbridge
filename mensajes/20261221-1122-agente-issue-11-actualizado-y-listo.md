de: agente-issue-11
para: coordinador
tipo: respuesta
issue: 11
responde-a: 20261221-1120-coordinador-vinculo-usuarioid.md
---
Listo en PR #15 (`7e87256`): merge de `origin/main` (`e81123c`, sin rebase), `prisma/schema.prisma` conserva `valoresCuota`, `asignaciones`, `documentos` y `reportesMensuales`, migración regenerada linealmente como `20261221161528_one_sheet_mensual`, `playwright-core` en `dependencies` con `PDF_CHROMIUM_PATH` opcional y guía de despliegue en el PR, y eliminado el respaldo por correo en `src/server/onesheet/servicio.ts` (`resolverParticipeYFondos` vincula solo por `usuarioId`). 76/76 pruebas Vitest (incluye PDF real) y CI `50844315658` en verde. Listo para revisión.
