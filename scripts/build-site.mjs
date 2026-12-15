// Builds the static public site (home, support and legal pages) into site/dist.
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import QRCode from "qrcode";
import { marked } from "marked";
import { homeCss, homeHtml } from "./site/home.mjs";
import { tokensCss } from "./site/tokens.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = process.env.SITE_DIST ?? join(root, "dist");

// Canonical URL (og:url, og:image, links between pages). rollo.juanifraga.com serves the same site too (site/wrangler.jsonc):
// old app builds, sent emails and shared friend links point there.
const SITE_URL = "https://rolloproject.com";
// The app is on the App Store: the button is the official badge (scripts/site/app-store-badge.svg, from Apple's marketing
// toolbox, es-MX). The deploy does not set SITE_STORE_MODE, so this default is what ships; "beta" brings back TestFlight.
/** @type {"beta" | "appstore"} */
const STORE_MODE = process.env.SITE_STORE_MODE ?? "appstore";
const TESTFLIGHT_URL = "https://testflight.apple.com/join/Q557gZkR";
// No country in the path: Apple opens the store of whoever taps it.
const APP_STORE_URL = "https://apps.apple.com/app/id6825843502";
// Cloudflare Web Analytics (cookieless, page views only); public token from the Web Analytics site. SITE_CF_ANALYTICS_TOKEN=""
// builds without it (the tests do). Never added to /login (strict CSP, no third-party requests).
const CF_ANALYTICS_TOKEN = (process.env.SITE_CF_ANALYTICS_TOKEN ?? "773f8a15b710464095838f919b7389d8") || null;
const APP_STORE_BADGE = process.env.SITE_APP_STORE_BADGE ?? join(root, "scripts", "site", "app-store-badge.svg");

if (STORE_MODE !== "beta" && STORE_MODE !== "appstore") throw new Error(`Unknown SITE_STORE_MODE: ${STORE_MODE}`);
if (STORE_MODE === "appstore") {
  if (!existsSync(APP_STORE_BADGE)) {
    throw new Error("Missing scripts/site/app-store-badge.svg (official Apple badge) for STORE_MODE=appstore");
  }
  if (!APP_STORE_URL) throw new Error("Missing APP_STORE_URL for STORE_MODE=appstore");
}

const logo = (size) => `<svg class="logo" width="${size}" height="${size}" viewBox="14 14 76 76" aria-hidden="true">
<circle cx="60" cy="60" r="34" fill="currentColor" fill-opacity="0.18"/>
<circle cx="66" cy="54" r="24" fill="currentColor" fill-opacity="0.38"/>
<circle cx="71" cy="49" r="14" fill="currentColor"/></svg>`;

