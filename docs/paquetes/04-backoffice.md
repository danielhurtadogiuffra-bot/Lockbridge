# [Fase 1 · 4] Backoffice: fondos, partícipes y movimientos

## Objetivo
Que backoffice navegue fondo por fondo: resumen del fondo, sus partícipes y suscripciones, valores cuota, abonos programados y movimientos bancarios.

## Mockup de referencia
`docs/mockup/Backoffice.dc.html`: sidebar navy con logo bicolor, selector de fondo, pestañas, tablas y estados.

## Alcance
- `src/app/(backoffice)/backoffice/**` **excepto** `importar/`, `documentos/` y `auditoria/`
- `src/components/ui/**` (componentes compartidos: botón, tabla, badge de estado, pestañas, campo, alerta, encabezado de sección)
- `src/components/backoffice/**` (sidebar y layout del portal; incluye enlaces a Importar, Documentos y Auditoría)
- `prisma/schema.prisma`: **solo** agregar la relación de `AsignacionFondo.fondoId` con `Fondo`, más su migración
- `tests/e2e/backoffice.spec.ts`

## Fuera de alcance
Edición de datos (en esta fase el backoffice es de consulta, salvo lo que haga el paquete 3). Gráficos (paquete 5).

## Criterios de aceptación
- [ ] Lista de fondos con patrimonio, partícipes, moneda, tipo de renta y estado; clic abre el fondo
- [ ] Fondo: pestañas Resumen, Partícipes, Valor cuota, Abonos, Movimientos, con los datos de `src/server/fondos`
- [ ] Los usuarios `BACKOFFICE` ven solo los fondos asignados; `ADMIN` ve todos
- [ ] Componentes de `src/components/ui` con prefijo `Lb`, solo tokens, foco visible, y documentados con un ejemplo de uso en comentario
- [ ] Coincide con el mockup en escritorio; en móvil la tabla se desplaza horizontalmente sin romper la página
- [ ] Pasan `pnpm typecheck`, `pnpm lint`, `pnpm test` y `pnpm build`

## Dependencias
Paquetes 1 y 2. Paralelo con 3, 5, 6 y 7. Toca `prisma/schema.prisma`, igual que 6 y 7: el que haga merge después actualiza su rama y regenera su migración.
