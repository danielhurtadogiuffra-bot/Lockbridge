# [Fase 1 · 2] Modelo de datos de fondos, partícipes y cuotas

## Objetivo
Tener en la base de datos todo lo necesario para mostrar Mi cartera, el backoffice y el One Sheet: fondos, partícipes, cuotas, aportes, valor cuota, abonos y movimientos bancarios, con datos ficticios.

## Mockup de referencia
`docs/mockup/Backoffice.dc.html` (fondos, partícipes, movimientos) e `InvPortal.dc.html` (Mi cartera: valor, aportado, utilidad generada cobrada y devengada, próximo pago, composición por fondo y por tipo de renta, valor mensual).

## Alcance
- `prisma/schema.prisma`: **solo** la sección `// === Fondos ===` (antes de `// === Acceso ===` si ya existe) y su migración
- `prisma/seed.ts` y `src/lib/fondos/**` (cálculos de dominio puros)
- `src/server/fondos/**` (consultas tipadas)
- `tests/fondos/**`
- `package.json`: solo el script `db:seed`

## Fuera de alcance
Pantallas (paquetes 4 y 5), importación desde Excel (paquete 3), originación y comité (fase 2).

## Modelos mínimos
- `Fondo`: nombre, código, moneda (`PEN` | `USD`), tipo de renta (`FIJA` | `VARIABLE`), estado, fecha de inicio, plazo en meses, tasa objetivo
- `CuentaBancariaFondo`: banco, moneda, número enmascarado
- `Operacion` (mínima, se amplía en fase 2): fondo, nombre, tipo (`PRESTAMO` | `TITULIZACION_VARIABLE_CASCADA` | `TITULIZACION_VARIABLE_PURA` | `TITULIZACION_FIJA`), monto, moneda, estado
- `Participe`: tipo de persona, nombre, documento enmascarado, correo; vínculo opcional con usuario
- `Suscripcion`: partícipe, fondo, fecha, monto comprometido, cuotas
- `Aporte`: suscripción, fecha, monto, cuotas emitidas, valor cuota usado
- `ValorCuota`: fondo, fecha, valor
- `Abono`: suscripción, fecha programada, fecha pagada, tipo (`INTERES` | `CAPITAL` | `DIVIDENDO`), monto, estado
- `MovimientoBancario`: cuenta, fecha, descripción, monto, moneda, conciliado con (aporte o abono, opcional)

## Criterios de aceptación
- [ ] Todos los montos `Decimal(18,2)` y valores cuota `Decimal(18,8)`, con moneda explícita
- [ ] Funciones puras en `src/lib/fondos`: valor actual de una suscripción, aportado, utilidad cobrada, utilidad devengada, próximo abono, composición de cartera por fondo y por tipo de renta, serie mensual de valor; con pruebas Vitest
- [ ] Seed ficticio: 5 fondos con nombres inventados (no usar nombres de fondos reales), 30 partícipes, 12 meses de valor cuota, abonos y movimientos coherentes
- [ ] Ningún dato real: documentos y cuentas enmascarados y ficticios
- [ ] Pasan `pnpm typecheck`, `pnpm lint`, `pnpm test` y `pnpm build`

## Dependencias
Paquete 0. Corre en paralelo con el paquete 1 (ver nota de `prisma/schema.prisma` en el issue del paquete 1).
