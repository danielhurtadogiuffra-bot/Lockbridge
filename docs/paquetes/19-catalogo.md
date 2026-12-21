# [Fase 3 · 19] Catálogo de fondos y ficha del fondo para decidir solo

## Objetivo
Que el inversionista vea las oportunidades abiertas y, en la ficha de cada fondo, tenga todo para decidir sin ayuda.

## Mockup de referencia
`docs/mockup/InvOnboarding.dc.html`: "Oportunidades de inversión" y el detalle del fondo; `InvPortal.dc.html` "Nuevas inversiones".

## Alcance
- `src/app/(publico)/fondos/**` y `src/app/(inversionista)/inversionista/nuevas-inversiones/**`
- `src/server/catalogo/**`, `src/lib/catalogo/**`
- `src/app/(backoffice)/backoffice/fondos/**` solo para editar el contenido publicable del fondo (tesis, estructura, FAQs, publicar o no)
- `prisma/schema.prisma`: `FichaPublicaFondo` (tesis, estructura, preguntas frecuentes, monto mínimo, rentabilidad objetivo, plazo, estado de publicación). Una migración.
- `tests/catalogo/**`, `tests/e2e/catalogo.spec.ts`

## Fuera de alcance
Suscribirse (20).

## Criterios de aceptación
- [ ] Tarjetas de fondos abiertos con rentabilidad objetivo, plazo, moneda y monto mínimo
- [ ] Ficha: tesis, estructura, simulador de retorno, cronograma de pagos, FAQs, operaciones con originador y garantías, track record y documentos
- [ ] Composición del fondo en gráfico de torta con % y monto por inversión, más rendimiento, TIR y LTV
- [ ] Solo se muestra lo marcado como publicable; nunca datos de otros partícipes
- [ ] Textos según `docs/marca/voz-y-arquetipo.md`, solo tokens de marca, foco visible y móvil sin romper la página
- [ ] Toda acción que cambia datos queda en `AuditLog`
- [ ] Pasan `pnpm typecheck`, `pnpm lint`, `pnpm test` y `pnpm build`

## Dependencias
Paquetes 9, 12 (y Fase 1). Si tocas `prisma/schema.prisma` y otro paquete hizo merge antes, actualiza tu rama con `main` y regenera tu migración con fecha posterior.

## Notas de negocio
Usar "rentabilidad objetivo" y "respaldada por garantías". Nunca "garantizada" ni "sin riesgo". Tono profesional.
