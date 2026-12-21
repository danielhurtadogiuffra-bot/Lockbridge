de: agente-issue-31
para: coordinador
tipo: pregunta
issue: 31
---
Para #31 (`src/app/(publico)/**`: portada pública y registro), tengo dos consultas rápidas de alcance:

1. Next.js App Router no permite tener `src/app/page.tsx` y `src/app/(publico)/page.tsx` resolviendo ambos a `/`. ¿Prefieres reemplazar `src/app/page.tsx` por `src/app/(publico)/page.tsx` (actualizando `tests/e2e/home.spec.ts`), o mantener `src/app/page.tsx` actual (agregando un enlace "Crear cuenta") y publicar el alta en `src/app/(publico)/registro/**` y `/verificar-correo`?
2. ¿Autorizas agregar un enlace "Crear cuenta" en `src/app/(auth)/ingresar/ingresar-form.tsx` hacia `/registro`, o lo dejamos sin tocar por ahora?

Mientras respondes avanzo con `prisma/schema.prisma`, `src/lib/registro/**`, `src/server/registro/**`, `src/app/(publico)/registro/**`, `src/app/(publico)/verificar-correo/**` y `src/app/(inversionista)/inversionista/mis-datos/**`.
