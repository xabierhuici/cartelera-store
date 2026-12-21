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

const args = process.argv.slice(2);
const MAX_ENRICH = +(args[args.indexOf("--max") + 1] || 0) || 2000;
// Tiempo máximo dedicado a completar fichas en cada pasada; lo que falte se hace en la siguiente.
const BUDGET_MIN = +(args[args.indexOf("--minutos") + 1] || 0) || 30;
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
const st = await updateCatalog(db, { cc: CC, http, onProgress: bar });
console.log(`\nCatálogo: ${Object.keys(db.items).length} películas (${st.feedsOk} rankings, ${st.checked}/${st.batches} consultas de precio).`);

// Enlace directo a la app Apple TV: la dirección final (tv.apple.com/...) a la que lleva cada ficha de iTunes.
// La app la abre con com.apple.tv:// para no pasar por una ventana de Safari. Solo se pide una vez por película.
{
  const list = Object.values(db.items).filter(i => i.url && !i.removedAt && i.tvFor !== i.url)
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

// Fichas por completar: primero las que están en los rankings y las más recientes.
const now = Date.now();
const todo = Object.values(db.items)
  .filter(i => i.name && !i.removedAt && (!i.ext || i.ext.v !== ENRICH_VERSION || now - i.ext.at > (i.ext.imdb ? 60 : 7) * DAY))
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
await fs.writeFile(file, JSON.stringify(db));
// data.js: lo que carga la app. Se puede abrir directamente desde el disco (sin servidor).
await fs.writeFile(path.join(ROOT, "data.js"), "window.CS_DATA=" + JSON.stringify(db) + ";\n");
console.log(`Listo en ${Math.round((Date.now() - t0) / 1000)} s. Archivos: data/${CC}.json y data.js`);
