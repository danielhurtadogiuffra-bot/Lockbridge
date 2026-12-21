# [Fase 2 · 16] Cierre mensual: valor cuota y flujo real contra proyectado

## Objetivo
Que backoffice cierre cada mes por fondo: calcula el valor cuota, registra el flujo real contra el proyectado y deja listo el One Sheet.

## Mockup de referencia
`docs/mockup/Backoffice.dc.html`: "Valor cuota del fondo" y "Flujo neto mensual, real contra proyectado".

## Alcance
- `src/app/(backoffice)/backoffice/cierre/**`
- `src/server/cierre/**`, `src/lib/cierre/**`
- `prisma/schema.prisma`: `CierreMensual` (fondo, mes, patrimonio neto, cuotas, valor cuota, estado) y `FlujoMensual` (real y proyectado). Una migración.
- `tests/cierre/**`

## Fuera de alcance
Generación del One Sheet (paquete 6, se llama desde aquí). Contabilidad completa del fondo.

## Criterios de aceptación
- [ ] Valor cuota = patrimonio neto ÷ número de cuotas, al cierre de cada mes, con variación mensual
- [ ] Un cierre aprobado no se edita; corregir crea un ajuste auditado
- [ ] Gráfico de flujo real contra proyectado con comentario del mes
- [ ] Botón para generar el One Sheet del mes con los datos del cierre
- [ ] Textos según `docs/marca/voz-y-arquetipo.md`, solo tokens de marca, foco visible y móvil sin romper la página
- [ ] Toda acción que cambia datos queda en `AuditLog`
- [ ] Pasan `pnpm typecheck`, `pnpm lint`, `pnpm test` y `pnpm build`

## Dependencias
Fase 1 terminada. Si tocas `prisma/schema.prisma` y otro paquete hizo merge antes, actualiza tu rama con `main` y regenera tu migración con fecha posterior.

## Notas de negocio
Montos en `Decimal`, moneda del fondo.
