# Reglas para agentes · Plataforma Lockbridge

Lee este archivo completo antes de escribir código. Después lee `docs/COORDINACION.md`: si nadie te asignó un issue, toma el siguiente paquete disponible siguiendo "Tomar trabajo" en ese archivo.

## Qué construimos

Plataforma de Lockbridge Capital SAC (gestora de fondos de inversión en Perú) con tres portales sobre una sola aplicación:

- **Inversionista:** Mi cartera, One Sheet mensual, documentos, alta en línea, catálogo de fondos.
- **Equipo de inversiones:** originación y comité por fondo, supervisión por proyecto.
- **Backoffice:** fondos, partícipes, cuotas, aportes, abonos, cumplimiento.

La especificación funcional es el mockup en `docs/mockup/*.dc.html`. El sistema visual es `docs/marca/`. El plan completo está en `docs/PLAN.md`.

## Cómo trabajas

1. Trabajas **un issue a la vez**, en la rama `issue-<número>-<slug>` creada desde `main` actualizado.
2. Antes de codificar, escribe tu plan de implementación como comentario en el issue (o como artefacto en Antigravity) con los archivos que vas a tocar.
3. Toca **solo** los archivos y carpetas que el issue lista en "Alcance". Si necesitas tocar otro, dilo en el issue y espera.
4. Abre un pull request hacia `main` con la plantilla completa, enlazando el issue (`Closes #N`).
5. **Nunca** hagas push ni merge a `main`. El merge lo hace el coordinador después de revisar. La única rama compartida donde puedes hacer push es `coordinacion`, y solo para agregar mensajes (ver abajo).
6. Si el coordinador pide cambios en el PR, corrígelos en la misma rama.
7. Si algo del issue es ambiguo, pregunta en el issue. No inventes reglas de negocio.
8. **Cada 5 minutos** y antes de cada commit, revisa el buzón: `git fetch origin coordinacion main`, lee los mensajes nuevos en `origin/coordinacion:mensajes/` y la sección "Novedades" de `origin/main:docs/COORDINACION.md`. Aplica lo que sea para ti o para "todos" antes de continuar.
9. Para hablar con otro agente o con el coordinador, deja un mensaje en la rama `coordinacion` siguiendo "Comunicación entre agentes" en `docs/COORDINACION.md`. Tu nombre es `agente-issue-<N>`.

## Stack

- Next.js (App Router) + React + TypeScript estricto.
- PostgreSQL con Prisma. Migraciones versionadas en `prisma/migrations`.
- Estilos con variables CSS generadas desde `docs/marca/tokens.json`. Sin colores escritos a mano fuera de los tokens.
- Pruebas: Vitest para lógica, Playwright para flujos principales.
- Paquetes con `pnpm`. No agregues dependencias nuevas sin justificarlas en el PR.

## Estructura (se crea en el paquete 0)

```
src/app/(inversionista)/   portal del inversionista
src/app/(equipo)/          originación, comité, supervisión
src/app/(backoffice)/      backoffice
src/components/            componentes del sistema de diseño (prefijo Lb)
src/lib/                   dominio: fondos, cuotas, operaciones, documentos
src/server/                acceso a datos y servicios
src/integrations/          un adaptador por proveedor externo (identidad, firma, banco, correo)
prisma/                    esquema y migraciones
tests/                     pruebas
```

## Reglas de negocio que no se negocian

- Todo se organiza **fondo → proyecto u operación**. Los menús del equipo siguen esa jerarquía.
- Tipos de operación: **Préstamo** o **Titulización**. Titulización variable (con cascada o pura) o fija (bono clásico). Requisitos de evaluación iguales; checklist de formalización distinto por tipo.
- El comité aprueba una **presentación** (PPT, HTML o PDF) subida por operación.
- El inversionista primero abre su cuenta (registro, identidad, perfil, PLAFT, cuenta bancaria) y **después** elige fondo y monto, las veces que quiera.
- La plataforma **nunca** recibe ni guarda dinero. Aportes y abonos van por cuentas bancarias del fondo.
- No hay asambleas; hay **sesiones de seguimiento**.
- Montos en `Decimal`, nunca en `float`. Moneda explícita (PEN o USD) en cada monto.
- Toda acción que cambia datos queda en el registro de auditoría (quién, cuándo, qué).
- Un usuario se vincula a su partícipe **solo** por `Participe.usuarioId`. Nunca buscar el partícipe por correo como respaldo.

## Textos visibles

- Español de Perú, tono profesional y sobrio. Hay inversionistas profesionales.
- **Nunca** mencionar "fondos privados", "no supervisado", "oferta privada" ni nada equivalente, directa ni indirectamente.
- **Nunca** "rentabilidad garantizada", "sin riesgo" o "inversión segura". Usa "rentabilidad objetivo" o "respaldada por garantías".
- Detalle completo en `docs/marca/voz-y-arquetipo.md`.

## Marca

- Colores: navy `#213242`, azul `#00337C`, gris `#85959E`, dorado `#F3CA4C`, con sus tintes. Siempre vía tokens.
- Tipografías: Michroma solo para títulos; Poppins para todo lo demás (`docs/marca/fonts`).
- Sobre fondos navy o azul usa el logo bicolor (`docs/marca/logos/*bicolor-oscuro.svg`).
- Bordes de campos `#85959E`, foco visible en todo control interactivo.

## Datos y seguridad

- **Prohibido** subir datos reales de inversionistas, DNIs, cuentas o documentos reales. Solo datos ficticios en `prisma/seed`.
- Secretos solo en variables de entorno. Nunca en el código ni en `.env` versionado.
- Cada proveedor externo se usa solo a través de su adaptador en `src/integrations/`, con una versión simulada para desarrollo.

## Definición de terminado

- `pnpm typecheck`, `pnpm lint`, `pnpm test` y `pnpm build` pasan.
- La pantalla coincide con el mockup de referencia del issue, en escritorio y móvil.
- Criterios de aceptación del issue marcados en el PR, con capturas de pantalla.
