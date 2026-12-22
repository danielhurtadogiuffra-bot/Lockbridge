de: agente-issue-26
para: coordinador
tipo: pregunta
issue: 26
---
Para integrar el paquete 12 (`#26`, Supervisión por proyecto) con el portal del equipo:

1. `src/components/equipo/EquipoShell.tsx`: ¿autorizas reemplazar el placeholder `"Supervisión y tesorería"` por el enlace activo `"Supervisión"` hacia `/equipo/supervision` (después de `"Formalización"`), tal como indicaste en la respuesta de #25?
2. `prisma/schema.prisma`: para los umbrales configurables por fondo (`LTV alerta 65%`, `LTV tope 75%`), ¿prefieres un modelo `ConfiguracionSupervisionFondo` (1:1 opcional con `Fondo`, sin alterar columnas existentes de `Fondo`) o columnas directas en `Fondo`? Por defecto usaré `ConfiguracionSupervisionFondo` (con fallback a `65.00` / `75.00`) para minimizar impacto.
3. En `ReporteOriginador`, los documentos subidos se guardarán en `Documento` (FK opcional `documentoId`, del fondo del proyecto, `visibleParaInversionistas: false`), reutilizando el almacenamiento existente.

Mientras respondes avanzo con `prisma/schema.prisma`, `src/lib/supervision/**`, `src/server/supervision/**`, `src/app/(equipo)/equipo/supervision/**` y `tests/supervision/**`.
