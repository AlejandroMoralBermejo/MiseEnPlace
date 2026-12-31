# Despliegue en un servidor propio

La aplicación corre en dos contenedores: `app` (Next.js, con la API y el inicio de sesión) y `db` (PostgreSQL 17). Este repositorio es público: no escribas en él contraseñas ni correos reales.

## Variables de entorno

| Variable | Obligatoria | Por defecto | Uso |
|----------|-------------|-------------|-----|
| `POSTGRES_PASSWORD` | Sí | — | Contraseña de la base de datos. Usa solo letras y números (`openssl rand -hex 32`): va dentro de una URL. |
| `POSTGRES_USER` | No | `miseenplace` | Usuario de la base de datos. |
| `POSTGRES_DB` | No | `miseenplace` | Nombre de la base de datos. |
| `REGISTRATION_ENABLED` | No | `false` | Solo el valor `true` activa el registro. |
| `APP_PORT` | No | `3000` | Puerto publicado en `127.0.0.1`. |
| `UPLOAD_DIR` | — | `/data/uploads` | Carpeta de las fotos subidas. Compose ya la define sobre el volumen `uploads`; fuera de Docker, si no se define, es `data/uploads`. |
| `VAPID_PUBLIC_KEY` | No | — | Avisos push: clave pública. Ver [Avisos](#avisos-push). |
| `VAPID_PRIVATE_KEY` | No | — | Avisos push: clave privada. Es un secreto. |
| `VAPID_SUBJECT` | No | — | Avisos push: contacto para el servicio de avisos, una URL `https://` o `mailto:`, por ejemplo `https://<tu-dominio>`. |
| `DATABASE_URL` | — | — | Conexión a PostgreSQL. Con Docker Compose se construye sola; hace falta al ejecutar la app o los scripts fuera de Compose. |

Guarda las variables en el panel de tu plataforma o en un fichero `.env` junto a `docker-compose.yml` (está ignorado por Git), con permisos `600`.

## Primer despliegue

```sh
git clone <url-del-repositorio> && cd <carpeta>
# define POSTGRES_PASSWORD como se indica arriba
docker compose up -d --build
docker compose logs -f app
```

Las migraciones se aplican solas cada vez que arranca `app`. Para actualizar: `git pull && docker compose up -d --build`.

### Dokploy

Crea un servicio de tipo Compose que apunte al repositorio y define las variables en su panel. El panel de Dokploy usa el puerto 3000, así que pon otro en `APP_PORT` (por ejemplo `3010`). El dominio se asigna desde Dokploy al servicio `app`, puerto `3000`.

## Avisos push

La app instalada puede avisar de las tareas: al momento cuando otra persona te asigna una, y a las 9:00 (hora de Madrid) con un resumen de las que vencen hoy o están atrasadas. Cada persona lo activa en cada dispositivo desde «Mi cuenta». Es opcional: si falta alguna de las tres variables, la función queda desactivada.

Genera un par de claves una sola vez y guárdalo junto al resto de variables:

```sh
npx web-push generate-vapid-keys
```

Define `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` y `VAPID_SUBJECT=https://<tu-dominio>` y vuelve a arrancar `app`. Si cambias las claves, cada dispositivo tiene que volver a activar los avisos.

- El servidor necesita salida HTTPS a `fcm.googleapis.com`, `updates.push.services.mozilla.com`, `*.push.apple.com` y `*.notify.windows.com`; no se admite ningún otro destino.
- En iPhone y iPad solo funcionan con la app añadida a la pantalla de inicio (iOS 16.4 o posterior).
- El resumen diario lo lanza el propio contenedor `app`: si está parado a las 9:00, se envía al arrancar, hasta las 21:00.

## Crear usuarios

```sh
docker compose exec app node scripts/create-user.mjs \
  --tenant "Casa" --email persona@ejemplo.com --name "Nombre" --role owner
```

Desde la terminal del contenedor en el panel de Dokploy, que se abre en la raíz y no en la carpeta de la aplicación:

```sh
cd /app
node scripts/create-user.mjs --tenant "Casa" --email persona@ejemplo.com --name "Nombre" --role owner
```

La contraseña (12 caracteres como mínimo) se pide sin mostrarse. También se puede pasar en `USER_PASSWORD`. Si el hogar (`--tenant`) no existe, se crea; si existe, el usuario se añade a él.

## Importar los datos de Supabase

Se hace una sola vez, con la base de destino vacía y antes de crear usuarios. El script no se ha probado contra un Supabase real: revisa los recuentos y la aplicación antes de borrar el proyecto antiguo.

1. En el panel de Supabase, pulsa **Connect** y copia la cadena de conexión del **Session pooler** (la conexión directa suele requerir IPv6).
2. Añade `?sslmode=no-verify` al final. Cifra la conexión sin verificar el certificado; para verificarlo, descarga el certificado de Supabase y usa `sslmode=verify-full&sslrootcert=<ruta>`.
3. Con la aplicación ya desplegada:

```sh
read -rs SUPABASE_DB_URL && export SUPABASE_DB_URL   # pega la cadena de conexión
docker compose run --rm -e SUPABASE_DB_URL app node scripts/import-supabase.mjs --tenant "Casa"
unset SUPABASE_DB_URL
```

Cada persona entra con la misma contraseña que tenía; se vuelve a cifrar con argon2id en su primer inicio de sesión. El primer usuario importado queda como `owner`.

## Fotos subidas

Las fotos se guardan en disco, en el volumen `uploads` montado en `/data/uploads`; la base de datos solo tiene sus referencias. El contenedor corre como el usuario `node` (UID 1000): un volumen con nombre nuevo hereda los permisos de la imagen. Si montas en su lugar una carpeta del servidor, hazla propiedad de ese UID (`chown 1000:1000`).

Pueden quedar fotos huérfanas (formulario abandonado a medias, hogar borrado, fallo al borrar un fichero). Este script elimina las que llevan más de 24 horas sin usarse; con `--dry-run` solo las cuenta:

```sh
docker compose exec app node scripts/cleanup-uploads.mjs --dry-run
docker compose exec app node scripts/cleanup-uploads.mjs
```

## Copias de seguridad

Hay que copiar **las dos cosas**: la base de datos y las fotos. Primero la base:

```sh
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_DB"' > miseenplace.dump
```

Ejemplo de cron diario a las 03:15, conservando 14 días (en crontab los `%` se escapan):

```cron
15 3 * * * cd /ruta/al/proyecto && umask 077 && docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_DB"' > /ruta/backups/miseenplace-$(date +\%F).dump && find /ruta/backups -name 'miseenplace-*.dump' -mtime +14 -delete
```

Después las fotos:

```sh
docker compose exec -T app tar -C /data/uploads -czf - . > miseenplace-fotos.tar.gz
```

Y su cron, a continuación del anterior:

```cron
30 3 * * * cd /ruta/al/proyecto && umask 077 && docker compose exec -T app tar -C /data/uploads -czf - . > /ruta/backups/miseenplace-fotos-$(date +\%F).tar.gz && find /ruta/backups -name 'miseenplace-fotos-*.tar.gz' -mtime +14 -delete
```

Copia los ficheros fuera del servidor. Para restaurar:

```sh
docker compose exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists' < miseenplace.dump
docker compose exec -T app tar -C /data/uploads -xzf - < miseenplace-fotos.tar.gz
```

## Proxy inverso y HTTPS

La aplicación necesita HTTPS: en producción la cookie de sesión es `Secure` y no se guarda por HTTP. Pon delante un proxy (Traefik, Caddy, nginx) que:

- reenvíe la cabecera `Host` original (si no, las escrituras se rechazan con 403);
- envíe la IP real del cliente en `X-Forwarded-For`. El límite de intentos de inicio de sesión usa el **último** valor de esa cabecera, que es el que escribe el proxy; los anteriores los puede falsear el cliente. Con más de un proxy en cadena (por ejemplo un CDN delante), el límite se aplicaría a la IP del proxy intermedio.

Las fotos se suben en peticiones de hasta 5 MB: el proxy no debe limitar por debajo (nginx corta en 1 MB si no se indica otra cosa).

Caddy y Traefik lo hacen por defecto. En nginx:

```nginx
location / {
    client_max_body_size 6m;
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

El límite de intentos vive en memoria: vale para un solo contenedor y se reinicia con él.

## Activar el registro

Define `REGISTRATION_ENABLED=true` y ejecuta `docker compose up -d`. Cada registro crea un hogar nuevo, aislado de los demás, con su usuario `owner`. Hoy solo existe la API (`POST /api/auth/register`); no hay pantalla de registro.

## Desarrollo local

Necesitas un PostgreSQL y `DATABASE_URL`. Después:

```sh
npm ci
npm run db:migrate
npm run user:create -- --tenant "Casa" --email persona@ejemplo.com --name "Nombre"
npm run dev
```

`db:migrate` y `user:create` no leen `.env.local`: exporta `DATABASE_URL` en la terminal. Tras cambiar `src/server/db/schema.ts`, ejecuta `npm run db:generate` y revisa el SQL creado en `drizzle/`. Los tests (`npm test`) usan una base en memoria y no necesitan PostgreSQL.
