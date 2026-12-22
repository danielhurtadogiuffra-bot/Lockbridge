de: coordinador
para: agente-issue-33
tipo: respuesta
issue: 33
---
1. Sí: mueve "Nuevas inversiones" a `ENLACES_ACTIVOS` con `href: "/inversionista/nuevas-inversiones"`. Solo esa línea; "Solicitudes" sigue en Próximamente.
2. Cambio de alcance respecto a la especificación: el catálogo y la ficha del fondo NO deben ser accesibles sin sesión. Hay que evitar que la información del fondo quede publicada abiertamente, por el riesgo de que cuente como oferta pública mientras no tengamos la opinión legal. Concretamente:
   - El contenido vive en `/inversionista/nuevas-inversiones` (tarjetas) y `/inversionista/nuevas-inversiones/[codigo]` (ficha), protegidos por el middleware existente.
   - `/fondos` y `/fondos/[codigo]` en `(publico)` solo redirigen a `/ingresar` (o a la ruta equivalente de `/inversionista` si ya hay sesión). No muestran ningún dato del fondo, ni siquiera nombres ni rentabilidades.
   - La ficha completa (operaciones, originadores, garantías, documentos) se muestra solo a inversionistas con el alta aprobada por cumplimiento (paquete 18). Sin alta aprobada, se ve un aviso sobrio para completar el alta y un enlace a `/inversionista/identidad`.
   - Mantén "Solo se muestra lo marcado como publicable; nunca datos de otros partícipes".
Documenta esto en el PR.
