# [Fase 1 · 0] Base del repositorio

## Objetivo
Dejar el proyecto listo para que los demás paquetes trabajen en paralelo: app Next.js que arranca, base de datos conectada, tokens de marca aplicados y CI en verde.

## Mockup de referencia
`docs/mockup/Main.dc.html` (cabecera navy con logo bicolor y las tres tarjetas de portal).

## Alcance
- `package.json`, `pnpm-lock.yaml`, `tsconfig.json`, configuración de ESLint, Prettier, Vitest y Playwright
- `next.config.*`, `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/globals.css`
- `src/styles/tokens.css` generado por `scripts/build-tokens.ts` desde `docs/marca/tokens.json`
- `public/brand/` (logos SVG y fuentes copiados de `docs/marca`)
- `prisma/schema.prisma` solo con el datasource y un modelo `AuditLog`
- `docker-compose.yml` con PostgreSQL para desarrollo, `.env.example`
- Grupos de rutas vacíos con una página placeholder: `src/app/(inversionista)`, `src/app/(equipo)`, `src/app/(backoffice)`

## Fuera de alcance
Autenticación, modelos de negocio y pantallas reales.

## Criterios de aceptación
- [ ] `pnpm dev` muestra la portada como en `Main.dc.html`: cabecera navy con logo bicolor, Michroma en el título, Poppins en el cuerpo y tres tarjetas que llevan a cada portal
- [ ] `src/styles/tokens.css` expone los colores, tipografía, espaciado y radios de `tokens.json` como variables CSS, con tema claro y oscuro
- [ ] Ningún color escrito a mano fuera de `tokens.css`
- [ ] `docker compose up` levanta PostgreSQL y `pnpm prisma migrate dev` crea la tabla de auditoría
- [ ] Scripts `typecheck`, `lint`, `test`, `build` definidos y en verde en CI
- [ ] Una prueba Vitest de ejemplo y una prueba Playwright que abre la portada
- [ ] Foco visible en botones y enlaces

## Dependencias
Ninguna.
