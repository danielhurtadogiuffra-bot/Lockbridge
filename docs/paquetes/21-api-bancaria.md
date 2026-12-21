# [Fase 4 · 21] Pagos por API bancaria

## Objetivo
Que la corrida de pagos aprobada se envíe al banco por API y se actualice sola con las confirmaciones.

## Mockup de referencia
`docs/mockup/Backoffice.dc.html`: "Corrida de pagos".

## Alcance
- `src/integrations/banco/**`: interfaz `ApiBancaria` con versión simulada y espacio para BBVA (API Pay o Dispersión) o Interbank
- `src/server/abonos/**` solo para enviar por API y recibir confirmaciones
- `tests/banco/**`

## Fuera de alcance
Elegir banco (lo decide Daniel).

## Criterios de aceptación
- [ ] Enviar la corrida por API cuando el fondo lo tenga activado; si no, sigue el archivo
- [ ] Confirmaciones del banco marcan cada abono pagado y disparan el correo de confirmación
- [ ] Reintentos idempotentes: un pago nunca se envía dos veces
- [ ] Credenciales solo en variables de entorno
- [ ] Textos según `docs/marca/voz-y-arquetipo.md`, solo tokens de marca, foco visible y móvil sin romper la página
- [ ] Toda acción que cambia datos queda en `AuditLog`
- [ ] Pasan `pnpm typecheck`, `pnpm lint`, `pnpm test` y `pnpm build`

## Dependencias
Paquetes 15 (y Fase 1). Si tocas `prisma/schema.prisma` y otro paquete hizo merge antes, actualiza tu rama con `main` y regenera tu migración con fecha posterior.

## Notas de negocio
Doble control se mantiene.
