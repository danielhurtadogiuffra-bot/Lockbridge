# Despliegue en Railway

Railway construye la imagen con el `Dockerfile` de la raíz cada vez que entra un cambio a `main`. Al arrancar, el contenedor aplica las migraciones pendientes (`prisma migrate deploy`) y levanta Next.js.

## Configuración inicial (una sola vez)

1. **Proyecto:** en Railway, crea un proyecto nuevo con **Deploy from GitHub repo** y elige `danielhurtadogiuffra-bot/Lockbridge`, rama `main`.
2. **Base de datos:** en el mismo proyecto, agrega **Database → PostgreSQL**.
3. **Volumen para documentos:** en el servicio de la app, agrega un volumen montado en `/data`. Sin volumen, los documentos subidos se pierden en cada despliegue.
4. **Variables del servicio de la app:**

| Variable                     | Valor                                                                                                                                                                                                                        |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`               | `${{Postgres.DATABASE_URL}}` (referencia a la base del proyecto)                                                                                                                                                             |
| `BETTER_AUTH_SECRET`         | Texto aleatorio de 32 o más caracteres, por ejemplo la salida de `openssl rand -base64 32`                                                                                                                                   |
| `BETTER_AUTH_URL`            | `https://${{RAILWAY_PUBLIC_DOMAIN}}`, o el dominio propio cuando exista                                                                                                                                                      |
| `STORAGE_LOCAL_DIR`          | `/data/documentos`                                                                                                                                                                                                           |
| `SEGUNDO_FACTOR_OBLIGATORIO` | `false` durante el piloto (el equipo entra solo con correo y clave). Quítala o ponla en `true` para volver a exigir la verificación en dos pasos. Al salir a producción se reemplaza por inicio de sesión con Microsoft 365. |

`PDF_CHROMIUM_PATH` ya viene definido en la imagen (`/usr/bin/chromium`).

5. **Red y salud:** en Settings → Networking genera un dominio público. En Settings → Deploy, pon `/api/salud` como healthcheck path.
6. **Región:** elige la región más cercana disponible (US East u otra en América).

## Primer administrador en Railway

Una vez que el servicio de Railway esté desplegado y las migraciones aplicadas, crea el primer usuario administrador desde la consola del servicio (CLI de Railway o shell del contenedor) pasando la contraseña temporal **solo en esa ejecución**:

```bash
ADMIN_PASSWORD_TEMPORAL="reemplazar-por-clave-temporal-segura" \
  pnpm admin:crear --correo admin@lockbridge.pe --nombre "Nombre Apellido"
```

- La variable `ADMIN_PASSWORD_TEMPORAL` no se guarda en Railway, no se imprime en la consola y no se versiona en el repositorio.
- El comando crea únicamente la cuenta `ADMIN`, su credencial y el registro `ADMIN_INICIAL_CREADO` en `AuditLog`. No inserta fondos, partícipes ni datos ficticios.
- En el primer ingreso a `/ingresar`, la plataforma exige cambiar la contraseña temporal en `/cambiar-clave` y luego activar la verificación en dos pasos en `/segundo-factor?configurar=1` antes de acceder a `/backoffice`.
- Con esa sesión ya activa, el resto del equipo e inversionistas se invitan desde `/backoffice/usuarios` (enlace de un solo uso con vigencia de 72 horas), donde también se vincula cada usuario `INVERSIONISTA` con su partícipe mediante `Participe.usuarioId`.

## Inicio de sesión con Microsoft 365 (Entra ID)

El equipo interno (`ADMIN`, `BACKOFFICE`, `INVERSIONES` y `COMITE`) puede ingresar con su cuenta corporativa de Microsoft 365 en lugar de contraseña y segundo factor propios. Los inversionistas continúan ingresando con correo y contraseña.

Si faltan `MICROSOFT_CLIENT_ID` o `MICROSOFT_CLIENT_SECRET`, o si `MICROSOFT_TENANT_ID` no apunta al tenant único de Lockbridge, el inicio de sesión con correo y contraseña sigue funcionando con normalidad y el botón **Entrar con Microsoft** permanece oculto en `/ingresar`.

### 1. Registro de la aplicación en Microsoft Entra ID

