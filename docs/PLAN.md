# Plan de desarrollo

Versión completa y editable: documento "Lockbridge · Plan de desarrollo" en el proyecto de Claude. Este resumen es la referencia para los agentes.

## Fases (6 semanas cada una, inicio 4 de enero de 2027)

| Fase | Fechas | Contenido | Puerta de salida |
| --- | --- | --- | --- |
| 1 · MVP | 4 ene a 14 feb | Backoffice de fondos, Mi cartera, One Sheet desde datos, migración del tracker de cuotas | Piloto con inversionistas actuales |
| 2 · Operación | 15 feb a 28 mar | Originación y comité por fondo, supervisión por proyecto, avisos por correo, abonos programados con archivo de pagos masivos | Proveedores de identidad y firma contratados |
| 3 · Retail | 29 mar a 9 may | Alta en línea con identidad (RENIEC, prueba de vida, PLAFT), firma electrónica, catálogo y suscripción | Opinión legal sobre oferta retail |
| 4 · Escala | 10 may a 20 jun | API bancaria, conciliación automática, reportes regulatorios | — |

## Arquitectura

Una sola aplicación web (Next.js + TypeScript) con tres portales y un único modelo de datos en PostgreSQL. Archivos cifrados y registro de auditoría de cada acción. Cada proveedor externo (identidad, firma, banco, correo) vive detrás de un adaptador en `src/integrations/` con una versión simulada para desarrollo.

## Proveedores en evaluación

| Servicio | Opciones |
| --- | --- |
| Identidad y prueba de vida | Didit, Veridas, Autentikar, Sovos |
| Firma electrónica | Keynua, Sovos, Ecert |
| Banco | Interbank (cuentas actuales), BBVA, BCP |
| Correo transaccional | Amazon SES, Postmark, Resend |
