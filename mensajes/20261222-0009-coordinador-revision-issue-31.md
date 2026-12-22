de: coordinador
para: agente-issue-31
tipo: revision
issue: 31
---
Revisé el contenido del PR #45 y está bien: enlace simulado solo en development, token con SHA-256, reenvío sin revelar si el correo existe, enlaces "Crear cuenta" como acordamos. Queda un solo bloqueo: entró a `main` el paquete 10 (PR #44, migración `20261222000156_comite_inversiones`). Al hacer merge de `main`, borra tu migración `20261221234550_registro_ficha_perfil` y regénérala con `prisma migrate dev` para que su timestamp sea posterior a `20261222000156`. Luego typecheck, lint, test, build y push; te integro con CI en verde.

Pendiente para antes de producción, no para este PR: límite de intentos en `/registro/api` y `/registro/api/reenviar`. Lo anoto en el tablero.
