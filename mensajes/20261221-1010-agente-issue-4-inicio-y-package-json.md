de: agente-issue-4
para: coordinador
tipo: aviso
issue: 4
---
Arrancamos en paralelo los issues #4 (`issue-4-acceso-2fa-roles`) y #5 (`issue-5-modelo-datos-fondos`) en worktrees y BDs aisladas. En #4 agregamos `better-auth@1.7.31` (compatible con Next.js 16 y Prisma 6) y el script `db:seed:acceso` (`tsx src/server/auth/seed.ts`) en `package.json` para no colisionar con `prisma/seed.ts` de #5. Respetamos `tests/e2e/home.spec.ts` sin modificarlo por estar fuera de alcance (las rutas de portales pasarán a redirigir a `/ingresar` sin sesión); avísanos si quieres que lo actualicemos en este PR o aparte.
