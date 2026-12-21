# [Fase 4 · 23] Memoria anual y reportes del fondo

## Objetivo
Que el sistema arme el borrador de la memoria anual y los reportes del fondo con los datos del año, para que el equipo los revise y publique.

## Mockup de referencia
`docs/mockup/Backoffice.dc.html`: "Memoria anual 2026" (secciones y fuentes) y "Reportes y valor cuota".

## Alcance
- `src/app/(backoffice)/backoffice/reportes/**`
- `src/server/reportes/**`, `src/lib/reportes/**` (generación DOCX y XLSX)
- `tests/reportes/**`

## Fuera de alcance
Formatos regulatorios de la SMV: quedan pendientes hasta la opinión legal; dejar la estructura para agregarlos.

## Criterios de aceptación
- [ ] Borrador de memoria con las secciones del mockup y la fuente de cada una
- [ ] Exportables: registro de partícipes, valor cuota y cuotas, pagos del año, resultado operativo
- [ ] Publicar en Documentos de cada partícipe del fondo
- [ ] Textos según `docs/marca/voz-y-arquetipo.md`, solo tokens de marca, foco visible y móvil sin romper la página
- [ ] Toda acción que cambia datos queda en `AuditLog`
- [ ] Pasan `pnpm typecheck`, `pnpm lint`, `pnpm test` y `pnpm build`

## Dependencias
Paquetes 12, 16 (y Fase 1). Si tocas `prisma/schema.prisma` y otro paquete hizo merge antes, actualiza tu rama con `main` y regenera tu migración con fecha posterior.

## Notas de negocio
Sin datos reales en pruebas.
