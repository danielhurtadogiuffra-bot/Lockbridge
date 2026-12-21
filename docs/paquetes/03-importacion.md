# [Fase 1 · 3] Importación del tracker de cuotas desde Excel

## Objetivo
Que backoffice cargue el Excel actual de cuotas de participación, vea una vista previa con errores y confirme la carga de partícipes, suscripciones, aportes y valores cuota en una sola transacción.

## Mockup de referencia
`docs/mockup/Backoffice.dc.html` (estilo de tablas, alertas y botones). No hay pantalla específica: una página con subir archivo → vista previa con filas válidas y con error → confirmar.

## Alcance
- `src/server/importacion/**` (lector de Excel, mapeo de columnas, validación, carga transaccional)
- `src/app/(backoffice)/backoffice/importar/**`
- `tests/importacion/**` y `tests/fixtures/tracker-ficticio.xlsx` (generado con datos inventados)
- `package.json`: una sola dependencia para leer Excel (por ejemplo `exceljs`), justificada en el PR

## Fuera de alcance
Otras pantallas del backoffice (paquete 4). Cambios al esquema: si falta algo, pídelo en el buzón.

## Criterios de aceptación
- [ ] Mapeo de columnas configurable en un solo archivo (`src/server/importacion/mapeo.ts`), porque el Excel real puede variar; documenta las columnas esperadas en un comentario
- [ ] Vista previa: filas válidas, filas con error y motivo (fondo inexistente, monto no numérico, moneda faltante, partícipe duplicado)
- [ ] Confirmar carga todo o nada en una transacción; registro en `AuditLog` con conteos
- [ ] Reimportar el mismo archivo no duplica datos (clave natural por partícipe + fondo + fecha)
- [ ] Solo `BACKOFFICE` y `ADMIN` (usa `puede()` de `src/lib/acceso`)
- [ ] Ningún archivo real en el repositorio: el fixture es ficticio
- [ ] Pasan `pnpm typecheck`, `pnpm lint`, `pnpm test` y `pnpm build`

## Dependencias
Paquetes 1 y 2 (en `main`). Paralelo con 4, 5, 6 y 7.
