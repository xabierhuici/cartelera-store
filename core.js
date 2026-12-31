/* =====================================================================
   Cartelera · núcleo de datos
   El mismo código lo usan la app (en el navegador) y el script diario
   del servidor (scripts/update.mjs, con Node). No toca la interfaz.
   ===================================================================== */
(function (G) {
  "use strict";
  const DAY = 864e5;
  const MISSING_TO_REMOVE = 2;      // comprobaciones seguidas sin aparecer para darla por retirada
  const MAX_ITEMS = 150000;     // el catálogo completo de la tienda española ronda las decenas de miles

  // Todos los géneros de películas de la tienda (un ranking de ~100 títulos por género).
  const GENRE_IDS = [4401, 4402, 4403, 4404, 4405, 4406, 4407, 4408, 4409, 4410, 4411, 4412, 4413, 4414, 4415,
    4416, 4417, 4418, 4419, 4420, 4421, 4422, 4423, 4424, 4425, 4426, 4427, 4428, 4429, 4430, 4431, 4432, 4433, 4434];

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  async function pool(tasks, n, onDone) {
    const out = new Array(tasks.length); let k = 0, done = 0;
    const worker = async () => { while (k < tasks.length) { const j = k++; out[j] = await tasks[j](); onDone && onDone(++done, tasks.length); } };
    await Promise.all(Array.from({ length: Math.min(n, tasks.length) || 1 }, worker));
    return out;
  }
  function pushHist(arr, t, v) {
    if (v == null) return arr;
    arr = arr || []; const last = arr[arr.length - 1];
    if (!last || last[1] !== v) arr.push([t, v]);
    if (arr.length > 60) arr.splice(0, arr.length - 60);
    return arr;
  }

  /* ------------------------------------------------------------------
     Catálogo: rankings + consulta de precios de todo lo que seguimos
     ------------------------------------------------------------------ */
  // Copia los datos de una respuesta de "lookup" de iTunes a una película.
  function applyLookup(it, r, now) {
    it.name = r.trackName; it.director = r.artistName;
    it.img = (r.artworkUrl100 || "").replace(/\/\d+x\d+bb\.(jpg|png)$/, "/400x600bb.jpg");
    it.url = r.trackViewUrl; it.trailer = r.previewUrl || null;
    it.release = r.releaseDate ? Date.parse(r.releaseDate) : null;
    it.genre = r.primaryGenreName || it.genre; it.rating = r.contentAdvisoryRating || null;
    it.mins = r.trackTimeMillis ? Math.round(r.trackTimeMillis / 60000) : null;
    it.desc = (r.longDescription || r.shortDescription || "").slice(0, 900);
    it.extras = !!r.hasITunesExtras;
    it.sd = r.trackPrice ?? null; it.hd = r.trackHdPrice ?? r.trackPrice ?? null;
    it.rent = r.trackHdRentalPrice ?? r.trackRentalPrice ?? null;
    it.ph = pushHist(it.ph, now, it.hd); it.rph = pushHist(it.rph, now, it.rent);
    it.lastSeen = now; it.missing = 0;
    return it;
  }

  async function updateCatalog(db, { cc = "es", http, onProgress = () => {}, lookupPool = 4, lookupGap = 0 }) {
    db.items = db.items || {}; db.watch = db.watch || []; db.checks = db.checks || [];
    const urls = [null, ...GENRE_IDS].map(g => `https://itunes.apple.com/${cc}/rss/topmovies/limit=200${g ? "/genre=" + g : ""}/json`);
    const chartIds = new Set();
    const feeds = await pool(urls.map(u => () => http.json(u)), 4, (d, t) => onProgress(.03 + .37 * d / t));
    let feedsOk = 0;
    for (const f of feeds) {
      if (!f || !f.feed) continue; feedsOk++;
      for (const e of [].concat(f.feed.entry || [])) { const id = e.id?.attributes?.["im:id"]; if (id) chartIds.add(id); }
    }
    if (!feedsOk) throw new Error("No hay conexión con la tienda de Apple");
    // Puesto en el ranking general (el primero, sin género): sirve para saber qué es lo más popular.
    const topIds = feeds[0] && feeds[0].feed ? [].concat(feeds[0].feed.entry || []).map(e => e.id?.attributes?.["im:id"]).filter(Boolean) : [];

    const isFirst = !db.firstRefresh;
    const ids = [...new Set([...chartIds, ...Object.keys(db.items), ...(db.watch || [])])], batches = [];
    for (let k = 0; k < ids.length; k += 150) batches.push(ids.slice(k, k + 150));
    const results = await pool(batches.map(b => async () => {
      const r = await http.json(`https://itunes.apple.com/lookup?country=${cc}&id=${b.join(",")}`);
      if (lookupGap) await sleep(lookupGap);
      return r;
    }), lookupPool,
      (d, t) => onProgress(.4 + .58 * d / t));

    const now = Date.now(); let checked = 0;
    results.forEach((res, bi) => {
      if (!res || !Array.isArray(res.results)) return;          // lote fallido: no cuenta como ausencia
      checked++; const seen = new Set();
      for (const r of res.results) {
        if (r.kind !== "feature-movie") continue;
        const id = String(r.trackId); seen.add(id);
        const it = db.items[id] || (db.items[id] = { id });
        // "firstSeen": cuándo apareció en la tienda (0 = ya estaba la primera vez que miramos)
        if (it.firstSeen === undefined) it.firstSeen = isFirst ? 0 : now;
        if (r.currency) db.currency = r.currency;
        applyLookup(it, r, now);
        if (it.removedAt) { it.backAt = now; delete it.removedAt; }
      }
      for (const id of batches[bi]) {
        if (seen.has(id)) continue;
        const it = db.items[id]; if (!it || !it.name) { delete db.items[id]; continue; }
        it.missing = (it.missing || 0) + 1;
        if (it.missing >= MISSING_TO_REMOVE && !it.removedAt) it.removedAt = now;
      }
    });
    for (const id of chartIds) if (db.items[id]) db.items[id].inChart = now;
    topIds.forEach((id, k) => { const it = db.items[id]; if (it) { it.rank = k + 1; it.rankAt = now; } });

    // limpieza
    const watch = new Set(db.watch || []);
    for (const i of Object.values(db.items))
      if (i.removedAt && now - i.removedAt > 120 * DAY && !watch.has(i.id)) delete db.items[i.id];
    const all = Object.values(db.items);
    if (all.length > MAX_ITEMS) all.filter(i => !watch.has(i.id) && !i.removedAt).sort((a, b) => (a.inChart || 0) - (b.inChart || 0))
      .slice(0, all.length - MAX_ITEMS).forEach(i => delete db.items[i.id]);

    if (checked === batches.length) { db.checks.push(now); if (db.checks.length > 400) db.checks.shift(); }
    db.lastRefresh = now; db.schema = 2; if (isFirst) db.firstRefresh = now;
    return { feedsOk, checked, batches: batches.length };
  }

  /* ------------------------------------------------------------------
     Ficha pública de Apple TV: reparto, resolución, idiomas
     ------------------------------------------------------------------ */
  const decode = s => s.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
  function splitTop(s) {                       // separa por comas que no estén dentro de paréntesis
    const out = []; let depth = 0, cur = "";
    for (const ch of s) {
      if (ch === "(") depth++; if (ch === ")") depth = Math.max(0, depth - 1);
      if (ch === "," && depth === 0) { out.push(cur); cur = ""; } else cur += ch;
    }
    if (cur.trim()) out.push(cur);
    return out.map(x => x.trim()).filter(Boolean);
  }
  const TECH = /\((?=[^()]*(?:AAC|Dolby|\bAD\b|Atmos|Est[eé]reo|Stereo|Mono|\d\.\d|Subt[ií]tulos opcionales|SDH|CC))[^()]*\)/gi;
  function langList(html, testid) {
    const k = html.indexOf(`data-testid="${testid}"`); if (k < 0) return null;
    const seg = html.slice(k, k + 6000), m = seg.match(/<!-- HTML_TAG_START -->([\s\S]*?)<!-- HTML_TAG_END -->/);
    if (!m) return null;
    return splitTop(decode(m[1])).map(x => x.replace(TECH, "").replace(/\s+/g, " ").trim()).filter(Boolean);
  }
  function parseAppleTV(html) {
    if (!html || html.length < 2000) return null;
    const out = {};
    const pm = html.match(/personnel-title[^>]*>\s*Reparto\s*<\/span>([\s\S]*?)<\/div>/);
    if (pm) out.cast = [...pm[1].matchAll(/class="person-link[^"]*"[^>]*>([^<]+)<\/a>/g)].map(x => decode(x[1])).slice(0, 3);
    const dm = html.match(/personnel-title[^>]*>\s*Direcci[oó]n\s*<\/span>([\s\S]*?)<\/div>/);
    if (dm) out.directors = [...dm[1].matchAll(/class="person-link[^"]*"[^>]*>([^<]+)<\/a>/g)].map(x => decode(x[1]));
    const badges = new Set([...html.matchAll(/data-testid="badge-([a-z0-9-]+)"/g)].map(x => x[1]));
    out.res = badges.has("4k") ? "4K" : badges.has("hd") ? "HD" : null;
    out.hdr = badges.has("dolby-vision") ? "Dolby Vision" : (badges.has("hdr") || badges.has("hdr10") || badges.has("hdr10-plus")) ? "HDR" : null;
    out.atmos = badges.has("dolby-atmos") || /Dolby(?:&nbsp;|\s)Atmos/.test(html);
    const om = html.match(/data-testid="languages-original-value"[^>]*>([^<]+)</); if (om) out.orig = decode(om[1]);
    out.audio = langList(html, "languages-audio");
    out.subs = langList(html, "languages-subtitles");
    return out;
  }

  /* ------------------------------------------------------------------
     Wikidata: IMDb, FilmAffinity, Rotten Tomatoes (y reparto si falta)
     ------------------------------------------------------------------ */
  const WD = "https://www.wikidata.org/w/api.php?format=json&";
  const claim = (en, p) => en?.claims?.[p]?.[0]?.mainsnak?.datavalue?.value;
  const norm = t => (t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  const cleanTitle = t => (t || "").replace(/\s*[\(\[][^\)\]]*[\)\]]\s*/g, " ").replace(/\s+/g, " ").trim();
  const STOP = new Set("el la los las un una de del y en a the of and to for le les des der die das il lo".split(" "));
  const words = t => norm(t).split(" ").filter(w => w.length > 2 && !STOP.has(w));
  const normT = t => norm(t).replace(/^(el|la|los|las|lo|un|una|the|a|an|le|les|il) /, "");
  const shareWord = (a, b) => { const s = new Set(words(a)); return words(b).some(w => s.has(w)); };

  function scoreFilm(en, ctx) {
    if (!/^tt\d+/.test(claim(en, "P345") || "")) return null;
    const d = claim(en, "P577"), y = d ? parseInt(d.time.slice(1, 5)) : null;
    const diff = ctx.year && y ? Math.abs(y - ctx.year) : 9;
    const labels = Object.values(en.labels || {}).map(l => l.value);
    const same = labels.some(l => ctx.titles.includes(normT(l)));
    const overlap = labels.some(l => ctx.rawTitles.some(t => shareWord(t, l)));
    const dv = claim(en, "P2047"), dur = dv ? Math.round(+dv.amount) : null;
    const dOk = ctx.mins && dur ? Math.abs(dur - ctx.mins) <= 8 : null;
    if (dOk === false) return null;
    if (diff > 1) return null;
    if (diff === 1 && !same && !dOk) return null;
    const known = (claim(en, "P480") ? 1 : 0) + (claim(en, "P1258") ? 1 : 0);   // las fichas "reales" suelen tener FA y RT
    return { en, same, overlap, dOk, score: diff * 10 + (same ? 0 : 5) + (dOk ? 0 : 3) + (2 - known) };
  }

  async function labelsOf(http, ids) {
    if (!ids.length) return {};
    const l = await http.json(WD + "action=wbgetentities&props=labels&languages=es|en&ids=" + ids.join("|"));
    const out = {}; for (const id of ids) out[id] = l?.entities?.[id]?.labels?.es?.value || l?.entities?.[id]?.labels?.en?.value || null;
    return out;
  }

  async function findWikidata(item, http, appleCast) {
    const year = item.release ? new Date(item.release).getFullYear() : null;
    const rawTitles = [cleanTitle(item.name)];
    if (item.enTitle && norm(item.enTitle) !== norm(item.name)) rawTitles.push(cleanTitle(item.enTitle));
    const ctx = { year, mins: item.mins, rawTitles, titles: rawTitles.map(normT) };
    const castN = (appleCast || []).map(norm);
    const cands = new Map();
    const add = (ents, ids, byDirector) => ids.forEach(id => {
      if (cands.has(id)) return;
      const s = ents?.[id] && scoreFilm(ents[id], ctx); if (!s) return;
      s.byDirector = byDirector; cands.set(id, s);
    });
    // 1) por título (español y, si existe, inglés)
    for (const [t, lang] of rawTitles.map((t, k) => [t, k ? "en" : "es"])) {
      const [a, b] = await Promise.all([
        http.json(WD + `action=wbsearchentities&language=${lang}&uselang=${lang}&type=item&limit=20&search=` + encodeURIComponent(t)),
        http.json(WD + "action=query&list=search&srnamespace=0&srlimit=20&srsearch=" + encodeURIComponent(t.replace(/[:\-–]/g, " ") + " haswbstatement:P345")),
      ]);
      const ids = [...new Set([...(a?.search || []).map(x => x.id), ...(b?.query?.search || []).map(x => x.title)])].slice(0, 50);
      if (ids.length) { const e = await http.json(WD + "action=wbgetentities&props=claims|labels&languages=es|en&ids=" + ids.join("|")); add(e?.entities, ids, false); }
    }
    // 2) por director + año
    if (item.director && ![...cands.values()].some(c => c.same)) {
      const dname = item.director.split(/,| & | y /)[0].trim();
      const ds = await http.json(WD + "action=wbsearchentities&language=en&type=item&limit=3&search=" + encodeURIComponent(dname));
      for (const dir of (ds?.search || []).slice(0, 2)) {
        const q = await http.json(WD + "action=query&list=search&srnamespace=0&srlimit=50&srsearch=" + encodeURIComponent("haswbstatement:P57=" + dir.id + " haswbstatement:P345"));
        const ids = (q?.query?.search || []).map(x => x.title);
        if (ids.length) { const e = await http.json(WD + "action=wbgetentities&props=claims|labels&languages=es|en&ids=" + ids.join("|")); add(e?.entities, ids, true); }
      }
    }
    const list = [...cands.values()].sort((p, q) => p.score - q.score).slice(0, 4);
    // Verificación por reparto: si tenemos el reparto de Apple, la película tiene que compartir al menos un actor.
    for (const c of list) {
      const castIds = (c.en.claims.P161 || []).slice(0, 10).map(x => x.mainsnak?.datavalue?.value?.id).filter(Boolean);
      const names = await labelsOf(http, castIds);
      const wdCast = castIds.map(id => names[id]).filter(Boolean);
      if (castN.length && wdCast.length) {
        if (!wdCast.some(n => castN.includes(norm(n)))) continue;      // no coincide nadie: no es esta
      } else {
        // sin reparto con el que comparar: solo aceptamos coincidencias muy claras
        if (c.byDirector && !c.overlap) continue;
        if (!c.same && !c.dOk) continue;
      }
      return { imdb: claim(c.en, "P345"), fa: claim(c.en, "P480") || null, rt: claim(c.en, "P1258") || null, cast: wdCast.slice(0, 3), wd: c.en.id };
    }
    return null;
  }

  // Completa una película. En el servidor lee también la ficha pública de Apple TV.
  async function enrichItem(item, { http, cc = "es" }) {
    const ext = { v: 4, at: Date.now() };
    try {
      if (!item.enTitle && cc !== "us") {
        const u = await http.json(`https://itunes.apple.com/lookup?country=us&id=${item.id}`);
        item.enTitle = u?.results?.[0]?.trackName || "";
      }
      if (http.text && item.url) {
        const html = await http.text(item.url.replace(/\?.*$/, ""));
        const a = parseAppleTV(html);
        if (a) { ext.apple = true; Object.assign(ext, a); }
      }
      const w = await findWikidata(item, http, ext.cast);
      if (w) {
        ext.imdb = w.imdb; ext.fa = w.fa; ext.rt = w.rt; ext.wd = w.wd;
        if (!ext.cast || !ext.cast.length) ext.cast = w.cast;
      }
    } catch (e) { ext.err = String(e && e.message || e); }
    item.ext = ext;
    return ext;
  }

  // Agrupa ediciones de la misma película (versión extendida, doblada, etc.)
  function dedupeKey(i) {
    if (i.ext && i.ext.imdb) return "imdb:" + i.ext.imdb;
    const y = i.release ? new Date(i.release).getFullYear() : "";
    return "t:" + norm(cleanTitle(i.name).replace(/\b(extended|extendida|edition|edicion|version|doblada|subtitulada|4k|remastered|remasterizada)\b/gi, "")) + "|" + y;
  }

  G.CSCore = { DAY, GENRE_IDS, updateCatalog, applyLookup, enrichItem, parseAppleTV, findWikidata, dedupeKey, norm, cleanTitle, pushHist, pool, sleep, ENRICH_VERSION: 4 };
})(typeof window !== "undefined" ? window : globalThis);
