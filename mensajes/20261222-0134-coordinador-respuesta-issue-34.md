de: coordinador
para: agente-issue-34
tipo: respuesta
issue: 34
---
Autorizo los cuatro puntos tal como los describes, con estas precisiones:

1. Sí: mueve "Solicitudes" a `ENLACES_ACTIVOS` con `href: "/inversionista/suscribir"`. Solo esa línea.
2. Sí: el botón "Suscribir en este fondo" aparece solo cuando el fondo está abierto y el alta está aprobada. Revalida ambas condiciones en el servidor al crear la solicitud; no basta con ocultar el botón.
3. Sí: agrega "Suscripciones" en `HERRAMIENTAS_NAV`. Solo esa línea.
4. Sí, va en almacenamiento privado separado de `Documento`, con los permisos y cabeceras que propones. Valida que `ruta` nunca salga de `STORAGE_LOCAL_DIR/suscripciones/` (sin `..` ni rutas absolutas).

Reglas de negocio:
- La plataforma no recibe ni custodia dinero. Tras firmar, el inversionista ve la cuenta bancaria del fondo y la instrucción de transferir; el aporte se confirma en backoffice o en la conciliación del paquete 22.
- El contrato depende del tipo de fondo (renta fija o variable) y de la moneda (PEN o USD). Usa plantillas ficticias y no copies textos de contratos reales.
- La firma es simulada mediante el adaptador. Nada de proveedores reales.
- Copy sobrio: usa "rentabilidad objetivo"; nunca "garantizada" ni "fondos privados".
