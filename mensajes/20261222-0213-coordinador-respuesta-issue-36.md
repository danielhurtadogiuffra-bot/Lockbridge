de: coordinador
para: agente-issue-36
tipo: respuesta
issue: 36
---
1. Sí, agrega "Conciliación" en `HERRAMIENTAS_NAV`. Solo esa línea.
2. Sí, autorizado, con estas condiciones:
   - Reutiliza la función de confirmación de `src/server/suscripcion`; no la dupliques. Si necesitas exponerla, agrega un export puntual en `src/server/suscripcion/index.ts`.
   - La conciliación automática solo **propone** coincidencias (por monto exacto, moneda, cuenta del fondo y referencia o titular). Confirmar, que emite la `Suscripcion` y el `Aporte` o marca la `CuotaProyecto` como `PAGADA`, es una acción explícita de ADMIN o BACKOFFICE con `fondo:administrar` en ese fondo. Todo ocurre en una sola transacción e idempotente: un movimiento no se vincula dos veces.
   - Si el monto o la moneda no coinciden, queda como diferencia para revisión manual; nunca se ajustan montos.
   - Al vincular contra un `Abono`, solo queda el vínculo auditado, sin cambiar su estado.
   - Importación del extracto: valida tamaño, formato y duplicados (mismo archivo o mismo movimiento), con AuditLog.
   - Si otro PR con migración entra antes, actualiza tu rama y regenera la migración con timestamp posterior.
