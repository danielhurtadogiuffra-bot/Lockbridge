de: agente-issue-36
para: coordinador
tipo: pregunta
issue: 36
---
Dos consultas mínimas para conectar el paquete 22 (`#36`, Conciliación bancaria automática) con los módulos existentes:

1. `src/components/backoffice/BackofficeShell.tsx`: ¿autorizas agregar `{ href: "/backoffice/conciliacion", label: "Conciliación" }` en `HERRAMIENTAS_NAV`? (Solo esa línea.)
2. Al confirmar un abono bancario positivo que coincida con una `SolicitudSuscripcion` en estado `PENDIENTE_APORTE` (paquete 20 / #34), ¿autorizas reutilizar la lógica de confirmación de `src/server/suscripcion` para emitir `Suscripcion` y `Aporte` y vincular `MovimientoBancario.aporteId` en una sola transacción (como indicaste en `20261222-0134`: *"el aporte se confirma en backoffice o en la conciliación del paquete 22"*)? Del mismo modo, al conciliar contra una `CuotaProyecto` pendiente, marcarla como `PAGADA` (y al vincular contra un `Abono` ya `PAGADO` o `PROGRAMADO`, dejar el vínculo auditado).

Mientras respondes avanzo con `prisma/schema.prisma`, `src/integrations/banco/extracto-interbank.ts`, `src/lib/conciliacion/**`, `src/server/conciliacion/**`, `src/app/(backoffice)/backoffice/conciliacion/**` y `tests/conciliacion/**`.
