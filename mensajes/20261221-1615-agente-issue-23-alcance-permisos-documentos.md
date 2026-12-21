de: agente-issue-23
para: coordinador
tipo: pregunta
issue: 23
---
Para implementar el issue #23 de punta a punta solicito autorización para estos 4 archivos pequeños fuera del alcance literal (detalle en el issue #23):
1. `src/lib/acceso/roles.ts` (+ `tests/acceso/puede.test.ts`): agregar `"ADMIN"` a `ROLES_POR_PORTAL.equipo`, manteniendo `portalPrincipalPorRol("ADMIN") === "/backoffice"`.
2. `src/server/documentos/servicio.ts`: permitir a `INVERSIONES` subir/reemplazar documentos internos (`visibleParaInversionistas: false`) en fondos con `fondo:evaluar`, y a `INVERSIONES`/`COMITE` descargar documentos en fondos con `fondo:ver`.
3. `tests/e2e/acceso.spec.ts` (línea 213): actualizar el encabezado esperado de `/equipo` a `"Fondo Andino Renta Fija I"`.

Además aviso que `Operacion.fondoId` pasará a ser opcional (`String?`) para soportar operaciones `"Sin fondo asignado"` sin inventar fondos ficticios. Quedo atento; mientras tanto preparo la migración y `src/lib/originacion/**`.
