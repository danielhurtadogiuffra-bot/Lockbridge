# [Fase 2 · 11] Formalización por tipo de operación y desembolso

## Objetivo
Que, tras la aprobación, el equipo complete el checklist de formalización que corresponde al tipo de operación y habilite el desembolso.

## Mockup de referencia
`docs/mockup/Originacion.dc.html`: pestaña Formalización (checklist por tipo, notaría, "Desembolso habilitado cuando todo esté firmado").

## Alcance
- `src/app/(equipo)/equipo/formalizacion/**` y la pestaña Formalización de la ficha de operación
- `src/server/formalizacion/**`, `src/lib/formalizacion/**` (plantillas de checklist por tipo)
- `prisma/schema.prisma`: `ItemFormalizacion` (documento o requisito, firmantes, vía, estado, documento adjunto) y `Desembolso` (fecha, monto, moneda, cuenta del fondo). Una migración.
- `tests/formalizacion/**`, `tests/e2e/formalizacion.spec.ts`

## Fuera de alcance
Firma electrónica real (el campo vía solo registra si fue notarial, electrónica o carga en plataforma). Supervisión posterior (paquete 12).

## Criterios de aceptación
- [ ] Checklist distinto por tipo, con los ítems del mockup: Préstamo (term sheet, mutuo, pagaré, hipoteca o garantía mobiliaria, fideicomiso de flujos si aplica, póliza endosada, vigencias de poder), Titulización variable con cascada, variable pura y fija tipo bono
- [ ] Cita de notaría con fecha y firmantes
- [ ] El desembolso solo se registra cuando todos los ítems están completos; al registrarlo la operación pasa a "En supervisión"
- [ ] Montos en `Decimal` con moneda
- [ ] Textos según `docs/marca/voz-y-arquetipo.md`, solo tokens de marca, foco visible y móvil sin romper la página
- [ ] Toda acción que cambia datos queda en `AuditLog`
- [ ] Pasan `pnpm typecheck`, `pnpm lint`, `pnpm test` y `pnpm build`

## Dependencias
Paquetes 10 (y Fase 1). Si tocas `prisma/schema.prisma` y otro paquete hizo merge antes, actualiza tu rama con `main` y regenera tu migración con fecha posterior.

## Notas de negocio
Requisitos de evaluación iguales para todos los tipos; el checklist de formalización cambia por tipo.
