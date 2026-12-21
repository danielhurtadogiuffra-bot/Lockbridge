# [Fase 1 · 6] One Sheet mensual generado desde datos

## Objetivo
Generar el reporte mensual de cada fondo (One Sheet) desde la plataforma, verlo en el portal y descargarlo en PDF, en lugar de armarlo a mano en PowerPoint.

## Mockup de referencia
`docs/mockup/InvPortal.dc.html`, vista One Sheet: cabecera navy con logo bicolor, mes y fondo; resumen ejecutivo; gráfico de ventas o cobranzas; tabla de ejecución; indicadores de avance; indicadores de rentabilidad (rendimiento, TIR, LTV) y composición del fondo por inversión (torta con % y monto).

## Alcance
- `prisma/schema.prisma`: **solo** la sección `// === One Sheet ===` (por ejemplo `ReporteMensual`: fondo, mes, resumen, indicadores en JSON validado, estado borrador o publicado, publicado por) y su migración
- `src/lib/onesheet/**`, `src/server/onesheet/**`
- `src/app/(inversionista)/inversionista/one-sheet/**` y `src/app/(backoffice)/backoffice/one-sheet/**` (editar borrador, publicar)
- `src/components/onesheet/**` (gráficos propios del reporte, reutilizables en PDF)
- `tests/onesheet/**`

## Fuera de alcance
Envío por correo (fase 2).

## Criterios de aceptación
- [ ] Indicadores calculados desde datos (composición, rendimiento, abonos del mes) y campos editables solo para el texto y los indicadores de avance del proyecto
- [ ] Flujo borrador → publicado; el inversionista solo ve los publicados de sus fondos
- [ ] PDF descargable con la misma apariencia (por ejemplo impresión con Playwright o `@react-pdf/renderer`, justificado)
- [ ] Publicar queda en `AuditLog`
- [ ] Pasan `pnpm typecheck`, `pnpm lint`, `pnpm test` y `pnpm build`

## Dependencias
Paquete 2. Paralelo con 3, 4, 5 y 7. Toca `prisma/schema.prisma` (ver nota del paquete 4).
