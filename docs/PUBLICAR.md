# Publicar Caudal Negocios

Es un solo proceso de Node.js con una base SQLite. Sirve en un servidor con **Node.js 24 o superior** y **HTTPS**, o en Vercel con la base en Turso.

> Ninguna de estas opciones se ha probado todavía con Caudal Negocios.

Use una base propia: no comparta la de Caudal Finanzas.

## Variables de entorno

| Variable | Valor |
| --- | --- |
| `NODE_ENV` | `production` |
| `PUBLIC_URL` | Dirección pública, por ejemplo `https://negocios.ejemplo.com`. Obligatoria y con HTTPS |
| `HOST` | `0.0.0.0` en un servicio administrado; `127.0.0.1` detrás de un proxy en el mismo servidor |
| `PORT` | El que indique el servicio; por defecto 8880 |
| `DATABASE_URL` | `file:./data/negocios.db`, o la dirección `libsql://…` de Turso. También sirve `TURSO_DATABASE_URL` |
| `DATABASE_AUTH_TOKEN` | Solo con Turso. Es un secreto. También sirve `TURSO_AUTH_TOKEN` |
| `CODIGO_INICIAL` | Texto aleatorio de 16 caracteres o más para crear al superadministrador donde no se ve la consola, como en Vercel. Es un secreto |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Para enviar las contraseñas temporales y la recuperación. Con Gmail, `SMTP_PASS` es una contraseña de aplicación. `SMTP_PASS` es un secreto |
| `TRUST_PROXY` | `1` solo detrás de un proxy que usted controla o el del servicio |

Sin correo, la contraseña temporal se muestra una vez para entregarla a mano, y **¿Olvidó su contraseña?** indica a quién acudir. Conviene configurarlo: sin él, un superadministrador que olvide la suya no puede recuperarla desde la pantalla.

## Vercel con Turso

Los [términos de Vercel](https://vercel.com/legal/terms) limitan el plan gratuito Hobby a uso personal o no comercial. Para atender negocios corresponde un plan de pago o un servidor propio.

1. `npx vercel login` y `npx vercel link`, para entrar y crear el proyecto.
2. Cree una base en Turso y defina en **Production** `TURSO_DATABASE_URL` y `TURSO_AUTH_TOKEN`.
3. Agregue `PUBLIC_URL` y `CODIGO_INICIAL`.
4. `npx vercel deploy --prod`, para publicar. Las tablas se crean solas.
5. Abra `https://su-direccion/iniciar#` seguido de su `CODIGO_INICIAL` y cree la cuenta.
6. Borre `CODIGO_INICIAL` de las variables. Ya no sirve, pero no hace falta guardarlo.

Para que cada cambio se publique solo, ejecute `npx vercel git connect`. Desde entonces, cada `git push` a `main` publica una versión nueva.

## Servidor propio

1. Copie el proyecto sin `node_modules/`. Ejecute `npm ci`, `npm run build` y `npm start` con las variables anteriores.
2. Mantenga el proceso con el administrador de servicios del sistema (systemd en Linux; un servicio o tarea programada en Windows Server).
3. Ponga delante un proxy con HTTPS: Caddy, Nginx o IIS con URL Rewrite y ARR. Debe conservar el encabezado `Host` y agregar `X-Forwarded-For`. No exponga el puerto 8880.
4. Abra el enlace `/iniciar#…` que aparece en la consola y cree la cuenta.

Ejecute **una sola instancia** si la base es un archivo.

## Respaldos

Aquí está la información de varias empresas: programe `npm run respaldo` cada día y guarde copias fuera del servidor. Con Turso, `npx vercel env run -e production -- npm run respaldo` guarda una copia de la nube en `data/respaldos/`.

## Actualizar

Respalde, reemplace los archivos, ejecute `npm ci` y `npm run build`, y reinicie. Las migraciones se aplican al arrancar.