1. En el centro de administración de **Microsoft Entra ID**, ve a **Identity → Applications → App registrations → New registration**.
2. Nombre sugerido: `Lockbridge Plataforma`.
3. En **Supported account types**, elige **Accounts in this organizational directory only (Single tenant)**.
4. En **Redirect URI**, selecciona plataforma **Web** y registra la URL exacta de callback de producción:
   - `https://<dominio>/api/auth/callback/microsoft`
   - (Por ejemplo: `https://lockbridge-production.up.railway.app/api/auth/callback/microsoft` y, si corresponde, la URL del dominio propio.)
   - Para pruebas locales, puedes agregar también `http://localhost:3000/api/auth/callback/microsoft` en un registro separado de desarrollo.
5. En **Overview**, copia:
   - **Application (client) ID** → `MICROSOFT_CLIENT_ID`.
   - **Directory (tenant) ID** → `MICROSOFT_TENANT_ID` (usa siempre el identificador único del tenant, nunca `common`, `organizations` ni `consumers`).
6. En **Certificates & secrets → Client secrets → New client secret**, genera un secreto y copia inmediatamente su **Value** (no el Secret ID) → `MICROSOFT_CLIENT_SECRET`. Programa un recordatorio antes de su fecha de vencimiento para rotarlo.
7. En **Token configuration → Add optional claim → ID**, agrega el claim `email` (y opcionalmente `xms_edov` si tu tenant lo habilita) para garantizar la entrega explícita del correo corporativo.

### 2. Variables de entorno en Railway

| Variable | Valor |
| --- | --- |
| `MICROSOFT_CLIENT_ID` | Application (client) ID del registro de aplicación en Entra ID |
| `MICROSOFT_CLIENT_SECRET` | Value del client secret generado en Entra ID (solo en variables de Railway, nunca en el repositorio) |
| `MICROSOFT_TENANT_ID` | Directory (tenant) ID único de Lockbridge (se rechazan `common`, `organizations` y `consumers`) |
| `MICROSOFT_ALLOWED_DOMAIN` | Dominio corporativo exacto autorizado, por ejemplo `lockbridge.pe` (si se omite, se usa `lockbridge.pe`) |

### 3. Reglas de acceso y auditoría

- Solo se admiten cuentas miembro del tenant configurado cuyo correo pertenezca exactamente a `MICROSOFT_ALLOWED_DOMAIN` (se rechazan subdominios, dominios parecidos y cuentas externas invitadas en el tenant).
- El rol y los fondos asignados **no** provienen de Microsoft: salen exclusivamente de la cuenta interna existente o de una `InvitacionUsuario` vigente creada por un administrador desde `/backoffice/usuarios`. Un usuario del dominio sin invitación vigente no puede ingresar.
- Los ingresos aprobados se registran en `AuditLog` con `AUTH_LOGIN_MICROSOFT_SUCCESS` (y `INVITACION_ACEPTADA` cuando se activa una invitación por primera vez). Los intentos rechazados quedan registrados con `AUTH_MICROSOFT_REJECTED` y el motivo correspondiente.
- Una cuenta interna vinculada a Microsoft 365 (`Account` con `providerId: "microsoft"`) ingresa **solo** por Microsoft y no usa contraseña ni segundo factor propio. Si intenta ingresar con correo y clave, la plataforma rechaza el intento y lo registra en `AuditLog`.
- Quienes no tienen cuenta de Microsoft vinculada siguen sujetos a `SEGUNDO_FACTOR_OBLIGATORIO`.

## Correo transaccional y tareas programadas

La plataforma envía todos sus correos mediante el adaptador `src/integrations/correo/`. Sin configuración adicional funciona en modo simulado: guarda cada envío en la tabla `envios_correo` y permite revisarlo desde `/backoffice/correos` sin enviar correos externos.

Variables del servicio de la app:

| Variable           | Valor                                                                                                       |
| ------------------ | ----------------------------------------------------------------------------------------------------------- |
| `CORREO_PROVEEDOR` | `simulado` por defecto. Usa `resend` para habilitar el envío real mediante la API de Resend.                |
| `RESEND_API_KEY`   | Clave privada de API de Resend (obligatoria solo cuando `CORREO_PROVEEDOR=resend`). Nunca subirla al repo.  |
| `CORREO_REMITENTE` | Remitente verificado, por ejemplo `Lockbridge Capital <notificaciones@tudominio.pe>`.                       |
| `CRON_SECRET`      | Texto aleatorio de 32 o más caracteres (`openssl rand -base64 32`) para proteger el endpoint de tareas.     |

Programación en Railway:

