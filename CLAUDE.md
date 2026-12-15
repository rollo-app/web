# Rollo — web

Contexto para Claude Code. Respondé en español rioplatense (voseo), conciso y con recomendaciones directas.
Los textos del sitio también van en rioplatense con voseo.

Es el **sitio público** de Rollo (app iOS de fotos en grupo que nadie ve hasta el revelado): la landing, soporte, los legales
y las dos páginas que usan los links que manda la app (`/login`, `/friends` y `/join/<CÓDIGO>`). Vivía en `rollo-app/mobile` hasta el
11/11/2026 (la historia vieja está ahí); se separó junto con la mudanza al dominio propio
(decisión en `rollo-app/backend`, `docs/decisiones/0003-dominio-propio.md`). La app vive en
[rollo-app/mobile](https://github.com/rollo-app/mobile) y la API en [rollo-app/backend](https://github.com/rollo-app/backend).

## Dominios

- **`rolloproject.com`** (canónico; la marca es "Rollo Project": `SITE_URL` en `scripts/build-site.mjs`, `og:url`, `og:image`, links entre páginas).
- **`somosrollo.com`** (primer dominio propio, usado unas horas el 11/11/2026): redirige a `rolloproject.com` desde Vercel.
- **`rollo.juanifraga.com`** (el dominio de antes, que tienen fijo los builds de la app hasta la 1.3.0): **redirige** a
  `rolloproject.com` desde Vercel (308), manteniendo la ruta y el fragmento, así siguen andando los links de amistad, el
  link mágico de mails viejos y los legales que abren esos builds. Como Apple no sigue redirecciones para bajar el
  `apple-app-site-association`, en esos builds los links abren primero Safari y la página abre la app (`rollo://`), en vez
  de abrirla directo. Se puede apagar del todo cuando casi nadie use builds anteriores a la 1.4.0. El DNS sigue en
  Cloudflare, con los registros en "DNS only", apuntando a Vercel. Hasta el 11/11/2026 lo servía el Worker `rollo-site`.
- **`somosrollo.com`** (primer dominio propio, usado unas horas el 11/11/2026): redirige a `rolloproject.com` desde Vercel.
- **`rollo.juanifraga.com`** sirve **lo mismo** y no se saca: los builds de la app ya instalados declaran ese dominio para
  Universal Links, y los mails y links de amistad ya mandados apuntan ahí. Los dos son dominios del mismo proyecto de Vercel
  y publican el mismo `/.well-known/apple-app-site-association`. El DNS sigue en Cloudflare (registros en "DNS only", sin el
  proxy naranja, apuntando a Vercel).

## Deploy (Vercel)

Proyecto de Vercel conectado a este repo (misma cuenta que `front-admin`): cada push a `main` publica en producción y cada
PR tiene su preview. La config está en `vercel.json` (sin framework: `npm ci`, `npm run build`, sirve `dist/` tal cual) y el
header `Content-Type: application/json` del archivo de Universal Links, que no tiene extensión. Vercel sirve los estáticos
con soporte de rangos (lo que necesita Safari para reproducir el video del hero). Hasta el 11/11/2026 el sitio corría en un
Worker de Cloudflare (`rollo-site`).

## Qué hay

Solo archivos estáticos: la home es la **landing** corta (hero con el video del celular + 2 secciones, mapa y revelado,
con una captura de la app cada una + cierre; badge oficial "Descárgalo en el App Store"), `/support` (preguntas frecuentes y
contacto; `/#soporte` cae en el link a esa página), `/privacy`, `/terms`, `/friends` (respaldo del link de amistad:
código, "Abrir Rollo" y bajar la app, sin redirigir) y `/login` (el link mágico del mail; script inline, sin pedidos a ningún
lado, con su CSP; solo abre `rollo://login?token=…&email=…` y borra el fragmento de la barra). Los textos legales se escriben
**solo** en `docs/legal/*.md`; `scripts/build-site.mjs` arma el HTML en `dist/` (la home vive en `scripts/site/home.mjs`,
los tokens de color en `scripts/site/tokens.mjs`). Son las URLs de privacidad (`/privacy`), soporte (`/support`) y marketing de App Store Connect. **Las rutas van en inglés**; las viejas en español (`/entrar`, `/soporte`, `/privacidad`, `/terminos`) redirigen (308, `redirects` de `vercel.json`) porque las usan mails ya mandados y builds de la app hasta la 1.3.0.

- **Botón de la home:** la app está en la App Store, así que `STORE_MODE` es `"appstore"` por defecto (`SITE_STORE_MODE=beta`
  vuelve al botón de TestFlight). El botón es el badge oficial de Apple (`scripts/site/app-store-badge.svg`, negro, es-MX, bajado de
  `toolbox.marketingtools.apple.com/api/v2/badges/download-on-the-app-store/black/es-mx`; no se dibuja a mano) y apunta a
  `APP_STORE_URL` (`https://apps.apple.com/app/id6825843502`, sin país). Sin el badge o sin `APP_STORE_URL` el build falla; la ruta
  del badge se puede pisar con `SITE_APP_STORE_BADGE` (lo usa el test). El deploy no setea `SITE_STORE_MODE`.
- **Video del hero:** proyecto Remotion en `video/` (paquete aparte, con su `package.json`): escenas que recrean la app con las
  fotos del viaje de Juani (cámara, mapa real, revelado, galería, perfil y momento). Las fotos no entran al repo
  (`npm run photos -- <zip>` en `video/` las prepara en una carpeta ignorada). `npm run render` deja `hero.mp4`, `hero.webm`,
  `hero-poster.jpg`, `map.jpg` y `reveal.jpg` en `scripts/site/` (se commitean); `npm run stills` solo las dos capturas. Con
  "Reducir movimiento" queda el póster. El mapa usa **una copia** del estilo de la app (`video/src/map/style.ts` +
  `positron.json`, de `mobile/src/features/map/`): si cambia la paleta de la app, copiar los dos archivos de nuevo.
- **Reel "Qué es Rollo"** (redes, no el sitio): composición `Reel` del mismo proyecto Remotion (`video/src/reel/`), 1080×1920, 22 s
  a 120 BPM: todos los cortes, textos y sonidos caen en múltiplos de 15 cuadros (`video/src/reel/beats.ts`, con tests). La música y los
  efectos se sintetizan en JS (`video/scripts/reel-audio.mjs`, sin samples ni licencias). `npm run reel` en `video/` (con las fotos ya
  preparadas) deja `out/reel-que-es-rollo.mp4`; el video no se commitea (lleva fotos de los amigos de Juani). Los carruseles de
  Instagram (1080×1350, un cuadro por slide) están en `video/src/carousel/`; `npm run carousels` deja los PNG en `out/carousels/`.
- **Animaciones:** Motion (`animate`, `inView`) empaquetado con esbuild en `/motion.js` (servido desde el sitio, sin CDN) +
  `scripts/site/landing.js`. Con "Reducir movimiento" o sin JS la página queda en su estado final. Ojo: en Motion no animar a
  `transform: "none"` (lo vuelve una matriz de escala 0); usar `y`.
- **Evento `/join/<CÓDIGO>`:** `vercel.json` reescribe `/join/:code` a la función `api/join` (ver "Vista previa del link" abajo), que sirve `join/index.html`; el script (con hash en el CSP) lee el código del path, muestra código y "Abrir Rollo" (`rollo://join/<CÓDIGO>`) y pide `GET https://api.rolloproject.com/events/<CÓDIGO>` (nombre, portada, `revealed`; 404 = "no es de un evento"). El CSP permite solo ese `connect-src` e `img-src`. **Sin beacon de analytics** (como `/login`): el código del path es una credencial para unirse y no debe quedar en las URLs de las vistas. Sin JS solo se ve el link a la App Store (el código está en el path, no se puede leer sin script). **Sin la app, directo al App Store:** en iPhone, en un navegador de verdad (User-Agent con `iPhone` o `iPad`, con `Safari/` y sin `Instagram` ni `FBAN`), el script salta al link de la tienda. Con la app instalada iOS abre el link en la app y la página no se carga, así que cargarla ahí casi siempre quiere decir que la app no está. Salta solo en una visita nueva (`performance.navigation.type === 0`: una recarga, "atrás" o una pestaña restaurada no cuentan) y una vez por pestaña (marca `rollo.store` en `sessionStorage`). Salta al final, con el rollo y la portada ya en la página y después del `load`, o a los 1,5 s: irse cancela lo que todavía se está cargando. Un código que la API no conoce no salta. Dentro de Instagram y Facebook la página se carga aunque tengas la app, así que ahí, en iPad con Safari (dice Macintosh y Apple le contesta la ficha web), en Android y en computadoras se ve la página como siempre.
- **Vista previa del link `/join/<CÓDIGO>` (WhatsApp, iMessage, Instagram):** los crawlers no corren JS, así que las etiquetas
  salen del servidor. Hay dos funciones de Vercel (Node, handler `GET(request)`), con la lógica en `api/_lib/` (el `_` evita que
  Vercel la publique):
  - `api/join.ts` toma `dist/join/index.html` (empaquetado con `includeFiles`), pide `GET /events/<CÓDIGO>?any=1` a la API
    (1,5 s máximo) y cambia el bloque `<!--og-->…<!--/og-->`, `<title>` y `meta description` por los del rollo: `og:url` con el
    código y `og:image` → `/api/og/join/<CÓDIGO>?v=<hash>` (el hash cambia si cambia nombre, portada, fechas o gente, para que
    las apps pidan la imagen de nuevo). Si el código no tiene formato, la API dice 404/429 o tarda, sirve la página tal cual
    (`og.png`). Caché del CDN 5 min.
  - `api/og/join/[code].ts` dibuja la tarjeta 1200×630 con **satori + resvg** (portada con velo y encuadrada con `coverFocusY`, "Te invitaron a", nombre,
    fecha y gente; sin portada, degradé cobalto; Inter latin + latin-ext de `@fontsource/inter`, sin emoji porque Inter no los tiene) y la manda en **JPEG**: un PNG sobre una foto
    pesa ~900 KB y WhatsApp no muestra imágenes de más de ~300 KB. Sin vista previa: 302 a `/og.png`. No se usa `@vercel/og`
    (la 1.0.3 no arranca en Node ESM).
  - **Ojo:** la API limita por IP y bloquea 60 s una IP con más de 20 códigos inexistentes por minuto; las funciones salen por
    pocas IPs, así que un bot probando códigos puede dejar los links con la imagen genérica un rato. Si la API falla
    (timeout, 429, 5xx), el HTML genérico queda en caché solo 1 min.
  - **Qué manda la API en producción:** hasta que se publique `develop` del backend, `main` contesta solo eventos y solo
    `{ name, coverUrl, revealed, groups }`: la tarjeta sale con nombre y portada, sin fecha ni gente, y los rollos comunes
    caen a la imagen genérica. Con la API nueva (`any=1`, fechas, `memberCount`) se completan solas. Un evento muestra solo el
    día en que empieza (como la tarjeta de Stories); un rollo común, el rango.
- **Analytics:** Cloudflare Web Analytics (sin cookies, solo vistas). El token (público) está en `CF_ANALYTICS_TOKEN` de
  `build-site.mjs`; `SITE_CF_ANALYTICS_TOKEN=""` arma sin beacon (lo usan los tests). El beacon va en todas las páginas menos
  `/login`; en `/friends` el CSP suma `static.cloudflareinsights.com` solo cuando hay token. **Pendiente:** el sitio de Web
  Analytics está dado de alta para `rollo.juanifraga.com`; sumar `rolloproject.com`.
- **QR en desktop:** el hero lleva un QR inline (`qrcode`, generado en el build) con "Escaneá con tu iPhone"; solo en pantallas
  anchas con mouse (`hover:hover` + `pointer:fine`).
- **Smart App Banner:** con `STORE_MODE === "appstore"` la home suma `apple-itunes-app` (app-id 6825843502).
- **Imagen para compartir:** `npm run og` regenera `scripts/site/og.png` (1200×630, `scripts/build-og.mjs`); se commitea.
- **Universal Links:** `/.well-known/apple-app-site-association` (`application/json` vía `_headers`) con el app ID
  `UXHNAR4HYC.com.juanifraga.rollo.app`, para `/login`, `/friends` y `/join/*`.

Contacto: `support@rolloproject.com` (Email Routing de Cloudflare → Gmail de Juani).

## Cómo trabajamos

- **Idioma:** código, comentarios y descripciones de tests en **inglés**; textos del sitio, commits y PRs en español.
- **TDD:** primero el test, verlo fallar, código mínimo. Tests en `scripts/__tests__/` con **Vitest** (`npm test`; arman el sitio
  en una carpeta temporal y miran el HTML). Los del video: `npm test` dentro de `video/`.
- **Ramas:** `develop` es la default; features en `feature/*`, vuelven por PR con CI en verde. `main` es lo publicado.
- `.npmrc` con `legacy-peer-deps=true`, como en los otros repos.

```bash
npm test          # tests del sitio
npm run build     # arma dist/
npm run preview   # build + servirlo en local (npx serve)
npm run og        # regenera la imagen para compartir
```
