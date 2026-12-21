# [Fase 2 · 9] Originación por fondo: operaciones, solicitud de información y evaluación

## Objetivo
Que el equipo de inversiones gestione cada operación dentro de su fondo: la crea, registra al originador, pide y revisa la información de la empresa y sube su evaluación.

## Mockup de referencia
`docs/mockup/Originacion.dc.html`: navegación por fondo, "Resumen del fondo", "Operaciones del fondo", ficha de operación (pestañas Resumen, Solicitud de información y Evaluación), "Bandeja de revisión" y "+ Nueva operación".

## Alcance
- `src/app/(equipo)/equipo/**` **excepto** `comite/`, `formalizacion/` y `supervision/`
- `src/components/equipo/**` (layout del portal del equipo: sidebar con Originación, Supervisión y tesorería, selector de fondo)
- `src/server/originacion/**`, `src/lib/originacion/**`
- `prisma/schema.prisma`: modelos `Originador` (razón social, RUC, contacto) e `ItemSolicitud` (bloque, ítem, solicitado, entregado, revisor, estado, documento), y en `Operacion` los campos `originadorId`, `etapa`, `responsableId`, `proximaAccion` y métricas de evaluación (TIR, VAN, LTV, cobertura, preventa mínima, rating interno, todas opcionales). Una migración.
- `tests/originacion/**`, `tests/e2e/originacion.spec.ts`

## Fuera de alcance
Comité y votación (paquete 10), formalización (11), supervisión (12) y el acceso de la empresa para subir documentos (paquete 13). Por ahora el equipo sube los archivos en nombre de la empresa.

## Criterios de aceptación
- [ ] Navegación fondo → operaciones: la lista del fondo queda visible para saltar entre operaciones (Daniel no quiere vista por etapas)
- [ ] Crear operación con tipo Préstamo o Titulización (variable con cascada, variable pura, fija tipo bono), monto con moneda, originador y responsable
- [ ] Operaciones sin fondo destino se ven como "Sin fondo asignado"
- [ ] Solicitud de información: mismo checklist para todos los tipos, por bloques (empresa y proyecto), con estado por ítem y documento adjunto usando `src/server/documentos`
- [ ] Evaluación: métricas, archivos de evaluación y botón "Enviar a comité" que deja la operación en etapa Comité
- [ ] Bandeja de revisión: lo pendiente en todos los fondos asignados, ordenado por antigüedad
- [ ] `INVERSIONES` solo ve y edita fondos asignados; `COMITE` solo lectura; `ADMIN` todo
- [ ] Textos según `docs/marca/voz-y-arquetipo.md`, solo tokens de marca, foco visible y móvil sin romper la página
- [ ] Toda acción que cambia datos queda en `AuditLog`
- [ ] Pasan `pnpm typecheck`, `pnpm lint`, `pnpm test` y `pnpm build`

## Dependencias
Fase 1 terminada. Si tocas `prisma/schema.prisma` y otro paquete hizo merge antes, actualiza tu rama con `main` y regenera tu migración con fecha posterior.

## Notas de negocio
Lockbridge no hace factoring. Tipos de operación y reglas en `AGENTS.md`.
