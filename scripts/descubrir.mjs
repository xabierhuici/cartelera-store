// Cartelera · descubrir el catálogo completo de la tienda española.
//
// Los rankings de iTunes solo enseñan unas 100 películas por género. Para tener todas, se usan los
// mapas del sitio (sitemaps) públicos de tv.apple.com, que listan cada película con su ficha. De cada
// ficha española se saca su número de la tienda de iTunes ("adamId"); con ese número, la consulta
// normal de precios (lookup) ya da título, precios y carátula.
//
// Es un trabajo largo (decenas de miles de fichas), así que se hace por partes en cada pasada y el
// progreso se guarda en data/descubrir.json:
//   m[umc] = [slug, estado, cuándo se miró]
//   estado: 0 = sin mirar · >0 = número de iTunes · -1 = la ficha no es de la tienda · -2 = no se vende en España
import fs from "node:fs/promises";
import path from "node:path";
import zlib from "node:zlib";
import { Readable } from "node:stream";
import { StringDecoder } from "node:string_decoder";

const DAY = 864e5;
const INDEX = "https://tv.apple.com/sitemaps_tv_index_movie_1.xml";
const ADAM = /"adamId":"(\d+)"/;

export async function descubrir(db, { UA, dataDir, minutos = 14, log = console.log }) {
  const file = path.join(dataDir, "descubrir.json");
  let st = {};
  try { st = JSON.parse(await fs.readFile(file, "utf8")); } catch {}
  st.m = st.m || {};
  // Las fichas encontradas en la primera vuelta completa ya estaban en la tienda: no son estrenos.
  // (v[3] = 1 las marca así; las que aparezcan después sí cuentan como llegadas nuevas.)
  if (!st.v2) { for (const v of Object.values(st.m)) v[3] = 1; st.v2 = true; }
  const H = { "User-Agent": UA, "Accept-Language": "es-ES,es;q=0.9" };
  const t0 = Date.now(), until = t0 + minutos * 60e3;

  // Descarga con límite de tiempo. Con "stop", deja de leer en cuanto aparece ese texto.
  async function get(url, { binary = false, stop = null, tries = 2 } = {}) {
    for (let k = 0; k < tries; k++) {
      const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 30000);
      try {
        const r = await fetch(url, { headers: H, signal: ctl.signal, redirect: "follow" });
        if (r.status === 404 || r.status === 410) return "";
        if (r.status === 429 || r.status >= 500) { await new Promise(s => setTimeout(s, 3000 * (k + 1))); continue; }
        if (!r.ok) return null;
        if (binary) return Buffer.from(await r.arrayBuffer());
        const dec = new TextDecoder(); let acc = "";
        for await (const chunk of r.body) {
          acc += dec.decode(chunk, { stream: true });
          if (stop && stop.test(acc)) break;
          if (acc.length > 4e6) break;
        }
        ctl.abort();
        return acc;
      } catch { await new Promise(s => setTimeout(s, 1500 * (k + 1))); }
      finally { clearTimeout(to); }
    }
    return null;
  }

  // Lee un mapa del sitio comprimido poco a poco (algunos ocupan cientos de MB descomprimidos)
  // y apunta las fichas españolas que aún no conocemos. Devuelve cuántas eran nuevas, o null si falló.
  const RE = /https:\/\/tv\.apple\.com\/es\/movie\/([^/"<\s]+)\/(umc\.cmc\.[a-z0-9]+)/g;
  async function scanSitemap(url) {
    for (let k = 0; k < 2; k++) {
      const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 180000);
      try {
        const r = await fetch(url, { headers: H, signal: ctl.signal });
        if (r.status === 404 || r.status === 410) return 0;
        if (!r.ok) { await new Promise(s => setTimeout(s, 3000 * (k + 1))); continue; }
        let src = Readable.fromWeb(r.body);
        if (/\.gz($|\?)/.test(url)) src = src.pipe(zlib.createGunzip());
        const dec = new StringDecoder("utf8"); let carry = "", n = 0;
        for await (const chunk of src) {
          const text = carry + dec.write(chunk);
          for (const m of text.matchAll(RE)) if (!st.m[m[2]]) { st.m[m[2]] = st.complete ? [m[1], 0, 0] : [m[1], 0, 0, 1]; n++; }
          carry = text.slice(-400);
        }
        return n;
      } catch { await new Promise(s => setTimeout(s, 2000 * (k + 1))); }
      finally { clearTimeout(to); }
    }
    return null;
  }

  // 1) Mapas del sitio: una vuelta completa cada 3 días, retomando donde se quedó la pasada anterior.
  if (!st.pass || (st.pass.done && Date.now() - st.pass.at > 3 * DAY)) {
    const idx = await get(INDEX);
    if (idx) st.pass = { at: Date.now(), files: [...idx.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]), next: 0, done: false };
  }
  let nuevas = 0;
  const mapsUntil = Date.now() + Math.min(6, minutos / 2) * 60e3;
  if (st.pass && !st.pass.done) {
    const P = st.pass;
    while (P.next < P.files.length && Date.now() < mapsUntil) {
      const chunk = P.files.slice(P.next, P.next + 4);
      for (const n of await Promise.all(chunk.map(scanSitemap))) if (n) nuevas += n;
      P.next += chunk.length;
    }
    if (P.next >= P.files.length) { P.done = true; P.at = Date.now(); st.complete = true; }
    log(`Mapas de Apple TV: ${P.next}/${P.files.length} leídos, ${nuevas} películas nuevas en España (${Object.keys(st.m).length} en total).`);
  }

  // 2) Fichas sin mirar (y las que no eran de la tienda, cada 30 días): buscar su número de iTunes.
  const now = Date.now();
  const todo = Object.entries(st.m).filter(([, v]) => v[1] === 0 || (v[1] < 0 && now - v[2] > 30 * DAY));
  let ok = 0, none = 0, fail = 0;
  const workers = Array.from({ length: 6 }, async () => {
    while (todo.length && Date.now() < until && !(fail >= 30 && ok === 0)) {
      const [umc, v] = todo.shift();
      const html = await get(`https://tv.apple.com/es/movie/${v[0]}/${umc}`, { stop: ADAM });
      if (html === null) { fail++; continue; }
      const m = html.match(ADAM);
      v[2] = Date.now();
      if (m) { v[1] = +m[1]; ok++; } else { v[1] = -1; none++; }
    }
  });
  await Promise.all(workers);
  const pend = Object.values(st.m).filter(v => v[1] === 0).length;
  log(`Fichas de Apple TV revisadas: ${ok} de la tienda, ${none} de otros servicios, ${fail} fallos; quedan ${pend} por revisar.`);

  // 3) Las nuevas de la tienda entran en el catálogo; la consulta de precios completa el resto.
  //    Mientras dura la primera vuelta no cuentan como "estrenos" (ya estaban en la tienda).
  let added = 0;
  for (const [umc, v] of Object.entries(st.m)) {
    if (!(v[1] > 0)) continue;
    const id = String(v[1]);
    if (db.items[id]) continue;
    db.items[id] = { id, tv: `https://tv.apple.com/es/movie/${v[0]}/${umc}`, ...(v[3] ? { firstSeen: 0 } : {}) };
    added++;
  }
  if (added) log(`Añadidas ${added} películas descubiertas al catálogo.`);

  return {
    state: st,
    // Tras la consulta de precios: las que iTunes no devuelve no se venden en España.
    async finish() {
      const t = Date.now(); let gone = 0;
      for (const v of Object.values(st.m))
        if (v[1] > 0 && !db.items[String(v[1])]) { v[1] = -2; v[2] = t; gone++; }
      if (gone) log(`${gone} fichas de Apple TV no se venden en España.`);
      await fs.writeFile(file, JSON.stringify(st));
    },
  };
}
