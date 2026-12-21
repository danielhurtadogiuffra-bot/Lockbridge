# [Fase 4 · 22] Conciliación bancaria automática

## Objetivo
Que backoffice cargue los extractos de las cuentas de los fondos y el sistema proponga a qué aporte, abono o cuota corresponde cada movimiento.

## Mockup de referencia
`docs/mockup/Backoffice.dc.html`: "Conciliación bancaria" (sugerencia del sistema y estado).

## Alcance
- `src/app/(backoffice)/backoffice/conciliacion/**`
- `src/server/conciliacion/**`, `src/lib/conciliacion/**`
- `src/integrations/banco/**` solo los lectores de extracto (Excel o CSV de Interbank PEN y USD)
- `prisma/schema.prisma`: en `MovimientoBancario`, vínculo opcional a `Aporte`, `Abono` o `CuotaProyecto` y estado de conciliación. Una migración.
- `tests/conciliacion/**`

## Fuera de alcance
Contabilidad general.

## Criterios de aceptación
- [ ] Cargar extracto sin duplicar movimientos ya cargados
- [ ] Sugerencias por monto, moneda, fecha y referencia, con nivel de confianza
- [ ] Confirmar, corregir o marcar como gasto bancario; todo auditado
- [ ] Pendientes por fondo y cuenta
- [ ] Textos según `docs/marca/voz-y-arquetipo.md`, solo tokens de marca, foco visible y móvil sin romper la página
- [ ] Toda acción que cambia datos queda en `AuditLog`
- [ ] Pasan `pnpm typecheck`, `pnpm lint`, `pnpm test` y `pnpm build`

## Dependencias
Paquetes 12, 15, 20 (y Fase 1). Si tocas `prisma/schema.prisma` y otro paquete hizo merge antes, actualiza tu rama con `main` y regenera tu migración con fecha posterior.

## Notas de negocio
Movimientos del CF mensual actual como referencia de formato, con datos ficticios.
