// Cartelera · actualización diaria del catálogo (Node 18 o superior).
//
// Uso:   node scripts/update.mjs            (España)
//        node scripts/update.mjs --max 300  (completa como mucho 300 fichas nuevas en esta pasada)
//
// Lee data/es.json (el historial anterior), consulta la tienda de Apple, completa las fichas
// nuevas (reparto, resolución, idiomas, IMDb, FilmAffinity, Rotten Tomatoes) y escribe:
//   data/es.json  -> historial completo
//   data.js       -> lo que carga la app (window.CS_DATA = {...})
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
await import(path.join(ROOT, "core.js"));
const { updateCatalog, enrichItem, pool, sleep, ENRICH_VERSION, DAY } = globalThis.CSCore;
const { descubrir } = await import("./descubrir.mjs");

const args = process.argv.slice(2);
const MAX_ENRICH = +(args[args.indexOf("--max") + 1] || 0) || 2000;
// Tiempo máximo dedicado a completar fichas en cada pasada; lo que falte se hace en la siguiente.
const BUDGET_MIN = +(args[args.indexOf("--minutos") + 1] || 0) || 12;
// Tiempo para descubrir películas de la tienda que no salen en los rankings (ver descubrir.mjs).
const DISCOVER_MIN = +(args[args.indexOf("--descubrir") + 1] || 0) || 14;
const CC = "es";
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";

// Wikidata pide no hacer muchas consultas seguidas: como mucho unas 5 por segundo.
let wdNext = 0;
async function throttle(url){
  if (!url.includes("wikidata.org")) return;
  const wait = Math.max(0, wdNext - Date.now()); wdNext = Math.max(Date.now(), wdNext) + 220;
  if (wait) await sleep(wait);
}
async function req(url, as = "json", tries = 4) {
  for (let k = 0; k < tries; k++) {
    await throttle(url);
    try {
      const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 20000);
      const r = await fetch(url, { signal: ctl.signal, redirect: "follow",
        headers: { "User-Agent": UA, "Accept-Language": "es-ES,es;q=0.9", "Api-User-Agent": "CarteleraApp/1.0 (uso personal)" } });
      clearTimeout(to);
      if (r.ok) return as === "json" ? await r.json() : await r.text();
      if ([401, 403, 404, 410].includes(r.status)) return null;     // no reintentar: no va a cambiar
      if (r.status === 429) await sleep((+r.headers.get("retry-after") || 5) * 1000);
    } catch (e) {}
    await sleep(1000 * (k + 1));
  }
  return null;
}
// Si las fichas de Apple TV no responden desde el servidor, se dejan de pedir en esta pasada.
let appleOk = 0, appleFail = 0;
const http = {
  json: u => req(u, "json"),
  text: async u => {
    if (appleFail >= 15 && appleOk === 0) return null;
    const t = await req(u, "text", 2);
    if (t && t.length > 2000) appleOk++; else appleFail++;
    return t;
  },
};

const dataDir = path.join(ROOT, "data");
await fs.mkdir(dataDir, { recursive: true });
const file = path.join(dataDir, `${CC}.json`);
let db = {};
try { db = JSON.parse(await fs.readFile(file, "utf8")); } catch { console.log("Sin historial previo: primera ejecución."); }

const t0 = Date.now();
const bar = p => process.stdout.write(`\rCatálogo ${Math.round(p * 100)}%   `);
db.items = db.items || {};
// Arreglo de una vez: las películas descubiertas tras la primera vuelta se marcaron como recién llegadas
// (desde el 30 de diciembre). Las que no salen en los rankings ya estaban en la tienda.
if (!db.fixDiscover1) {
  const since = Date.parse("2026-12-30T08:50:00Z"); let n = 0;
  for (const i of Object.values(db.items)) if (i.firstSeen > since && !i.inChart) { i.firstSeen = 0; n++; }
  db.fixDiscover1 = true; console.log(`Corregidas ${n} películas marcadas como estreno por error.`);
}
const disc = await descubrir(db, { UA, dataDir, minutos: DISCOVER_MIN });
// Muchas consultas de precios: de 3 en 3 y con una pequeña pausa, para no saturar a Apple.
const st = await updateCatalog(db, { cc: CC, http, onProgress: bar, lookupPool: 3, lookupGap: 300 });
await disc.finish();
console.log(`\nCatálogo: ${Object.keys(db.items).length} películas (${st.feedsOk} rankings, ${st.checked}/${st.batches} consultas de precio).`);

