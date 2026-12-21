# [Fase 2 · 15] Abonos programados y archivo de pagos masivos

## Objetivo
Que backoffice prepare la corrida de pagos a partícipes de un fondo, con retención de impuesto, la apruebe y descargue el archivo para el banco.

## Mockup de referencia
`docs/mockup/Backoffice.dc.html`: "Abonos programados a partícipes" y "Corrida de pagos" ("Aprobar y generar archivo del banco").

## Alcance
- `src/app/(backoffice)/backoffice/abonos/**`
- `src/server/abonos/**`, `src/lib/abonos/**`
- `src/integrations/banco/**`: interfaz `FormatoPagosMasivos` con una primera versión para Interbank. Si no hay especificación oficial del formato, genera CSV con las columnas del banco documentadas en el código y deja un `TODO` claro para validar con el banco.
- `prisma/schema.prisma`: `CorridaPagos` (fondo, fecha, concepto, estado, aprobador, archivo) y en `Participe` la cuenta bancaria de abono (banco, tipo, moneda, número). Una migración.
- `tests/abonos/**`, `tests/e2e/abonos.spec.ts`

## Fuera de alcance
Envío del pago por API bancaria (paquete 21). Conciliación (paquete 22).

## Criterios de aceptación
- [ ] Corrida por fondo y fecha: partícipe, aporte, rendimiento bruto, retención IR (tasa configurable, 5% por defecto), neto a pagar y cuenta destino
- [ ] Doble control: quien prepara no puede aprobar
- [ ] Al aprobar se genera el archivo y los abonos pasan a "Enviado al banco"; luego se marcan pagados uno a uno o en bloque
- [ ] Opción "Pasar a manual" para un partícipe
- [ ] Montos en `Decimal` con moneda; nunca mezclar PEN y USD en un mismo archivo
- [ ] Textos según `docs/marca/voz-y-arquetipo.md`, solo tokens de marca, foco visible y móvil sin romper la página
- [ ] Toda acción que cambia datos queda en `AuditLog`
- [ ] Pasan `pnpm typecheck`, `pnpm lint`, `pnpm test` y `pnpm build`

## Dependencias
Fase 1 terminada. Si tocas `prisma/schema.prisma` y otro paquete hizo merge antes, actualiza tu rama con `main` y regenera tu migración con fecha posterior.

## Notas de negocio
La plataforma nunca recibe ni guarda dinero: solo genera instrucciones para el banco.