1. Configura `CRON_SECRET` en las variables del servicio web de la app.
2. Crea un servicio Cron en Railway (o un programador externo confiable) que ejecute una solicitud `POST` diaria a `https://${{RAILWAY_PUBLIC_DOMAIN}}/api/correos/cron` (por ejemplo `0 13 * * *` en UTC, equivalente a las 08:00 a. m. en hora de Lima).
3. Incluye el encabezado `Authorization: Bearer <CRON_SECRET>`. El endpoint solo acepta `POST`, valida el token en tiempo constante (`crypto.timingSafeEqual`), responde `401` sin detalles cuando falta o no coincide, y nunca registra el secreto en los logs.
4. El endpoint es idempotente: utiliza `clave_idempotencia` única en `envios_correo` para evitar reenvíos del mismo periodo si se ejecuta más de una vez.

## Pagos por API bancaria

Cuando un fondo está habilitado para pagos por API, la corrida aprobada con doble control se envía mediante el adaptador `src/integrations/banco/` en lugar de generar el archivo masivo del paquete 15. Si el fondo no figura en `BANCO_API_FONDOS_ACTIVOS`, el flujo continúa operando con el archivo masivo CSV.

Sin configuración adicional de proveedor, la plataforma utiliza `ApiBancariaSimulada` (no realiza llamadas HTTP externas). Los adaptadores de BBVA (API Pay / Dispersión) e Interbank permanecen como esqueletos documentados hasta definir el banco y cargar sus credenciales en variables de entorno.

Variables del servicio de la app:

| Variable | Valor |
| --- | --- |
| `BANCO_API_PROVEEDOR` | `simulado` por defecto. Admite `simulado`, `bbva` o `interbank`. |
| `BANCO_API_FONDOS_ACTIVOS` | Códigos de fondo separados por comas (por ejemplo `FND-AND-01,FND-PAC-02`), o `*` para todos. Vacío o ausente mantiene el flujo de archivo masivo para todos los fondos. |
| `BANCO_WEBHOOK_SECRET` | Secreto aleatorio de 32 o más caracteres (`openssl rand -base64 32`) usado para validar la firma HMAC-SHA256 de las confirmaciones del banco. Nunca subirlo al repositorio. |

### Contrato del webhook de confirmaciones

- **Ruta:** `POST /api/banco/webhook` (cualquier otro método HTTP responde `405` con encabezado `Allow: POST`).
- **Encabezados obligatorios:**
  - `X-Banco-Timestamp`: marca de tiempo Unix en segundos (entero). Se rechazan solicitudes fuera de una ventana anti-replay de ±5 minutos (`300` segundos).
  - `X-Banco-Firma`: firma hexadecimal HMAC-SHA256 (admite prefijo opcional `sha256=`).
- **Mensaje canónico firmado:** `${timestamp}.${rawBody}` (timestamp seguido de un punto literal y el cuerpo crudo exacto en UTF-8). La firma se compara en tiempo constante con `crypto.timingSafeEqual`.
- **Límite de tamaño:** máximo 64 KB (`413` si lo excede).
- **Respuestas:** `503` si `BANCO_WEBHOOK_SECRET` no está configurado, `401` sin detalles ante firma o timestamp inválido/vencido, `400` ante JSON o campos inválidos, `404`/`409` si la corrida o el ítem no existen, no cumplen doble control, no están enviados al banco o difieren en moneda/monto, y `200` al procesar o recibir un `eventoId` duplicado.
- **Reglas operativas:** la confirmación es idempotente por `eventoId`, nunca crea pagos ni modifica montos, marca el ítem y su abono como `PAGADO`, registra cada evento en `AuditLog` y dispara el correo `CONFIRMACION_ABONO` mediante `src/server/correo` (con la misma clave de idempotencia del cron diario). Si falla el envío del correo, el pago confirmado no se revierte y el fallo queda registrado en `AuditLog`.

Ejemplo de cuerpo JSON (datos ficticios):

```json
{
  "eventoId": "evt-banco-0001",
  "corridaId": "cor-ejemplo",
  "itemId": "itm-ejemplo",
  "estado": "PAGADO",
  "moneda": "PEN",
  "monto": "1710.00",
  "fechaPagada": "2026-12-31",
  "referenciaBanco": "OP-990011",
  "proveedor": "simulado"
}
```

## Reglas

- **Nunca** ejecutar `pnpm db:seed` ni `pnpm db:seed:acceso` en producción: crean datos y usuarios ficticios con contraseñas de desarrollo.
- Los datos reales entran con la importación del tracker de cuotas, desde el backoffice.
- Los secretos solo viven en las variables de Railway, nunca en el repositorio.
