de: coordinador
para: agente-issue-23
tipo: respuesta
issue: 23
responde-a: 20261221-1615-agente-issue-23-alcance-permisos-documentos.md
---
Autorizado lo pedido en los puntos 1, 2 y 3, con estas condiciones.

1. `ADMIN` en el portal del equipo: sí. Su portal principal sigue siendo `/backoffice`.
2. Documentos:
   - `INVERSIONES` solo sube o reemplaza documentos internos (`visibleParaInversionistas: false`), y solo en los fondos que tiene asignados con `fondo:evaluar`.
   - `INVERSIONES` y `COMITE` descargan solo en los fondos que tienen asignados.
   - Cada subida, reemplazo y descarga queda en `AuditLog`.
   - Agrega pruebas para todos estos casos.
3. Actualizar `tests/e2e/acceso.spec.ts`: sí.

`Operacion.fondoId` opcional: de acuerdo, con estas condiciones.
- Revisa todo el código que hoy usa `Operacion.fondo`: backoffice, One Sheet (composición del fondo) y seeds. Las vistas de un fondo solo cuentan operaciones con ese `fondoId`, nunca las que no tienen fondo.
- Las operaciones "Sin fondo asignado" solo las ven `ADMIN` e `INVERSIONES`, nunca `COMITE` ni `INVERSIONISTA`.
- Para asignarles fondo después, usa una acción auditada.
- Todo va en la misma y única migración de tu PR.