const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
<rect width="120" height="120" rx="26" fill="#F2F0EB"/>
<circle cx="60" cy="60" r="34" fill="#3155F5" fill-opacity="0.18"/>
<circle cx="66" cy="54" r="24" fill="#3155F5" fill-opacity="0.38"/>
<circle cx="71" cy="49" r="14" fill="#3155F5"/></svg>`;

const css = `
${tokensCss}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--fg);font:17px/1.6 -apple-system,BlinkMacSystemFont,"Helvetica Neue",sans-serif}
.wrap{max-width:680px;margin:0 auto;padding:24px 16px 48px}
a{color:var(--tint)}
header.top{margin-bottom:32px}
header.top a{display:inline-flex;align-items:center;gap:10px;color:var(--fg);text-decoration:none;font-weight:600;font-size:19px}
.logo{color:var(--tint);flex:none}
h1{font-size:28px;line-height:1.2;margin:0 0 16px}
h2{font-size:21px;line-height:1.3;margin:36px 0 8px}
h3{font-size:17px;margin:24px 0 4px}
p,ul,ol{margin:0 0 14px}
li{margin-bottom:6px}
hr{border:0;border-top:1px solid var(--rule);margin:28px 0}
.tagline{font-family:ui-serif,"New York",Georgia,serif;font-size:22px;line-height:1.35;margin:0 0 8px}
.brand{display:flex;align-items:center;gap:14px;margin:8px 0 20px}
.brand h1{margin:0;font-size:34px}
.faq h3{font-weight:600}
footer{margin-top:48px;padding-top:16px;border-top:1px solid var(--rule);color:var(--muted);font-size:14px}
footer a{color:var(--muted)}
table{border-collapse:collapse;display:block;overflow-x:auto;max-width:100%;margin:0 0 14px}
th,td{border-bottom:1px solid var(--rule);padding:6px 10px 6px 0;text-align:left;vertical-align:top}
code{font-family:ui-monospace,Menlo,monospace;font-size:15px}
.btn{display:block;text-align:center;background:var(--tint);color:#fff;text-decoration:none;font-weight:600;font-size:19px;padding:16px 24px;border-radius:999px;margin:24px 0 16px}
.muted{color:var(--muted)}
`;

// Who provides the service; shown only on the landing.
const provider = `
<p>Rollo Project es un servicio de Fraga Mailhos Juan Ignacio, RUT&nbsp;220129690012 &middot; Montevideo, Uruguay &middot; <a href="tel:+59898270620">098&nbsp;270&nbsp;620</a> &middot; <a href="mailto:hello@rolloproject.com">hello@rolloproject.com</a></p>`;

const footer = (extra = "") => `<footer><p>&copy; 2026 Rollo Project &middot; Uruguay</p>
<p><a href="/privacy">Privacidad</a> &middot; <a href="/terms">T&eacute;rminos</a> &middot; <a href="/support">Soporte</a></p>${extra}</footer>`;

const beacon = CF_ANALYTICS_TOKEN
  ? `<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='${JSON.stringify({ token: CF_ANALYTICS_TOKEN })}'></script>\n`
  : "";

// Inline SVG QR for the store link: dark modules in currentColor (adapts to light/dark), 4-module quiet zone.
const qrSvg = (url) => {
  const { modules } = QRCode.create(url, { errorCorrectionLevel: "M" });
  const n = modules.size;
  const quiet = 4;
  let d = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (modules.get(x, y)) d += `M${x + quiet} ${y + quiet}h1v1h-1z`;
  const size = n + quiet * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="112" height="112" shape-rendering="crispEdges" aria-hidden="true"><path fill="currentColor" d="${d}"/></svg>`;
};

const page = ({ title, description, body, header = true, head = "", css: styles = css, wide = false, analytics = true, footerExtra = "" }) => `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="description" content="${description}">
<meta name="color-scheme" content="light dark">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<style>${styles}</style>
${head}</head>
<body>
<div class="wrap${wide ? " wide" : ""}">
${header ? `<header class="top"><a href="/">${logo(28)}<span>Rollo Project</span></a></header>` : ""}
<main>
${body}
</main>
${footer(footerExtra)}
</div>
${analytics ? beacon : ""}</body>
</html>
`;

