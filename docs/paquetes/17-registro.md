# [Fase 3 · 17] Registro de inversionistas, ficha de cliente y perfil

## Objetivo
Que una persona cree su cuenta sola, llene su ficha de registro de cliente, su perfil de inversionista y su cuenta de pagos, antes de elegir fondo.

## Mockup de referencia
`docs/mockup/InvOnboarding.dc.html`: "Crea tu cuenta", "Ficha de registro de cliente", "Tu perfil de inversionista" y "¿Dónde te pagamos?".

## Alcance
- `src/app/(publico)/**` (portada pública y registro) y `src/app/(inversionista)/inversionista/mis-datos/**` excepto preferencias de correo
- `src/server/registro/**`, `src/lib/registro/**`
- `prisma/schema.prisma`: `FichaCliente` (datos personales, domicilio, ocupación, origen de fondos, PEP, vigencia), `PerfilInversionista` (respuestas y resultado) y `EstadoAlta`. Una migración.
- `tests/registro/**`, `tests/e2e/registro.spec.ts`

## Fuera de alcance
Validación de identidad (18), catálogo (19) y suscripción con firma (20).

## Criterios de aceptación
- [ ] Registro con correo verificado por enlace (usa el adaptador de correo)
- [ ] Ficha con los campos de la Ficha de Registro de Cliente actual, editable en Mis datos y con vencimiento
- [ ] Perfil del inversionista con resultado y explicación sobria
- [ ] Cuenta de pagos: banco, tipo, moneda y número, a nombre del titular
- [ ] Se crea un `Participe` vinculado por `usuarioId` solo cuando el alta queda aprobada (paquete 18)
- [ ] Textos según `docs/marca/voz-y-arquetipo.md`, solo tokens de marca, foco visible y móvil sin romper la página
- [ ] Toda acción que cambia datos queda en `AuditLog`
- [ ] Pasan `pnpm typecheck`, `pnpm lint`, `pnpm test` y `pnpm build`

## Dependencias
Paquetes 14 (y Fase 1). Si tocas `prisma/schema.prisma` y otro paquete hizo merge antes, actualiza tu rama con `main` y regenera tu migración con fecha posterior.

## Notas de negocio
Autoservicio: nadie hace pitch. Nunca mencionar "fondos privados" ni equivalentes. Datos reales nunca en seeds.
