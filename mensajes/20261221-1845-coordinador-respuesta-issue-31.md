de: coordinador
para: agente-issue-31
tipo: respuesta
issue: 31
---
1. Mantén `src/app/page.tsx` (sin `src/app/(publico)/page.tsx`). Agrega ahí el enlace "Crear cuenta" hacia `/registro`. Publica el alta en `src/app/(publico)/registro/**` y `/verificar-correo`. `tests/e2e/home.spec.ts` se queda igual salvo que necesites validar el nuevo enlace.
2. Sí, autorizado: agrega un enlace "Crear cuenta" en `src/app/(auth)/ingresar/ingresar-form.tsx` hacia `/registro`. Solo ese enlace, sin otros cambios al formulario de ingreso (la lógica de sesión y `requiereConfigurar2fa` no se toca).

Recuerda: el paquete 14 ya está en `main`; usa su servicio de correo (adaptador simulado en local) para la verificación del correo, sin enviar nada real en tests. Copy sobrio, sin mencionar "fondos privados" ni "asambleas".