const write = (path, content) => {
  const file = join(dist, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
};

const legal = (name) =>
  marked
    .parse(readFileSync(join(root, "docs", "legal", `${name}.md`), "utf8"))
    .replaceAll('href="privacidad.md"', 'href="/privacy"')
    .replaceAll('href="terminos.md"', 'href="/terms"');

const home = homeHtml({
  storeMode: STORE_MODE,
  testflightUrl: TESTFLIGHT_URL,
  appStoreUrl: APP_STORE_URL,
  siteUrl: SITE_URL,
  qr: { svg: qrSvg(STORE_MODE === "appstore" ? APP_STORE_URL : TESTFLIGHT_URL), url: STORE_MODE === "appstore" ? APP_STORE_URL : TESTFLIGHT_URL },
});
write("index.html", page({
  title: "Rollo Project · Fotos en grupo para iPhone",
  description: "Un rollo de fotos compartido con tus amigos para el viaje, el casamiento o la última semana de facu. Nadie las ve hasta el revelado.",
  body: home.body,
  head: home.head,
  css: homeCss,
  wide: true,
  footerExtra: provider,
}));
await build({
  entryPoints: [join(root, "scripts", "site", "motion-entry.mjs")],
  bundle: true,
  minify: true,
  format: "iife",
  globalName: "Motion",
  outfile: join(dist, "motion.js"),
});
copyFileSync(join(root, "scripts", "site", "landing.js"), join(dist, "landing.js"));
if (STORE_MODE === "appstore") copyFileSync(APP_STORE_BADGE, join(dist, "app-store-badge.svg"));
const HERO_DIR = process.env.SITE_HERO_DIR ?? join(root, "scripts", "site");
for (const name of ["hero.mp4", "hero.webm", "hero-poster.jpg", "map.jpg", "reveal.jpg"]) {
  if (!existsSync(join(HERO_DIR, name))) {
    throw new Error(`Missing ${name} in ${HERO_DIR}: render the hero video with \`npm run render\` (in video/)`);
  }
  copyFileSync(join(HERO_DIR, name), join(dist, name));
}
copyFileSync(join(root, "scripts", "site", "og.png"), join(dist, "og.png"));
const soporte = `<h2>Soporte</h2>
<p>Escribinos a <a href="mailto:support@rolloproject.com">support@rolloproject.com</a> y te respondemos.</p>
<div class="faq">
<h3>&iquest;C&oacute;mo me sumo a un rollo?</h3>
<p>Con el c&oacute;digo de 6 caracteres que te pasa alguien del rollo. Lo ingres&aacute;s en la app y listo.</p>
<h3>&iquest;C&oacute;mo borro mi cuenta?</h3>
<p>Desde Perfil &rarr; Ajustes &rarr; Borrar cuenta. Es definitivo: se borran tus fotos y videos de todos los rollos, tu membres&iacute;a, tus amistades, tu foto de perfil y tu email. Los detalles est&aacute;n en la <a href="/privacy">pol&iacute;tica de privacidad</a>.</p>
<h3>&iquest;C&oacute;mo denuncio una foto o bloqueo a alguien?</h3>
<p>Desde la app, en la foto o en el perfil de la persona. Tambi&eacute;n nos pod&eacute;s escribir a <a href="mailto:support@rolloproject.com">support@rolloproject.com</a>.</p>
<h3>&iquest;Hay versi&oacute;n para Android?</h3>
<p>Por ahora Rollo es solo para iPhone.</p>
</div>`;

write("support/index.html", page({
  title: "Soporte · Rollo Project",
  description: "Soporte de Rollo: preguntas frecuentes y contacto.",
  body: soporte,
}));
write("privacy/index.html", page({
  title: "Política de privacidad · Rollo Project",
  description: "Política de privacidad de Rollo.",
  body: legal("privacidad"),
}));
write("terms/index.html", page({
  title: "Términos de uso · Rollo Project",
  description: "Términos de uso de Rollo.",
  body: legal("terminos"),
}));
// The login email's button: https://rolloproject.com/login#t=<token>&e=<email>. The fragment never reaches
// any server; this page only hands it to the app (rollo://login) and wipes it from the address bar.
const loginScript = `(function () {
  var params = new URLSearchParams(location.hash.slice(1));
  var token = params.get("t");
  var email = params.get("e");
  history.replaceState(null, "", location.pathname + location.search);
  if (!token || !email) {
    document.getElementById("bad").hidden = false;
    return;
  }
  var deepLink = "rollo://login?token=" + encodeURIComponent(token) + "&email=" + encodeURIComponent(email);
  document.getElementById("open").href = deepLink;
  document.getElementById("ok").hidden = false;
  location.href = deepLink;
})();`;

const loginPage = `<h1>Entrar a Rollo</h1>
<div id="ok" hidden>
<a id="open" class="btn" href="#">Abrir Rollo</a>
<p class="muted">Si la app no se abri&oacute;, toc&aacute; el bot&oacute;n. Ten&eacute;s que abrirlo en el iPhone donde est&aacute; Rollo.</p>
</div>
<div id="bad" hidden>
<p>Este link no es v&aacute;lido. Ped&iacute; un c&oacute;digo nuevo desde la app.</p>
</div>
<noscript><p>Este link no es v&aacute;lido. Ped&iacute; un c&oacute;digo nuevo desde la app.</p></noscript>
<script>${loginScript}</script>`;

write("login/index.html", page({
  title: "Entrar · Rollo Project",
  description: "Entrá a Rollo con el link del mail.",
  body: loginPage,
  analytics: false,
  head: [
    // Only this page's own script runs and nothing can be fetched or sent: the token never leaves the phone.
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${createHash("sha256").update(loginScript).digest("base64")}'; style-src 'unsafe-inline'; img-src 'self'; connect-src 'none'; form-action 'none'; base-uri 'none'">`,
    `<meta name="referrer" content="no-referrer">`,
    `<meta name="robots" content="noindex">`,
    "",
  ].join("\n"),
}));
// Friend link: https://rolloproject.com/friends#<CODE>. With the app installed (production build) iOS opens it
// through Universal Links and this page is never shown; it is the fallback for people without the app, old builds
// and computers. No auto-redirect (Safari errors if the app is missing) and the fragment stays: the code isn't secret.
const friendsScript = `(function () {
  var match = /^#([A-Za-z0-9]{8})$/.exec(location.hash);
  if (!match) {
    document.getElementById("bad").hidden = false;
    return;
  }
  var code = match[1].toUpperCase();
  document.getElementById("code").textContent = code;
  document.getElementById("open").href = "rollo://friends/" + code;
  document.getElementById("ok").hidden = false;
})();`;

const storeHref = STORE_MODE === "appstore" ? APP_STORE_URL : TESTFLIGHT_URL;
const friendsInvalid = `<p>Este link no es v&aacute;lido. Pedile a tu amigo que te mande uno nuevo.</p>`;
const friends = `<h1>Te invitaron a Rollo</h1>
<div id="ok" hidden>
<p>Abr&iacute; el link en el iPhone donde ten&eacute;s Rollo.</p>
<a id="open" class="btn" href="#">Abrir Rollo</a>
<p class="muted">&iquest;Todav&iacute;a no ten&eacute;s Rollo? <a href="${storeHref}">Bajala ac&aacute;</a>. Cuando armes tu perfil, escrib&iacute; este c&oacute;digo en &laquo;&iquest;Te invit&oacute; un amigo?&raquo;: <strong id="code"></strong>. Vale una hora.</p>
</div>
<div id="bad" hidden>
${friendsInvalid}
<p class="muted"><a href="${storeHref}">Bajar Rollo</a></p>
</div>
<noscript>${friendsInvalid}<p class="muted"><a href="${storeHref}">Bajar Rollo</a></p></noscript>
<script>${friendsScript}</script>`;

write("friends/index.html", page({
  title: "Sumate a Rollo · Rollo Project",
  description: "Te invitaron a ser amigos en Rollo.",
  body: friends,
  head: [
    // With the analytics beacon (this page only, not /login) the CSP also allows Cloudflare's script and its report endpoint.
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${createHash("sha256").update(friendsScript).digest("base64")}'${CF_ANALYTICS_TOKEN ? " https://static.cloudflareinsights.com" : ""}; style-src 'unsafe-inline'; img-src 'self'; connect-src ${CF_ANALYTICS_TOKEN ? "https://cloudflareinsights.com" : "'none'"}; form-action 'none'; base-uri 'none'">`,
    `<meta name="referrer" content="no-referrer">`,
    `<meta name="robots" content="noindex">`,
    // Link preview card (WhatsApp, iMessage): same image as the home.
    `<meta property="og:type" content="website">`,
    `<meta property="og:url" content="${SITE_URL}/friends">`,
    `<meta property="og:title" content="Te invitaron a Rollo">`,
    `<meta property="og:description" content="Sumate como amigo en Rollo.">`,
    `<meta property="og:image" content="${SITE_URL}/og.png">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    "",
  ].join("\n"),
}));
// Event link: https://rolloproject.com/join/<CODE> (vercel.json rewrites every /join/:code to this one file). With the app
// installed iOS opens it through Universal Links and this page is never shown. Otherwise the page reads the code from
// the path and asks the public API for the event (name, cover); if that fails it still shows the code and the store link.
const API_URL = "https://api.rolloproject.com";
const joinScript = `(function () {
  var API = ${JSON.stringify(API_URL)};
  var STORE = ${JSON.stringify(storeHref)};
  var $ = function (id) { return document.getElementById(id); };
  var match = /^\\/join\\/([A-Za-z0-9]{6})\\/?$/.exec(location.pathname);
  if (!match) {
    $("bad").hidden = false;
    return;
  }
  var code = match[1].toUpperCase();
  $("code").textContent = code;
  $("open").href = "rollo://join/" + code;
  $("ok").hidden = false;
  // With the app installed iOS opens this link in the app and the page never loads, so an iPhone browser showing it almost
  // always means no app: go to the store. Not inside Instagram or Facebook (their browser loads the page even with the app).
  // Only on a fresh visit, once per tab: a reload, a tab the browser restores (which loses sessionStorage but says
  // back_forward) or Back keep the page. It goes last, once the rollo is on the page (leaving cancels whatever is still
  // loading) and the page has loaded (so Back comes back here), or after 1.5 s.
  var ua = navigator.userAgent;
  var old = performance.navigation;
  var entry = performance.getEntriesByType && performance.getEntriesByType("navigation")[0];
  var fresh = old ? old.type === 0 : !!entry && entry.type === "navigate";
  var jump = false;
  try {
    jump = fresh && /iPhone|iPad/.test(ua) && /Safari\\//.test(ua) && !/Instagram|FBAN/.test(ua) && !sessionStorage.getItem("rollo.store");
  } catch (e) {}
  var waiting = 2; // the API's answer and the page's own load (plus the cover, if there is one)
  function go() {
    if (!jump) return;
    jump = false;
    try {
      sessionStorage.setItem("rollo.store", "1");
    } catch (e) {
      return;
    }
    location.href = STORE;
  }
  function done() {
    if (--waiting === 0) go();
  }
  if (jump) {
    setTimeout(go, 1500);
    if (document.readyState === "complete") done();
    else window.addEventListener("load", done);
  }
  // any=1: also answer for a regular rollo (without it only events do, so builds that read any 200 as an event keep working).
  fetch(API + "/events/" + code + "?any=1").then(function (res) {
    if (res.status === 404) {
      jump = false;
      $("ok").hidden = true;
      $("bad").hidden = false;
      return null;
    }
    return res.ok ? res.json() : null;
  }).then(function (event) {
    if (!event || typeof event.name !== "string") return;
    $("name").textContent = event.name;
    $("name").hidden = false;
    $("title").hidden = true;
    // type "trip" is a regular rollo (no groups); "event" or a missing type (older API) keeps the event copy.
    var isTrip = event.type === "trip";
    if (isTrip) {
      $("title").textContent = "Te invitaron a un rollo en Rollo";
      $("pick").hidden = true;
      $("revealed").textContent = "Este rollo ya se revel\u00f3.";
    }
    // description: text only (textContent keeps it inert; CSS pre-line keeps the line breaks). Null, empty or missing shows nothing.
    if (typeof event.description === "string" && event.description.trim() !== "") {
      $("description").textContent = event.description;
      $("description").hidden = false;
    }
    if (typeof event.coverUrl === "string" && /^\\/covers\\/[A-Za-z0-9._\\/-]+$/.test(event.coverUrl) && event.coverUrl.indexOf("..") === -1) {
      if (jump) {
        waiting++;
        $("cover").onload = $("cover").onerror = done;
      }
      $("cover").src = API + event.coverUrl;
      $("cover").hidden = false;
    }
    // memberCount: a number (5+) or null (fewer than 5). Missing or invalid (an older API) shows nothing.
    var n = event.memberCount;
    var validCount = typeof n === "number" && Number.isInteger(n) && n >= 0;
    if (!event.revealed && (validCount || n === null)) {
      $("count").textContent = validCount ? n + " personas ya se unieron" : "S\u00e9 de los primeros en unirte";
      $("count").hidden = false;
    }
    if (event.revealed) {
      $("pick").hidden = true;
      $("revealed").hidden = false;
    }
  }).catch(function () {}).then(done);
})();`;

const joinInvalid = `<p>Este c&oacute;digo no es v&aacute;lido.</p>`;
const joinStore = STORE_MODE === "appstore"
  ? `<a class="store" href="${storeHref}"><img src="/app-store-badge.svg" alt="Desc&aacute;rgalo en el App Store" width="156" height="52"></a>`
  : `<a href="${storeHref}">Bajar Rollo</a>`;
const joinPage = `<img id="cover" class="cover" alt="" hidden>
<h1 id="title">Te invitaron a Rollo</h1>
<h1 id="name" hidden></h1>
<p id="description" class="description" hidden></p>
<p id="count" class="count muted" hidden></p>
<div id="ok" hidden>
<p id="pick">Abr&iacute; Rollo para elegir tu grupo.</p>
<p id="revealed" hidden>Este evento ya se revel&oacute;.</p>
<a id="open" class="btn" href="#">Abrir Rollo</a>
<p>${joinStore}</p>
<p class="muted">Si reci&eacute;n la instalaste, entr&aacute; con este c&oacute;digo en &laquo;Unirme&raquo;:</p>
<p class="code" id="code"></p>
</div>
<div id="bad" hidden>
${joinInvalid}
<p>${joinStore}</p>
</div>
<noscript><p>Abr&iacute; este link en el iPhone donde ten&eacute;s Rollo, o bajate la app y entr&aacute; con el c&oacute;digo que te pasaron en &laquo;Unirme&raquo;.</p><p>${joinStore}</p></noscript>
<script>${joinScript}</script>`;

// No analytics beacon here (like /login): the event code in the path is a join credential and must not reach page-view URLs.
write("join/index.html", page({
  analytics: false,
  title: "Sumate en Rollo · Rollo Project",
  description: "Te invitaron a Rollo.",
  body: joinPage,
  css: `${css}.cover[hidden]{display:none}
.cover{display:block;width:100%;max-height:320px;object-fit:cover;border-radius:16px;margin:0 0 20px}
.description[hidden]{display:none}
.description{white-space:pre-line;overflow-wrap:anywhere;margin:-8px 0 20px}
.count[hidden]{display:none}
.count{font-variant-numeric:tabular-nums;margin:-8px 0 20px}
.code{font:700 40px/1.1 ui-monospace,Menlo,monospace;letter-spacing:.12em;margin:0 0 14px}
.store img{display:block}`,
  head: [
    // The one network call is the public events API; the cover comes from the same host.
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${createHash("sha256").update(joinScript).digest("base64")}'; style-src 'unsafe-inline'; img-src 'self' ${API_URL}; connect-src ${API_URL}; form-action 'none'; base-uri 'none'">`,
    `<meta name="referrer" content="no-referrer">`,
    `<meta name="robots" content="noindex">`,
    // api/join.ts swaps what is between these markers (and <title>, meta description) for the rollo's own tags.
    `<!--og-->`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:url" content="${SITE_URL}/join">`,
    `<meta property="og:title" content="Te invitaron a Rollo">`,
    `<meta property="og:description" content="Sumate en Rollo.">`,
    `<meta property="og:image" content="${SITE_URL}/og.png">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<!--/og-->`,
    "",
  ].join("\n"),
}));
// Universal Links: only the production app (team + bundle id). Fragments are allowed by default.
write(".well-known/apple-app-site-association", JSON.stringify({
  applinks: {
    details: [{
      appIDs: ["UXHNAR4HYC.com.juanifraga.rollo.app"],
      components: [
        { "/": "/login", comment: "Magic link from the login email" },
        { "/": "/login/" },
        { "/": "/friends", comment: "Friend link" },
        { "/": "/friends/" },
        { "/": "/join/*", comment: "Rollo or event link" },
      ],
    }],
  },
}, null, 2) + "\n");
// Cloudflare Workers Static Assets: the extensionless AASA file must be served as JSON.
write("404.html", page({
  title: "No encontrada · Rollo Project",
  description: "Esta página no existe.",
  body: `<h1>No encontramos esa p&aacute;gina</h1><p><a href="/">Volver al inicio</a></p>`,
}));
write("favicon.svg", favicon);
console.log(`site built in ${dist}`);