// Enlace directo a la app Apple TV: la dirección final (tv.apple.com/...) a la que lleva cada ficha de iTunes.
// La app la abre con com.apple.tv:// para no pasar por una ventana de Safari. Solo se pide una vez por película.
{
  const list = Object.values(db.items).filter(i => i.url && !i.removedAt && !i.tv && i.tvFor !== i.url)
    .sort((a, b) => (b.inChart || 0) - (a.inChart || 0) || (b.release || 0) - (a.release || 0));
  const until = Date.now() + 6 * 60e3; let ok = 0, fail = 0;
  await pool(list.map(i => async () => {
    if (Date.now() > until || (fail >= 20 && ok === 0)) return;
    try {
      const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 15000);
      const go = method => fetch(i.url.replace(/\?.*$/, ""), { method, redirect: "follow", signal: ctl.signal, headers: { "User-Agent": UA, "Accept-Language": "es-ES,es;q=0.9" } });
      let r = await go("HEAD");
      if (r.status === 405 || r.status === 403) { r = await go("GET"); r.body?.cancel(); }
      clearTimeout(to);
      if (/^https:\/\/tv\.apple\.com\//.test(r.url)) { i.tv = r.url.replace(/[?#].*$/, ""); ok++; i.tvFor = i.url; }
      else if (r.ok) i.tvFor = i.url;          // no lleva a tv.apple.com: no volver a intentarlo
      else fail++;
    } catch { fail++; }
  }), 8);
  console.log(`Enlaces a la app Apple TV: ${ok} nuevos (${list.length} pendientes, ${fail} fallos).`);
}

// Lo que va en data.js (lo que la app carga al abrir): rankings, estrenos, ofertas y retiradas recientes.
// El resto del catálogo va en un índice ligero para el buscador (data/indice.js).
const now = Date.now();
function hasDeal(h){
  // Rebaja de al menos un 10 % frente al precio más alto de los últimos 90 días, o mínimo histórico.
  if (!h || h.length < 2) return false;
  const cur = h[h.length - 1][1];
  const win = h.filter(x => now - x[0] < 90 * DAY), before = h.filter(x => now - x[0] >= 90 * DAY).pop();
  const max = Math.max(...win.map(x => x[1]), before ? before[1] : -Infinity);
  return cur < max * .9 || (h.length > 2 && cur <= Math.min(...h.map(x => x[1])));
}
const featured = i => i.name && (
  (i.removedAt && now - i.removedAt < 60 * DAY) ||
  (!i.removedAt && ((i.inChart && now - i.inChart < 45 * DAY) || (i.release && now - i.release < 365 * DAY) ||
    (i.backAt && now - i.backAt < 30 * DAY) || hasDeal(i.ph) || hasDeal(i.rph))));

// Fichas por completar: primero las que están en los rankings y las más recientes.
const todo = Object.values(db.items)
  .filter(i => featured(i) && !i.removedAt && (!i.ext || i.ext.v !== ENRICH_VERSION || now - i.ext.at > (i.ext.imdb ? 60 : 7) * DAY))
  .sort((a, b) => (b.inChart || 0) - (a.inChart || 0) || (b.release || 0) - (a.release || 0))
  .slice(0, MAX_ENRICH);
let done = 0, ok = 0;
const deadline = Date.now() + BUDGET_MIN * 60e3;
await pool(todo.map(i => async () => {
  if (Date.now() > deadline) return;
  const ext = await enrichItem(i, { http, cc: CC });
  if (ext.imdb || ext.cast?.length) ok++;
  process.stdout.write(`\rFichas ${++done}/${todo.length} (con datos: ${ok})   `);
  await sleep(250);
}), 4);
console.log(`\nFichas de Apple TV leídas: ${appleOk}, fallidas: ${appleFail}.`);
console.log(done < todo.length ? `\nTiempo agotado: ${todo.length - done} fichas quedan para la próxima pasada.` : "");

db.updated = Date.now();
const all = Object.values(db.items).filter(i => i.name);
const feat = all.filter(featured);
const featIds = new Set(feat.map(i => i.id));
// Historial completo, sin los textos largos de las que no están destacadas (se vuelven a pedir cada pasada).
const slim = {};
for (const i of Object.values(db.items)) {
  if (featIds.has(i.id)) { slim[i.id] = i; continue; }
  const { desc, trailer, ...rest } = i; slim[i.id] = rest;
}
await fs.writeFile(file, JSON.stringify({ ...db, items: slim }));
// data.js: lo que carga la app al abrir. Se puede abrir directamente desde el disco (sin servidor).
const out = {};
for (const i of feat) out[i.id] = i.desc && i.desc.length > 420 ? { ...i, desc: i.desc.slice(0, 400).replace(/\s+\S*$/, "") + "…" } : i;
const live = all.filter(i => !i.removedAt);
await fs.writeFile(path.join(ROOT, "data.js"), "window.CS_DATA=" + JSON.stringify({ ...db, items: out, total: live.length }) + ";\n");
// Índice para buscar en todo el catálogo: [id, título, año, compra HD, alquiler].
const rows = live.map(i => [i.id, i.name, i.release ? new Date(i.release).getUTCFullYear() : 0, i.hd ?? null, i.rent ?? null]);
await fs.writeFile(path.join(dataDir, "indice.js"), "window.CS_INDEX=" + JSON.stringify({ updated: db.updated, rows }) + ";\n");
console.log(`Destacadas en data.js: ${feat.length}. En el buscador: ${rows.length}.`);
console.log(`Listo en ${Math.round((Date.now() - t0) / 1000)} s. Archivos: data/${CC}.json y data.js`);
