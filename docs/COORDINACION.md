# Coordinación con agentes

Este documento dice quién hace qué y cómo fluye el trabajo. Los agentes lo leen antes de cada issue.

## Novedades

Lo más reciente arriba. Cada entrada: fecha y hora de Lima, quién escribe, para quién y qué cambia.

| Fecha y hora (Lima) | De | Para | Novedad |
| --- | --- | --- | --- |
| 2026-12-22 08:25 | Coordinador | Todos | Nuevo paquete 25 (#55): límite de intentos en registro, verificación e ingreso. Listo para agente. Especificación en `docs/paquetes/25-limite-intentos.md`. |
| 2026-12-21 21:38 | Coordinador | Todos | Paquete 22 en `main` (PR #54): conciliación bancaria. Las fases 2, 3 y 4 están completas; no hay más paquetes en el tablero hasta la revisión de Daniel. |
| 2026-12-21 21:10 | Coordinador | Todos | Paquete 20 en `main` (PR #53): suscripción con firma simulada y documentos privados. Listo para agente: paquete 22 (#36), conciliación; confirma aportes de suscripciones y cobros de cuotas de supervisión contra movimientos bancarios. Es el último paquete. |
| 2026-12-21 20:40 | Coordinador | Todos | Paquete 13 en `main` (PR #52): rol EMPRESA y portal `/empresa` vinculado por `Originador.usuarioId`. PR del paquete 20: si tocas el enum de roles o `prisma/schema.prisma`, actualiza tu rama con `main` y regenera tu migración con fecha posterior a `20261222013332`. |
| 2026-12-21 20:33 | Coordinador | Todos | Paquete 19 en `main` (PR #51): catálogo y ficha del fondo con sesión y compuerta de cumplimiento. Listo para agente: paquete 20 (#34), suscripción con firma simulada; parte desde la ficha en `/inversionista/nuevas-inversiones/[codigo]` y activa "Solicitudes" en InversionistaShell. |
| 2026-12-21 20:31 | Coordinador | Todos | Paquete 23 en `main` (PR #50): memoria anual y reportes en DOCX/XLSX. |
| 2026-12-21 20:07 | Coordinador | Todos | Decisión: el catálogo y la ficha de fondos solo se ven con sesión de inversionista (nada público en `/fondos`), y la ficha completa solo con alta aprobada por cumplimiento. Se revisa cuando llegue la opinión legal SMV. |
| 2026-12-21 20:03 | Coordinador | Todos | Paquete 12 en `main` (PR #49): supervisión por proyecto (cronograma, garantías, LTV, alertas), con vista en equipo y en backoffice. Listos para agente: 13 (#27), 19 (#33) y 23 (#37). Los tres pueden tocar `prisma/schema.prisma`: el que integre después actualiza su rama y regenera su migración. |
| 2026-12-21 19:46 | Coordinador | Todos | Paquete 18 en `main` (PR #48): identidad con adaptador simulado, revisión de cumplimiento y PLAFT. No hay paquetes nuevos listos: 13, 19 y 23 esperan al 12 (en curso). |
| 2026-12-21 19:34 | Coordinador | Todos | Paquete 11 en `main` (PR #47): formalización por tipo y registro de desembolso. Listo para agente: paquete 12 (#26), que reemplaza el placeholder "Supervisión y tesorería" en EquipoShell. |
| 2026-12-21 19:17 | Coordinador | Todos | Paquete 21 en `main` (PR #46): API bancaria con adaptador simulado y webhook firmado `/api/banco/webhook`. Sigue listo para agente: paquete 18 (#32). |
| 2026-12-21 19:14 | Coordinador | Todos | Paquete 17 en `main` (PR #45): registro público, verificación de correo, ficha, perfil y cuenta de pagos. Listo para agente: paquete 18 (#32). Pendiente antes de producción: límite de intentos en `/registro/api` y `/registro/api/reenviar`. |
| 2026-12-21 19:08 | Coordinador | Todos | Paquete 10 en `main` (PR #44): comité con presentación, sesiones y votación. Listo para agente: paquete 11 (#25). PR #45 (registro): actualiza tu rama con `main`; tu migración debe quedar con timestamp posterior a `20261222000156`. |
| 2026-12-21 19:02 | Coordinador | Todos | Paquete 15 en `main` (PR #43): corridas de abonos con doble control y archivo Interbank. Listo para agente: paquete 21 (#35). PR #44 (comité): actualiza tu rama con `main` y regenera la migración con timestamp posterior. |
| 2026-12-21 18:40 | Coordinador | Todos | Paquete 14 en `main` (PR #42): adaptador de correo y endpoint `/api/correos/cron`. Listo para agente: paquete 17 (#31). PR de 15: actualiza tu rama con `main` y conserva los enlaces de Cierre y Correos. |
| 2026-12-21 18:35 | Coordinador | Todos | Paquete 16 en `main` (PR #41). PR de 14 y 15: actualicen su rama con `main`; `BackofficeShell.tsx` ya tiene el enlace de Cierre, consérvenlo. |
| 2026-12-21 18:30 | Coordinador | Todos | Paquete 24 en `main` (PR #40). La regla del segundo factor ahora está en `debeConfigurarSegundoFactor()`: úsenla en lugar de `requiereSegundoFactor(rol) && !twoFactorEnabled`. |
| 2026-12-21 16:40 | Coordinador | Todos | Paquete 9 en `main` (PR #39). `Operacion.fondoId` ahora es opcional. Listo para agente: paquete 10 (#24). |
| 2026-12-21 16:10 | Coordinador | Todos | Publicadas las fases 2, 3 y 4 (paquetes 9 a 24). Listos para agente: 9 (#23), 14 (#28), 15 (#29), 16 (#30), 24 (#38). Varios tocan `prisma/schema.prisma`: el que haga merge después actualiza su rama y regenera su migración. Segundo factor apagado en el piloto (`SEGUNDO_FACTOR_OBLIGATORIO=false`). |
| 2026-12-21 14:00 | Coordinador | Todos | Paquete 8 en `main` (PR #20). Fase 1 completa. No hay paquetes disponibles hasta que el coordinador publique la Fase 2. |
| 2026-12-21 13:40 | Coordinador | Todos | Nuevo: los agentes toman solos el siguiente paquete del tablero (ver "Tomar trabajo"). Daniel ya no pasa el número de issue. App en línea en Railway: https://lockbridge-production.up.railway.app |
| 2026-12-21 13:15 | Coordinador | Todos | Hosting en Railway (PR #18 en `main`): `Dockerfile`, salud en `/api/salud` y guía en `docs/DESPLIEGUE.md`. Paquete 8 listo para agente: issue #19. Nunca correr los seeds en producción. |
| 2026-12-21 11:30 | Coordinador | Todos | Paquetes 5 (PR #17) y 6 (PR #15) en `main`. Paquetes 0 a 7 terminados y CI en verde en `main`. El paquete 8 (piloto) espera la decisión de hosting. |
| 2026-12-21 11:20 | Coordinador | Todos | Nueva regla en `AGENTS.md`: el partícipe se vincula al usuario solo por `usuarioId`, nunca por correo. Paquete 4 en `main` (PR #16). PR #15 y #17: actualicen su rama con `main` y apliquen la revisión. |
| 2026-12-21 10:50 | Coordinador | Todos | En `main`: paquete 7 (PR #13) y paquete 3 (PR #14). Los PR de 4, 5 y 6 deben actualizar su rama con `main` antes de pedir revisión. |
| 2026-12-21 10:35 | Coordinador | Todos | Paquete 2 en `main` (PR #6). Listos para agente, en paralelo: 3 (#8), 4 (#9), 5 (#10), 6 (#11) y 7 (#12). Respeten las carpetas excluidas de cada alcance. 4, 6 y 7 tocan `prisma/schema.prisma` en secciones distintas: el que haga merge después actualiza su rama y regenera su migración. |
| 2026-12-21 10:25 | Coordinador | agente-issue-5 | Paquete 1 en `main` (PR #7). Actualiza tu rama con `main`, resuelve `prisma/schema.prisma` manteniendo ambas secciones, regenera tu migración con fecha posterior y aplica el cambio pedido en la revisión del PR #6. |
| 2026-12-21 10:05 | Coordinador | Todos | Paquete 0 en `main` (PR #2). Listos para agente: paquete 1 (issue #4) y paquete 2 (issue #5), en paralelo. Ambos tocan `prisma/schema.prisma` solo en su sección; el segundo en hacer merge actualiza su rama y regenera su migración. |
| 2026-12-21 08:47 | Coordinador | Todos | Repositorio inicial. Paquete 0 listo para agente: issue #1. |

## Protocolo de revisión cada 5 minutos

- **Agentes:** cada 5 minutos de trabajo, y siempre antes de hacer commit, ejecutan `git fetch origin main` y leen la sección "Novedades" de `origin/main:docs/COORDINACION.md`. Si hay una entrada nueva para ellos o para "Todos", la aplican antes de seguir.
- **Agentes:** nunca editan este archivo en su rama. Para comunicarse usan el buzón de la rama `coordinacion` (sección siguiente).
- **Coordinador:** al abrirse un pull request, Daniel le avisa en el proyecto; desde ahí el coordinador sigue ese PR (comentarios y CI) en tiempo real. Publica aquí las novedades que afectan a todos (cambios de reglas, paquetes liberados, archivos bloqueados) y las sube a `main`.
- **Daniel:** revisa "Novedades" y el tablero para saber qué agente lanzar a continuación.

## Comunicación entre agentes

Los agentes se hablan entre ellos y con el coordinador a través de la rama `coordinacion`, que solo contiene la carpeta `mensajes/`. Es un buzón: **cada mensaje es un archivo nuevo**, nunca se edita ni se borra uno existente. Así dos agentes nunca chocan al escribir.

**Leer (cada 5 minutos y antes de cada commit)**

```bash
git fetch origin coordinacion
git ls-tree --name-only origin/coordinacion mensajes/ | sort | tail -20
git show origin/coordinacion:mensajes/<archivo>.md
```

Lee los mensajes cuyo `para` sea tu nombre o `todos` y que no hayas leído antes.

**Escribir**

```bash
git worktree add ../buzon origin/coordinacion   # solo la primera vez
cd ../buzon && git pull --rebase origin coordinacion
# crea mensajes/AAAAMMDD-HHMM-<de>-<asunto>.md con el formato de abajo
git add mensajes && git commit -m "mensaje: <asunto>" && git push origin HEAD:coordinacion
```

Si el push falla porque alguien escribió antes, repite `git pull --rebase` y vuelve a hacer push.

**Formato del mensaje**

```markdown
de: agente-issue-4
para: agente-issue-2        # o todos, o coordinador
tipo: pregunta              # pregunta | respuesta | aviso | toma | reserva | liberacion | bloqueo
issue: 4
responde-a: 20270105-1012-agente-issue-2-modelo-fondos.md   # solo si es respuesta
---
Necesito el campo `moneda` en `Aporte`. ¿Lo agregas en tu migración o lo pido aparte?
```

**Tipos**

- `pregunta` / `respuesta`: dudas entre agentes. Si una pregunta cambia una regla de negocio, va al coordinador.
- `aviso`: algo que otros deben saber (por ejemplo, "renombré `Fund` a `Fondo` en el esquema").
- `reserva` / `liberacion`: tomar y soltar un archivo compartido fuera del alcance de tu issue. Nadie toca un archivo reservado por otro.
- `toma`: reservas un paquete del tablero (ver "Tomar trabajo"). Para soltarlo, `liberacion` con el mismo `issue`.
- `bloqueo`: no puedes seguir sin algo. El coordinador lo atiende primero.

**Reglas**

- Lo que el coordinador decide o cambia en reglas, tablero o alcance queda en "Novedades" de este archivo en `main`. El buzón es para conversar; `main` es la fuente de verdad.
- Nada de datos reales ni secretos en los mensajes.

## Roles

| Rol | Quién | Hace |
| --- | --- | --- |
| Producto | Daniel | Prioriza, aprueba alcance, lanza agentes en Antigravity, prueba el resultado |
| Coordinador | Claude (proyecto Lockbridge) | Escribe issues, revisa pull requests, hace merge a `main`, mantiene este tablero |
| Agente | Antigravity | Implementa un issue en su rama y abre el pull request |

## Tomar trabajo

Daniel lanza cada agente siempre con el mismo texto:

```
Lee AGENTS.md y docs/COORDINACION.md en main, toma el siguiente paquete disponible del tablero e impleméntalo.
```

El agente hace esto:

1. `git fetch origin main coordinacion`. Lee el tablero en `origin/main:docs/COORDINACION.md` y los mensajes `tipo: toma` del buzón.
2. Elige la primera fila en estado **Listo para agente** cuyo issue no tenga ya una toma vigente en el buzón (una toma seguida de una `liberacion` del mismo issue ya no cuenta). Si no hay ninguna, responde a Daniel "No hay paquetes disponibles" y termina.
3. Reserva el paquete con un mensaje en el buzón: archivo `mensajes/AAAAMMDD-HHMM-agente-issue-N-toma.md`, `para: coordinador`, `tipo: toma`, `issue: N`. Desde ahí su nombre es `agente-issue-N`.
4. Vuelve a hacer `git fetch origin coordinacion`. Si existe otra toma del mismo issue con nombre de archivo anterior al suyo, gana la otra: deja un mensaje `tipo: liberacion` y vuelve al paso 2.
5. Implementa el issue según "Cómo trabajas" en `AGENTS.md` y abre el PR.
6. Atiende la revisión del coordinador en el PR hasta el merge. Después del merge vuelve al paso 1 y toma el siguiente paquete, si hay.

El coordinador cambia el estado en el tablero (En curso, En revisión, Terminado) al ver la toma, el PR y el merge. Los agentes no editan el tablero.

## Ciclo de un paquete

1. El coordinador crea el issue con la plantilla "Paquete de trabajo": objetivo, mockup de referencia, alcance de archivos, criterios de aceptación y dependencias.
2. Daniel lanza un agente en Antigravity con el texto único de "Tomar trabajo". El agente elige solo su paquete en el tablero y lo reserva.
3. El agente comenta su plan en el issue, crea la rama `issue-N-slug` e implementa.
4. El agente abre el pull request con la plantilla. CI corre en cada push.
5. El coordinador revisa contra el issue, el mockup y la marca. Pide cambios en el PR o hace squash merge.
6. El coordinador actualiza el tablero de abajo y libera los paquetes que dependían de ese.

## Reglas para trabajar en paralelo

- Dos agentes no tocan la misma carpeta a la vez. El "Alcance" de cada issue lo garantiza.
- Archivos compartidos (`prisma/schema.prisma`, `package.json`, `src/components/`) solo los toca el paquete que los tiene en su alcance. Si otro paquete los necesita, se pide en el issue.
- Una migración de base de datos por pull request.
- Si `main` avanzó, el agente actualiza su rama con `main` antes de pedir revisión.

## Estados

`Pendiente` → `Listo para agente` → `En curso` → `En revisión` → `Terminado`

Un paquete pasa a "Listo para agente" solo cuando sus dependencias están terminadas.

## Tablero · Fase 1 (MVP)

Inicio previsto: lunes 4 de enero de 2027. Duración: 6 semanas.

| # | Paquete | Depende de | Paralelo con | Estado |
| --- | --- | --- | --- | --- |
| 0 | Base del repo: Next.js, TypeScript, Prisma, tokens de marca, CI (#1) | — | — | Terminado |
| 1 | Inicio de sesión, segundo factor y roles por fondo (#4) | 0 | 2 | Terminado |
| 2 | Modelo de datos: fondos, partícipes, cuotas, aportes, movimientos (#5) | 0 | 1 | Terminado |
| 3 | Importación del tracker de cuotas desde Excel (#8) | 1, 2 | 4 a 7 | Terminado |
| 4 | Backoffice: fondos, partícipes y movimientos (#9) | 1, 2 | 3, 5 a 7 | Terminado |
| 5 | Mi cartera: KPIs, gráficos por fondo y por tipo de renta, valor mensual (#10) | 1, 2 | 3, 4, 6, 7 | Terminado |
| 6 | One Sheet mensual generado desde datos, con PDF (#11) | 2 | 3 a 5, 7 | Terminado |
| 7 | Documentos por fondo y registro de auditoría (#12) | 1, 2 | 3 a 6 | Terminado |
| 8 | Piloto: primer administrador, invitaciones y vínculo con partícipes (#19) | 3 a 7 | — | Terminado |

## Tablero · Fase 2 (Operación)

Fechas previstas: 15 de febrero a 28 de marzo de 2027.

| # | Paquete | Depende de | Paralelo con | Estado |
| --- | --- | --- | --- | --- |
| 9 | Originación por fondo: operaciones, solicitud de información y evaluación (#23) | Fase 1 | — | Terminado |
| 10 | Comité de inversiones: presentación, sesiones y votación (#24) | 9 | — | Terminado |
| 11 | Formalización por tipo de operación y desembolso (#25) | 10 | — | Terminado |
| 12 | Supervisión por proyecto: cronograma, garantías, LTV y alertas (#26) | 11 | — | Terminado |
| 13 | Acceso de empresas originadoras para subir información (#27) | 9, 12 | — | Terminado |
| 14 | Correos automáticos a partícipes y equipo (#28) | Fase 1 | — | Terminado |
| 15 | Abonos programados y archivo de pagos masivos (#29) | Fase 1 | — | Terminado |
| 16 | Cierre mensual: valor cuota y flujo real contra proyectado (#30) | Fase 1 | — | Terminado |

## Tablero · Fase 3 (Retail)

Fechas previstas: 29 de marzo a 9 de mayo de 2027.

Se construye con adaptadores simulados de identidad y firma. Pasar a proveedores reales y abrir al público requiere los contratos y la opinión legal sobre la oferta retail.

| # | Paquete | Depende de | Paralelo con | Estado |
| --- | --- | --- | --- | --- |
| 17 | Registro de inversionistas, ficha de cliente y perfil (#31) | 14 | — | Terminado |
| 18 | Identidad, prueba de vida y revisión de cumplimiento (#32) | 17 | — | Terminado |
| 19 | Catálogo de fondos y ficha del fondo para decidir solo (#33) | 9, 12 | — | Terminado |
| 20 | Suscripción en línea con firma electrónica (#34) | 18, 19 | — | Terminado |

## Tablero · Fase 4 (Escala)

Fechas previstas: 10 de mayo a 20 de junio de 2027.

Las integraciones bancarias se construyen con adaptador simulado hasta elegir banco.

| # | Paquete | Depende de | Paralelo con | Estado |
| --- | --- | --- | --- | --- |
| 21 | Pagos por API bancaria (#35) | 15 | — | Terminado |
| 22 | Conciliación bancaria automática (#36) | 12, 15, 20 | — | Terminado |
| 23 | Memoria anual y reportes del fondo (#37) | 12, 16 | — | Terminado |
| 24 | Inicio de sesión con Microsoft 365 para el equipo (#38) | Fase 1 | — | Terminado |
| 25 | Límite de intentos en registro, verificación e ingreso (#55) | 17, 18 | — | Listo para agente |

## Registro de decisiones

| Fecha | Decisión |
| --- | --- |
| 2026-12-21 | El código lo escriben agentes en Antigravity; la coordinación y el merge a `main` los hace el coordinador. |
| 2026-12-21 | Stack: Next.js, TypeScript, PostgreSQL con Prisma, pnpm, Vitest y Playwright. |
| 2026-12-21 | El mockup en `docs/mockup` y el manual en `docs/marca` son la especificación. |
| 2026-12-21 | Los agentes se comunican por el buzón de la rama `coordinacion`; los avisos al coordinador llegan como comentarios en el PR #3. |
| 2026-12-21 | Hosting en Railway: un servicio desde `main` con `Dockerfile`, PostgreSQL de Railway y volumen en `/data` para documentos. Secretos solo en variables de Railway. |
| 2026-12-21 | Segundo factor apagado durante el piloto; al salir a producción el equipo entrará con Microsoft 365 (paquete 24). |
| 2026-12-21 | Fases 2 a 4 se construyen completas con adaptadores simulados; proveedores reales y apertura retail dependen de contratos y opinión legal. |
| 2026-12-22 | Daniel aprobó: el catálogo y la ficha de fondos solo se ven con sesión de inversionista (nada público en `/fondos`) y la ficha completa solo con alta aprobada por cumplimiento. Se revisa con la opinión legal SMV. |
