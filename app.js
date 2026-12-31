/* =====================================================================
   Cartelera · interfaz
   Datos: si existe data.js (generado cada día por el servidor) se usa ese
   catálogo; si no, la app consulta la tienda de Apple directamente.
   ===================================================================== */
"use strict";
const C = window.CSCore;
const DAY = C.DAY;

/* ===================== Iconos de línea ===================== */
const IC = {
  film:'<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M7 4v16M17 4v16M3 9h4M17 9h4M3 15h4M17 15h4"/>',
  tag:'<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z"/><circle cx="8" cy="8" r="1.4"/>',
  bookmark:'<path d="M6 3.5h12v17l-6-4-6 4z"/>',
  refresh:'<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
  gear:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
  sliders:'<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  filter:'<path d="M4 6h16M7 12h10M10 18h4"/>',
  search:'<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon:'<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/>',
  auto:'<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17A8.5 8.5 0 0 0 12 3.5Z" fill="currentColor"/>',
  chev:'<path d="m9 6 6 6-6 6"/>', chevL:'<path d="m15 6-6 6 6 6"/>',
  x:'<path d="M6 6l12 12M18 6 6 18"/>', check:'<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  ext:'<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  play:'<path d="M7 5v14l12-7z"/>',
  bell:'<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  alert:'<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/>',
};
const icon = (n, cls = "i") => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${IC[n]}</svg>`;

/* ===================== Configuración ===================== */
const CC = "es", COUNTRY = ["España", 40.42, -3.70];
const TABS = {new:["Estrenos","film"], deals:["Ofertas","tag"], watch:["Guardadas","bookmark"]};
const DEAL_TABS = {barg:"Gangas", drops:"Bajadas"};
const CAPS = {buy:[9.99, 5.99, 3.99], rent:[3.99, 2.99, 1.99]};
const REFRESH_EVERY = 6 * 3600e3;
const SERVER = !!(window.CS_DATA && window.CS_DATA.items);

/* ===================== Estado ===================== */
const load = k => { try{ return JSON.parse(localStorage.getItem(k)); }catch(e){ return null; } };
const save = (k, v) => { try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} };
let settings = Object.assign({theme:"auto", mode:"buy", genres:[]}, load("cs_settings") || {});
if (settings.genres.some(g => /^\d+$/.test(g))) settings.genres = [];          // filtros de la versión anterior
const saveSettings = () => save("cs_settings", settings);

let db;                              // catálogo
let W = Object.assign({ids:[], target:{}, seen:{}}, load("cs_watch") || {});     // lista "Guardadas" (siempre local)
const saveW = () => save("cs_watch", W);
let tab = (() => { try { const t = sessionStorage.getItem("cs_tab"); sessionStorage.removeItem("cs_tab"); return t && TABS[t] ? t : "new"; } catch(e){ return "new"; } })(), busy = false, view = null, period = 30, dealTab = "barg", cap = null, query = "";
const shown = {};

function openDb(){
  if (SERVER){
    db = window.CS_DATA;
    const cache = load("cs_ext_cache") || {};                 // fichas completadas en este dispositivo (por si acaso)
    for (const [id, e] of Object.entries(cache)) if (db.items[id] && !db.items[id].ext) db.items[id].ext = e;
  } else {
    db = Object.assign({items:{}, watch:[], checks:[], lastRefresh:0, firstRefresh:0, currency:"EUR"}, load("cs_db_es") || {});
  }
  if (db.watch && db.watch.length && !W.ids.length){ W.ids = [...db.watch]; saveW(); }    // migración
}
const saveDb = () => { if (!SERVER) save("cs_db_es", db); };
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const RENT = () => settings.mode === "rent";
const P = i => RENT() ? i.rent : i.hd;
const H = i => RENT() ? i.rph : i.ph;

/* ===================== Tema según el sol ===================== */
function sunTimes(date, lat, lon){
  const n = Math.floor((date - Date.UTC(date.getUTCFullYear(), 0, 0)) / DAY), rad = Math.PI / 180, B = 2 * Math.PI * (n - 81) / 364;
  const eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);
  const dec = -23.44 * Math.cos(2 * Math.PI / 365 * (n + 10)) * rad;
  const cosw = (Math.sin(-0.833 * rad) - Math.sin(lat * rad) * Math.sin(dec)) / (Math.cos(lat * rad) * Math.cos(dec));
  const w = Math.acos(Math.max(-1, Math.min(1, cosw))) / rad, noon = 12 - lon / 15 - eot / 60;
  const base = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  return {rise: base + (noon - w / 15) * 3600e3, set: base + (noon + w / 15) * 3600e3};
}
function applyTheme(){
  const {rise, set} = sunTimes(new Date(), COUNTRY[1], COUNTRY[2]), now = Date.now(), isDay = now >= rise && now < set;
  const mode = settings.theme === "auto" ? (isDay ? "light" : "dark") : settings.theme;
  document.documentElement.dataset.theme = mode;
  $("#themeColor").content = mode === "dark" ? "#000000" : "#ffffff";
  return {isDay, rise, set};
}

/* ===================== Red (navegador) ===================== */
let netMode = location.protocol === "file:" ? "jsonp" : "fetch", jsonpN = 0;
function jsonp(url, ms = 15000){
  return new Promise(res => {
    const cb = "csjp" + (++jsonpN), s = document.createElement("script");   // Apple solo acepta letras y números
    const done = v => { clearTimeout(t); delete window[cb]; s.remove(); res(v); };
    const t = setTimeout(() => done(null), ms);
    window[cb] = d => done(d); s.onerror = () => done(null);
    s.src = url + (url.includes("?") ? "&" : "?") + "callback=" + cb;
    document.head.appendChild(s);
  });
}
let wdNext = 0;
async function getJSON(url){
  const wd = url.includes("wikidata.org");
  for (let k = 0; k < 3; k++){
    if (wd){ const w = Math.max(0, wdNext - Date.now()); wdNext = Math.max(Date.now(), wdNext) + 200; if (w) await new Promise(r => setTimeout(r, w)); }
    if (netMode === "fetch"){
      try{
        const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 15000);
        const r = await fetch(url + (wd ? "&origin=*" : ""), {signal: ctl.signal}); clearTimeout(to);
        if (r.ok) return await r.json();
      }catch(e){ if (e.name === "TypeError") netMode = "jsonp"; }
    }
    if (netMode === "jsonp"){ const d = await jsonp(url, 12000); if (d) return d; }
    await new Promise(r => setTimeout(r, 700 * (k + 1)));
  }
  return null;
}
const http = {json: getJSON};          // sin "text": el navegador no puede leer las fichas de Apple TV

/* ===================== Todo el catálogo (buscador) ===================== */
// data.js solo trae lo destacado. El resto de la tienda está en data/indice.js (título, año y precio de
// cada película), que se carga al buscar; las fichas que hagan falta se piden en el momento a Apple.
let INDEX = null, indexP = null, searching = false, remoteQ = "";
function loadIndex(){
  if (INDEX) return Promise.resolve(INDEX);
  if (!SERVER) return Promise.resolve(null);
  return indexP || (indexP = new Promise(res => {
    const sc = document.createElement("script");
    sc.src = "data/indice.js?v=" + (db.updated || "");
    sc.onload = () => { INDEX = ((window.CS_INDEX && window.CS_INDEX.rows) || []).map(r => ({id: r[0], n: C.norm(r[1]), y: r[2]})); window.CS_INDEX = null; res(INDEX); };
    sc.onerror = () => { indexP = null; res(null); };
    document.head.appendChild(sc);
  }));
}
async function fetchItems(ids){
  ids = ids.filter(id => !db.items[id] || !db.items[id].name);
  for (let k = 0; k < ids.length; k += 150){
    const j = await getJSON(`https://itunes.apple.com/lookup?country=${CC}&id=${ids.slice(k, k + 150).join(",")}`);
    for (const r of (j && j.results) || []){
      if (r.kind !== "feature-movie") continue;
      const id = String(r.trackId), it = db.items[id] || (db.items[id] = {id, firstSeen: 0});
      C.applyLookup(it, r, Date.now());
    }
  }
}
async function searchRemote(q){
  if (!SERVER || q.length < 2){ searching = false; return; }
  remoteQ = q; searching = true; render();
  const idx = await loadIndex();
  if (remoteQ !== q) return;
  if (idx){
    const nq = C.norm(q);
    const hits = idx.filter(r => r.n.includes(nq) && !(db.items[r.id] && db.items[r.id].name))
      .sort((a, b) => (b.n.startsWith(nq) - a.n.startsWith(nq)) || (b.y - a.y)).slice(0, 90).map(r => r.id);
    if (hits.length) await fetchItems(hits);
  }
  if (remoteQ === q){ searching = false; render(); }
}

/* ===================== Actualización (sin servidor) ===================== */
async function refresh(force){
  if (SERVER){ if (force) location.reload(); return; }
  if (busy || (!force && Date.now() - db.lastRefresh < REFRESH_EVERY)) return;
  busy = true; setStatus(db.lastRefresh ? "Buscando novedades…" : ""); progress(.03);
  try{
    db.watch = W.ids;
    await C.updateCatalog(db, {cc: CC, http, onProgress: progress});
    saveDb(); setStatus("");
  }catch(e){
    setStatus(e.message + (db.lastRefresh ? ". Mostrando lo último guardado." : ". Comprueba tu conexión y vuelve a intentarlo."), true);
  }finally{ busy = false; progress(1); setTimeout(() => progress(0), 400); render(); runNotifications(); }
}

/* ===================== Completar fichas (sin servidor) ===================== */
const enriching = new Map();
function needsEnrich(i){ return !i.ext || i.ext.v !== C.ENRICH_VERSION || Date.now() - i.ext.at > ((i.ext.imdb || i.ext.apple) ? 60 : 3) * DAY; }
function enrich(i){
  if (SERVER && i.ext && i.ext.apple) return Promise.resolve(i.ext);
  if (!needsEnrich(i)) return Promise.resolve(i.ext);
  if (enriching.has(i.id)) return enriching.get(i.id);
  const p = C.enrichItem(i, {http, cc: CC}).then(e => {
    enriching.delete(i.id);
    if (SERVER){ const c = load("cs_ext_cache") || {}; c[i.id] = e; save("cs_ext_cache", c); } else saveDb();
    return e;
  });
  enriching.set(i.id, p); return p;
}
async function prefetch(items){ for (const i of items.slice(0, 8)) if (needsEnrich(i)) await enrich(i); }

/* ===================== Precios y clasificación ===================== */
const money = v => v == null ? "—" : new Intl.NumberFormat("es-ES", {style:"currency", currency: db.currency || "EUR"}).format(v);
const fmtDate = (t, o = {day:"numeric", month:"short", year:"numeric"}) => t ? new Date(t).toLocaleDateString("es-ES", o) : "—";
const short = t => fmtDate(t, {day:"numeric", month:"short"});
const year = t => t ? new Date(t).getFullYear() : "";
const ageDays = i => i.release ? (Date.now() - i.release) / DAY : 9999;
const histDays = () => db.firstRefresh ? (Date.now() - db.firstRefresh) / DAY : 0;

function drop(i){                                  // bajada respecto a su precio de los últimos 90 días
  const h = H(i), v = P(i); if (!h || h.length < 2 || v == null) return null;
  const older = h.slice(0, -1); let b = older.filter(p => p[0] >= Date.now() - 90 * DAY); if (!b.length) b = older.slice(-1);
  const prev = Math.max(...b.map(p => p[1]));
  if (v >= prev - (RENT() ? .2 : .5)) return null;
  return {prev, pct: Math.round((1 - v / prev) * 100), since: h[h.length - 1][0]};
}
function minHist(i){                               // el precio más bajo que hemos visto, y antes estuvo más caro
  const h = H(i), v = P(i); if (!h || h.length < 2 || v == null) return false;
  const vals = h.map(p => p[1]); return v <= Math.min(...vals) && v < Math.max(...vals);
}
function cheapForAge(i){                           // barata para lo reciente que es (cuando aún no hay historial)
  const v = P(i), a = ageDays(i); if (v == null || a < 0) return false;
  if (RENT()) return a < 150 ? v <= 2.99 : v <= 1.99;
  if (a < 150) return v <= 9.99; if (a < 730) return v <= 5.99; return v <= 3.99;
}
const EDITION = /\b(extended|extendida|edici[oó]n|versi[oó]n|doblada|subtitulada|v\.o\.s|remasteri[sz]ada|director'?s cut)\b|\[[^\]]*\]/i;
function uniq(list){                               // una sola entrada por película (sin ediciones duplicadas)
  const best = new Map();
  for (const i of list){
    const k = C.dedupeKey(i), cur = best.get(k);
    const rank = x => (EDITION.test(x.name) ? 1 : 0) * 1000 + (P(x) ?? 999);
    if (!cur || rank(i) < rank(cur)) best.set(k, i);
  }
  const keep = new Set([...best.values()]);
  return list.filter(i => keep.has(i));
}
const alive = () => Object.values(db.items).filter(i => i.name && !i.removedAt);
const byGenre = l => settings.genres.length ? l.filter(i => settings.genres.includes(i.genre)) : l;
const inMode = l => l.filter(i => P(i) != null);
const castOf = i => (i.ext && i.ext.cast) || [];

// Fecha en que la película llegó a la tienda: la primera vez que la vimos (si es un estreno reciente) o su fecha de salida.
function arrival(i){
  if (!i.release || i.release > Date.now()) return 0;
  return i.firstSeen > 0 && Date.now() - i.release < 180 * DAY ? Math.max(i.firstSeen, i.release) : i.release;
}
const PERIODS = {7:"7 días", 30:"30 días", 90:"3 meses", 180:"6 meses"};
function isNew(i){
  const now = Date.now();
  if (!i.release || i.release > now) return false;
  const arrived = i.firstSeen > 0 && now - i.firstSeen < 7 * DAY && now - i.release < 180 * DAY;   // llegó a la tienda esta semana
  const premiere = now - i.release < 8 * DAY;                                                     // estreno directo esta semana
  return arrived || premiere;
}

function sections(){
  const now = Date.now(), base = uniq(byGenre(alive())), list = inMode(base), rent = RENT();
  if (query){
    const q = C.norm(query);
    const items = base.filter(i => C.norm(i.name).includes(q) || C.norm(i.director).includes(q) || castOf(i).some(a => C.norm(a).includes(q)) || (i.enTitle && C.norm(i.enTitle).includes(q)))
      .sort((a, b) => (b.release || 0) - (a.release || 0));
    return [{key:"search", style:"grid", items, title:`Resultados para «${query}»`}];
  }
  if (tab === "new"){
    const byArr = l => l.map(i => [i, arrival(i)]).filter(x => x[1]).sort((a, b) => b[1] - a[1]);
    const arrived = byArr(list);
    // Destacados: de lo llegado esta semana, las 9 más populares (puesto en el ranking general de Apple).
    const pop = i => i.rank && now - (i.rankAt || 0) < 2 * DAY ? i.rank : i.inChart && now - i.inChart < 2 * DAY ? 200 : 1000;
    const weekAll = arrived.filter(x => now - x[1] < 7 * DAY);
    let latest = weekAll.slice().sort((a, b) => pop(a[0]) - pop(b[0]) || b[1] - a[1]).slice(0, 9).map(x => x[0]), latestTitle = "Estrenos destacados";
    if (!latest.length){ latest = arrived.slice(0, 5).map(x => x[0]); latestTitle = "Últimos estrenos"; }
    const all = arrived.filter(x => now - x[1] < period * DAY).map(x => x[0]);
    const month = arrived.filter(x => now - x[1] < 30 * DAY).map(x => x[0]);
    const soon = rent
      ? base.filter(i => i.rent == null && i.hd != null && i.release && i.release <= now && now - i.release < 400 * DAY).sort((a, b) => b.release - a.release)
      : list.filter(i => i.release && i.release > now).sort((a, b) => a.release - b.release);
    return [
      {key:"week", style:"carousel", title: latestTitle, items: latest, total: weekAll.length, fallback: latestTitle !== "Estrenos destacados"},
      {key:"recent", style:"row", title:"Estrenos del mes", desc:"Todo lo que ha llegado a la tienda en los últimos 30 días, de lo más nuevo a lo más antiguo.", items: month},
      {key:"all", style:"hidden", title:"Todos los estrenos", items: all},
      rent ? {key:"soon", style:"row", title:"Aún sin alquiler", desc:"Solo se pueden comprar por ahora; suelen pasar a alquiler unas semanas después.", items: soon, tag: () => ["Solo compra"], buyPrice:true}
           : {key:"soon", style:"row", title:"Próximamente", desc:"En preventa, con fecha de estreno futura.", items: soon, tag: i => [short(i.release)]},
    ];
  }
  if (tab === "deals"){
    const capF = l => cap == null ? l : l.filter(i => P(i) <= cap + .001);
    if (dealTab === "drops"){
      const items = capF(list.map(i => [i, drop(i)]).filter(x => x[1]).sort((a, b) => b[1].pct - a[1].pct).map(x => x[0]));
      return [{key:"drops", style:"grid", items, empty: histDays() < 2 ? "Las bajadas aparecen en cuanto hay al menos dos días de precios guardados." : "Ninguna bajada con estos filtros."}];
    }
    let items;
    if (cap != null) items = capF(list).sort((a, b) => (b.release || 0) - (a.release || 0));
    else {
      const score = i => { const d = drop(i); return d && d.pct >= 25 ? 300 + d.pct : minHist(i) ? 200 : cheapForAge(i) ? 100 - Math.min(99, ageDays(i) / 30) : 0; };
      items = list.map(i => [i, score(i)]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1] || P(a[0]) - P(b[0])).map(x => x[0]);
    }
    return [{key:"barg", style:"grid", items, empty:"No hay películas con estos filtros."}];
  }
  // Vigilo
  const items = W.ids.map(id => db.items[id]).filter(Boolean);
  return [{key:"watch", style:"list", title:"Tu lista", desc:"Guarda películas con «Guardar» y elige un precio objetivo: te avisaremos aquí cuando bajen o si desaparecen de la tienda.", items, kind:"watch"}];
}

/* ===================== Avisos de la lista ===================== */
// Precio objetivo: {v: 8, m: "buy" | "rent"}. Se avisa cuando el precio es IGUAL O MENOR que el objetivo.
const PRESETS = {buy:[9.99, 7.99, 5.99, 4.99, 3.99], rent:[3.99, 2.99, 1.99, 0.99]};
function tgt(id){ const t = W.target[id]; if (t == null) return null; return typeof t === "number" ? {v: t, m: "buy"} : t; }
const priceIn = (i, m) => m === "rent" ? i.rent : i.hd;
const hits = (i, t) => { const v = priceIn(i, t.m); return v != null && v <= t.v + 1e-9; };
function defaultTarget(i, m){ const v = priceIn(i, m); const p = PRESETS[m].find(x => v == null || x < v - 1e-9); return p != null ? {v: p, m} : null; }
function watchAlerts(){
  const out = [];
  for (const id of W.ids){
    const i = db.items[id]; if (!i) continue;
    const seen = W.seen[id] || {}, t = tgt(id), v = P(i);
    if (i.removedAt && !seen.removed) out.push({i, kind:"removed", txt:`ya no está a la venta`});
    else if (t && hits(i, t) && seen.hit !== priceIn(i, t.m)) out.push({i, kind:"target", txt:`${t.m === "rent" ? "se alquila" : "se vende"} a ${money(priceIn(i, t.m))} (tu aviso: ${money(t.v)} o menos)`});
    else if (v != null && seen.p != null && v < seen.p - .1) out.push({i, kind:"drop", txt:`ha bajado de ${money(seen.p)} a ${money(v)}`});
  }
  return out;
}
function ackAlerts(){
  for (const id of W.ids){
    const i = db.items[id]; if (!i) continue; const t = tgt(id);
    W.seen[id] = {p: P(i), removed: !!i.removedAt, hit: t && hits(i, t) ? priceIn(i, t.m) : null};
  }
  saveW(); render();
}
function toggleWatch(id){
  const k = W.ids.indexOf(id), i = db.items[id];
  if (k >= 0){ W.ids.splice(k, 1); delete W.target[id]; delete W.seen[id]; }
  else {
    W.ids.push(id); W.seen[id] = {p: i ? P(i) : null, removed: false};
    const d = i && defaultTarget(i, settings.mode); if (d) W.target[id] = d;      // aviso por defecto: el precio estándar inmediatamente inferior
  }
  saveW();
}

/* ===================== Notificaciones ===================== */
// Preferencias (interruptores de Ajustes) y estado de lo ya avisado.
let NP = Object.assign({weekly:true, instant:false, targets:true}, load("cs_notif") || {});
let NS = load("cs_notif_state");
const notifSupported = () => "Notification" in window;
const notifGranted = () => notifSupported() && Notification.permission === "granted";
async function notify(title, body, tag){
  if (!notifGranted()) return;
  const opt = {body, tag, icon:"icon-192.png", badge:"icon-192.png"};
  try{
    const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
    if (reg) await reg.showNotification(title, opt); else new Notification(title, opt);
  }catch(e){}
}
const listNames = l => l.slice(0, 3).map(i => i.name).join(", ") + (l.length > 3 ? ` y ${l.length - 3} más` : "");
function runNotifications(){
  if (!db || (!SERVER && !db.lastRefresh)) return;
  const now = Date.now(), news = uniq(alive()).filter(isNew);
  if (!NS){ NS = {newSeen: news.map(i => i.id), lastWeekly: now, notified: {}}; save("cs_notif_state", NS); return; }   // primera vez: punto de partida
  // 1) películas nuevas, al momento
  const fresh = news.filter(i => !NS.newSeen.includes(i.id));
  if (NP.instant && fresh.length) notify(fresh.length === 1 ? "Nueva en la tienda" : `${fresh.length} películas nuevas en la tienda`, listNames(fresh), "nuevas");
  NS.newSeen = [...new Set([...NS.newSeen, ...fresh.map(i => i.id)])].slice(-600);
  // 2) mis películas: precio objetivo, bajadas y retiradas
  if (NP.targets) for (const a of watchAlerts()){
    const key = `${a.i.id}|${a.kind}|${P(a.i)}`;
    if (NS.notified[key]) continue;
    NS.notified[key] = now;
    notify(a.kind === "target" ? "¡Ha llegado a tu precio!" : a.kind === "removed" ? "Ya no está a la venta" : "Ha bajado de precio", `${a.i.name} ${a.txt}`, "lista-" + a.i.id);
  }
  for (const [k, t] of Object.entries(NS.notified)) if (now - t > 90 * DAY) delete NS.notified[k];
  // 3) resumen semanal
  if (NP.weekly && now - NS.lastWeekly >= 7 * DAY){
    const list = inMode(uniq(alive())), drops = list.filter(i => drop(i)).length;
    notify("Tu semana en Cartelera", `${news.length} ${news.length === 1 ? "estreno nuevo" : "estrenos nuevos"} y ${drops} ${drops === 1 ? "bajada" : "bajadas"} de precio. ${news.length ? "Destacada: " + news[0].name + "." : ""}`, "semanal");
    NS.lastWeekly = now;
  }
  save("cs_notif_state", NS);
}

/* ===================== Pintado ===================== */
const img = src => `<img loading="lazy" src="${esc(src)}" alt="" onload="this.classList.add('ok')">`;
function priceLine(i, s){
  if (s && s.buyPrice) return `<b>${money(i.hd)}</b> compra`;
  const d = drop(i), v = P(i);
  if (v == null) return RENT() ? "Sin alquiler" : "—";
  return d ? `<s>${money(d.prev)}</s> <b>${money(v)}</b>` : `<b>${money(v)}</b>`;
}
function badgeFor(i, s){
  const t = s.tag ? s.tag(i) : null; if (t) return `<span class="tag ${t[1] ? "acc" : ""}">${esc(t[0])}</span>`;
  const d = drop(i); if (d) return `<span class="tag acc">−${d.pct}%</span>`;
  if (minHist(i)) return `<span class="tag acc">Mínimo</span>`;
  return "";
}
function card(i, s){
  return `<button class="card" data-id="${esc(i.id)}"><div class="poster">${img(i.img)}${badgeFor(i, s)}
    ${W.ids.includes(i.id) ? `<span class="mark">${icon("bookmark")}</span>` : ""}</div>
    <div class="ct">${esc(i.name)}</div><div class="cp">${priceLine(i, s)}</div></button>`;
}
function row(i){
  const d = drop(i), v = P(i), t = tgt(i.id);
  let right = v != null ? `<b>${money(v)}</b>` : `<span class="pill">${RENT() ? "Sin alquiler" : "—"}</span>`;
  let sub = t ? `Aviso: ${t.m === "rent" ? "alquiler" : "compra"} a ${money(t.v)} o menos` : [year(i.release), i.genre].filter(Boolean).join(" · ");
  if (d) right = `<s>${money(d.prev)}</s><b>${money(v)}</b><span class="pill">−${d.pct}%</span>`;
  if (i.removedAt){ right = `<span class="pill">Retirada</span>`; sub = `Vista por última vez el ${fmtDate(i.lastSeen || i.removedAt)}`; }
  else if (t && hits(i, t)) sub = `¡Ya está a ${money(priceIn(i, t.m))}! (tu aviso: ${money(t.v)})`;
  return `<button class="li" data-id="${esc(i.id)}"><div class="th">${img(i.img)}</div>
    <div class="tx"><div class="t1">${esc(i.name)}</div><div class="t2">${esc(sub)}</div></div><div class="pr">${right}</div></button>`;
}
function hero(i, label){
  return `<button class="hero" data-id="${esc(i.id)}"><div class="bg" style="background-image:url('${esc(i.img)}')"></div><div class="shade"></div>
    <div class="in"><img src="${esc(i.img)}" alt=""><div class="meta"><div class="k">${esc(label)}</div><h3>${esc(i.name)}</h3>
    <div class="p">${RENT() ? "Alquiler " + money(i.rent) : "Compra " + money(i.hd)}</div><div class="d">${esc(i.desc)}</div></div></div></button>`;
}
const empty = t => `<div class="empty">${icon("info")}<div>${esc(t)}</div></div>`;
const grid = (items, s) => `<div class="grid">${items.map(i => card(i, s)).join("")}</div>`;

function render(){
  const p = applyTheme();
  const secs = sections(), sec = view ? secs.find(s => s.key === view) : null;
  renderControls();
  const alerts = watchAlerts();
  $("#nav").innerHTML = Object.entries(TABS).map(([k, [n, ic]]) => `<button class="${tab === k && !query ? "on" : ""}" data-tab="${k}" aria-label="${n}">${icon(ic)}<span>${n}</span>${k === "watch" && alerts.length ? `<em class="badge">${alerts.length}</em>` : ""}</button>`).join("");
  const m = $("#main");
  const title = query ? "Buscar" : sec ? sec.title : TABS[tab][0];
  const sub = tab === "new" && !query && !sec ? `${weekLabel()}${statusMsg.t ? " · " + statusMsg.t : ""}` : statusMsg.t;
  let h = `<div class="pagehead">${sec && !query ? `<button class="back" data-back>${icon("chevL")}${TABS[tab][0]}</button>` : ""}<h1>${esc(title)}</h1>
    <p id="psub" class="${statusMsg.err ? "err" : ""}">${statusMsg.err ? icon("alert") : ""}${esc(sub || "")}</p></div>`;
  if (!SERVER && !db.lastRefresh){ m.innerHTML = h + skeleton(); return; }
  if (alerts.length && (tab === "watch" || tab === "new") && !query && !sec)
    h += `<div class="alert">${icon("bell")}<div class="tx"><b>Novedades en tu lista</b><ul>${alerts.slice(0, 5).map(a => `<li><a href="#" data-id="${esc(a.i.id)}" style="color:inherit">${esc(a.i.name)}</a> ${esc(a.txt)}</li>`).join("")}</ul></div><button class="ok" id="ack">Entendido</button></div>`;
  if (sec && sec.key === "all") h += `<div class="subtabs">${Object.entries(PERIODS).map(([k, n]) => `<button class="${period == k ? "on" : ""}" data-period="${k}">${n}</button>`).join("")}</div>
    <p class="gridinfo">${sec.items.length ? `<b style="color:var(--tx)">${sec.items.length}</b> películas · ` : ""}Llegadas a la tienda, de la más nueva a la más antigua.</p>`;
  if (sec){ m.innerHTML = h + (!sec.items.length ? empty(sec.key === "search" ? "No hay ninguna película con ese nombre, director o actor en el catálogo." : "Nada por ahora.") : sec.style === "list" ? `<div class="list">${sec.items.map(row).join("")}</div>` : grid(sec.items.slice(0, shown[sec.key] || 60), sec) + (sec.items.length > (shown[sec.key] || 60) ? `<button class="more" data-more="${sec.key}">Mostrar más</button>` : "")); return; }
  if (query){
    const s = secs[0], lim = shown.search || 60;
    h += `<p class="gridinfo">${s.items.length} resultado${s.items.length === 1 ? "" : "s"}${searching ? " · buscando en toda la tienda…" : " en toda la tienda."}</p>`;
    h += s.items.length ? grid(s.items.slice(0, lim), s) + (s.items.length > lim ? `<button class="more" data-more="search">Mostrar más</button>` : "") : empty(searching ? "Buscando en toda la tienda…" : "No hay ninguna película con ese nombre, director o actor en la tienda.");
    m.innerHTML = h; return;
  }
  if (tab === "deals"){
    h += `<div class="subtabs">${Object.entries(DEAL_TABS).map(([k, n]) => `<button class="${dealTab === k ? "on" : ""}" data-dt="${k}">${n}</button>`).join("")}</div>
      <div class="pchips">${CAPS[settings.mode].map(c => `<button class="pc ${cap === c ? "on" : ""}" data-cap="${c}">Menos de ${Math.ceil(c)} €</button>`).join("")}</div>`;
    const s = secs[0], n = s.items.length, lim = shown[s.key] || 36;
    const what = dealTab === "drops" ? `Más baratas que su precio de los últimos 90 días (${RENT() ? "alquiler" : "compra HD/4K"}).`
      : cap != null ? `Todas por menos de ${Math.ceil(cap)} €, de la más nueva a la más antigua.`
      : "Rebajas fuertes, mínimos históricos y estrenos a muy buen precio.";
    h += `<p class="gridinfo">${n ? `<b style="color:var(--tx)">${n}</b> películas · ` : ""}${esc(what)}</p>`;
    h += n ? grid(s.items.slice(0, lim), s) + (n > lim ? `<button class="more" data-more="${s.key}">Mostrar más</button>` : "") : empty(s.empty);
    m.innerHTML = h; return;
  }
  let pre = [];
  for (const s of secs){
    const n = s.items.length;
    if (s.style === "hidden") continue;
    if (s.style === "carousel"){
      h += `<section style="margin-top:6px">`;
      if (n){
        const items = s.items.slice(0, 30); pre = items;
        h += `<div class="carousel ${n > 1 ? "multi" : ""}" id="car">${items.map(i => hero(i, s.title)).join("")}</div>
          <div class="cbar"><div class="dots" id="dots">${n > 1 ? items.map((_, k) => `<i class="${k ? "" : "on"}"></i>`).join("") : ""}</div><span class="cnt">${s.fallback ? "Sin estrenos esta semana" : s.total > n ? `Top ${n} de ${s.total} estrenos de la semana` : `${n} ${n === 1 ? "estreno" : "estrenos"} esta semana`}</span></div>`;
      } else h += `<div class="shead" style="margin-top:20px"><h2>${esc(s.title)}</h2></div>` + empty("No hay estrenos recientes con estos filtros.");
      h += `</section>`; continue;
    }
    if (s.style === "row"){
      h += `<section><div class="shead"><h2>${esc(s.title)}${n ? `<span class="count">${n}</span>` : ""}</h2>${n ? `<button class="seeall" data-view="${s.key === "recent" ? "all" : s.key}">Ver todo${icon("chev")}</button>` : ""}</div><p class="sdesc">${esc(s.desc)}</p>`;
      h += n ? `<div class="row">${s.items.slice(0, 24).map(i => card(i, s)).join("")}</div>` : empty("Nada por ahora.");
      h += `</section>`; continue;
    }
    h += `<section><div class="shead"><h2>${esc(s.title)}${n ? `<span class="count">${n}</span>` : ""}</h2></div><p class="sdesc">${esc(s.desc)}</p>`;
    h += n ? `<div class="list">${s.items.map(row).join("")}</div>` : empty("Aún no has guardado ninguna película.");
    h += `</section>`;
  }
  m.innerHTML = h;
  const car = $("#car");
  if (car) car.addEventListener("scroll", () => {
    const k = Math.round(car.scrollLeft / (car.firstElementChild.offsetWidth + 12));
    document.querySelectorAll("#dots i").forEach((d, j) => d.classList.toggle("on", j === k));
  }, {passive: true});
  if (pre.length && !SERVER) setTimeout(() => prefetch(pre), 1500);
}
function renderControls(){
  const mb = $("#mode"), on = mb.querySelector(`[data-m="${settings.mode}"]`);
  mb.querySelectorAll("[data-m]").forEach(b => b.classList.toggle("on", b === on));
  mb.dataset.m = settings.mode;   // la posición y el ancho del indicador los pone el CSS
  const g = settings.genres;
  $("#btnFilter").innerHTML = icon("filter") + "Géneros" + (g.length ? `<em>${g.length}</em>` : "");
  $("#btnFilter").classList.toggle("on", g.length > 0);
  $("#activeF").innerHTML = g.map(n => `<button class="chipx" data-rm="${esc(n)}">${esc(n)}${icon("x")}</button>`).join("");
}
function skeleton(){
  const c = `<div class="card"><div class="poster sk"></div><div class="ct sk" style="height:12px;border-radius:4px;width:80%"></div></div>`;
  return `<div class="hero sk"></div>` + [1, 2].map(() => `<section><div class="shead"><div class="sk" style="height:20px;width:160px;border-radius:6px"></div></div><div class="row">${c.repeat(8)}</div></section>`).join("")
    + `<p class="sdesc" style="text-align:center;margin:20px auto 0">Cargando la tienda de ${COUNTRY[0]} por primera vez…</p>`;
}
function weekLabel(){
  const d = new Date(), a = new Date(d - ((d.getDay() + 6) % 7) * DAY), b = new Date(+a + 6 * DAY);
  const f = x => x.toLocaleDateString("es-ES", {day:"numeric", month:"short"}).replace(".", "");
  return `Semana ${f(a)} – ${f(b)}`;
}
let statusMsg = {t:"", err:false};
function setStatus(t, err){
  if (!t){
    const ts = SERVER ? db.updated : db.lastRefresh;
    if (ts){ const m = Math.round((Date.now() - ts) / 6e4);
      t = `actualizado ${m < 1 ? "ahora" : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} d`}`; }
  }
  statusMsg = {t: t || "", err: !!err};
  const el = $("#psub"); if (!el) return;
  const sub = tab === "new" && !query && !view ? `${weekLabel()}${statusMsg.t ? " · " + statusMsg.t : ""}` : statusMsg.t;
  el.className = err ? "err" : ""; el.innerHTML = (err ? icon("alert") : "") + esc(sub || "");
}
function progress(p){ const b = $("#bar"); b.style.opacity = p ? 1 : 0; b.style.width = (p * 100) + "%"; }

/* ===================== Ficha ===================== */
function sparkline(h, label){
  if (!h || h.length < 2) return "";
  const pts = h.concat([[Date.now(), h[h.length - 1][1]]]), t0 = pts[0][0], t1 = pts[pts.length - 1][0], vs = pts.map(p => p[1]), lo = Math.min(...vs), hi = Math.max(...vs);
  const X = t => 4 + (t - t0) / Math.max(1, t1 - t0) * 292, Y = v => hi === lo ? 45 : 80 - (v - lo) / (hi - lo) * 70;
  let d = ""; pts.forEach((p, k) => { d += k ? ` H${X(p[0]).toFixed(1)} V${Y(p[1]).toFixed(1)}` : `M${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`; });
  return `<div class="chart"><h4>Historial de precio · ${label} · mínimo ${money(lo)}</h4><svg viewBox="0 0 300 90" preserveAspectRatio="none"><path d="${d}" fill="none" stroke="var(--acc)" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>
    <div class="ax"><span>${short(t0)} · ${money(pts[0][1])}</span><span>Hoy · ${money(pts[pts.length - 1][1])}</span></div></div>`;
}
const castText = i => !i.ext || needsEnrich(i) && enriching.has(i.id) ? "Actores: buscando…" : castOf(i).length ? "Actores: " + castOf(i).join(", ") : i.ext ? "Actores: no disponibles" : "Actores: buscando…";
function extLinks(i){
  if (!i.ext) return `<span class="ext"><a class="ld sk"></a></span>`;
  const x = i.ext, L = [];
  if (x.imdb) L.push(["imdb", "IMDb", `https://www.imdb.com/title/${x.imdb}/`]);
  if (x.fa) L.push(["fa", "FilmAffinity", `https://www.filmaffinity.com/es/film${x.fa}.html`]);
  if (x.rt) L.push(["rt", "Rotten Tomatoes", `https://www.rottentomatoes.com/${x.rt}`]);
  return L.length ? `<span class="ext">${L.map(([c, n, u]) => `<a class="${c}" href="${esc(u)}" target="_blank" rel="noopener">${n}</a>`).join("")}</span>` : "";
}
function langs(a, n = 4){
  if (!a || !a.length) return null;
  return a.length <= n ? a.join(", ") : `${a.slice(0, n).join(", ")} y ${a.length - n} más`;
}
function techSheet(i){
  const x = i.ext || {}, rows = [];
  if (x.res) rows.push(["Resolución", [x.res, x.hdr].filter(Boolean).join(" · ")]);
  if (x.audio) rows.push(["Audio", langs(x.audio, 6) + (x.atmos ? " · Dolby Atmos" : "")]);
  if (x.orig) rows.push(["Idioma original", x.orig]);
  if (x.subs) rows.push(["Subtítulos", langs(x.subs.filter(s => /espa|ingl/i.test(s)).concat(x.subs.filter(s => !/espa|ingl/i.test(s))), 3)]);
  rows.push(["Extras", i.extras ? "Sí, incluye extras de iTunes" : "No"]);
  if (i.mins) rows.push(["Duración", `${Math.floor(i.mins / 60)} h ${i.mins % 60} min`]);
  if (i.rating) rows.push(["Clasificación", i.rating]);
  return `<dl class="tech">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
    ${!x.apple && i.url ? `<a class="linkrow" ${tvAttrs(i)}>Resolución e idiomas en Apple TV${icon("ext")}</a>` : ""}`;
}
// En iPhone/iPad, abrir la ficha directamente en la app Apple TV (sin pasar por una ventana de Safari que se queda en blanco).
const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const tvAttrs = i => IOS && i.tv ? `href="${esc("com.apple.tv://" + i.tv.replace(/^https:\/\//, ""))}" data-tvapp="${esc(i.url)}"` : `href="${esc(i.url)}" target="_blank" rel="noopener"`;
function openSheet(id){
  const i = db.items[id]; if (!i) return;
  const d = drop(i), on = W.ids.includes(id), rent = RENT(), t = tgt(id);
  $("#sheet").innerHTML = `<div class="grab"></div><button class="close" data-close aria-label="Cerrar">${icon("x")}</button>
    <div class="dtop"><div class="bg" style="background-image:url('${esc(i.img)}')"></div><img src="${esc(i.img)}" alt="">
      <div class="m"><h3>${esc(i.name)}</h3><div class="s">${[year(i.release), i.genre, i.mins && i.mins + " min", i.rating].filter(Boolean).map(esc).join(" · ")}</div>
      <div class="s">Dirección: ${esc(i.director || "—")}</div><div class="s" id="castLine">${esc(castText(i))}</div><div id="extWrap">${extLinks(i)}</div>
      <div class="s">Estreno en cines: ${fmtDate(i.release)}</div></div></div>
    ${i.removedAt ? `<div class="warn">Retirada de la tienda. Vista por última vez el ${fmtDate(i.lastSeen)}</div>` : ""}
    <div class="prices"><div class="${rent ? "" : "hl"}"><small>Compra HD</small><b>${money(i.hd)}</b>${d && !rent ? `<s>${money(d.prev)}</s>` : minHist(i) && !rent ? `<s class="minh" style="text-decoration:none">mínimo</s>` : ""}</div>
      <div><small>Compra SD</small><b>${money(i.sd)}</b></div><div class="${rent ? "hl" : ""}"><small>Alquiler</small><b>${i.rent ? money(i.rent) : "—"}</b>${d && rent ? `<s>${money(d.prev)}</s>` : ""}</div></div>
    <div class="actions">${i.url && !i.removedAt ? `<a class="btn pri" ${tvAttrs(i)}>${icon("ext")}Ver en Apple TV</a>` : ""}
      ${i.trailer ? `<button class="btn sec" id="tbtn">${icon("play")}Tráiler</button>` : ""}
      <button class="btn sec ${on ? "on" : ""}" id="wbtn">${icon("bookmark")}${on ? "Guardada" : "Guardar"}</button></div>
    <div id="trailerBox"></div>
    ${on ? targetBox(i, t) : ""}
    ${i.desc ? `<p class="desc">${esc(i.desc)}</p>` : ""}${techSheet(i)}${sparkline(H(i), rent ? "alquiler" : "compra HD")}`;
  $("#sheet").dataset.id = id;
  if (needsEnrich(i) && !(SERVER && i.ext && i.ext.apple)){
    $("#castLine").textContent = "Actores: buscando…";
    enrich(i).then(() => {
      if (!$("#sheet").classList.contains("on") || $("#sheet").dataset.id !== id) return;
      $("#castLine").textContent = castText(i); $("#extWrap").innerHTML = extLinks(i);
    });
  }
  $("#wbtn").onclick = () => { toggleWatch(id); openSheet(id); render(); };
  if ($("#tbtn")) $("#tbtn").onclick = () => {
    const b = $("#trailerBox");
    b.innerHTML = b.innerHTML ? "" : `<div class="trailer"><video src="${esc(i.trailer)}" controls autoplay playsinline></video></div>`;
  };
  const tb = $("#tbox");
  if (tb) tb.onclick = e => {
    const b = e.target.closest("[data-tv]"); if (!b) return;
    const m = tb.dataset.m;
    const v = +b.dataset.tv, cur = tgt(id);
    if (cur && cur.m === m && Math.abs(cur.v - v) < 1e-9) delete W.target[id]; else W.target[id] = {v, m};
    saveW(); render(); openSheet(id); $("#sheet").scrollTop = $("#tbox").offsetTop - 120;
  };
  showSheet();
}
function targetBox(i, t){
  const m = settings.mode, v = priceIn(i, m), opts = PRESETS[m].filter(x => v == null || x < v - 1e-9);
  const custom = t && t.m === m && !PRESETS[m].some(x => Math.abs(x - t.v) < 1e-9);
  const sel = x => t && t.m === m && Math.abs(t.v - x) < 1e-9;
  return `<div class="target" id="tbox" data-m="${m}"><span class="lbl">Avísame si ${m === "rent" ? "el alquiler" : "la compra"} baja de${t && t.m !== m ? ` · ahora tienes un aviso de ${t.m === "rent" ? "alquiler" : "compra"} a ${money(t.v)}` : ""}</span>
    <div class="tchips">${opts.map(x => `<button data-tv="${x}" class="${sel(x) ? "on" : ""}">${money(x)}</button>`).join("")}
    ${custom ? `<button data-tv="${t.v}" class="on">${money(t.v)}</button>` : ""}</div></div>`;
}
function genreCounts(){
  const c = {}; for (const i of uniq(inMode(alive()))) if (i.genre) c[i.genre] = (c[i.genre] || 0) + 1; return c;
}
function openFilters(){
  const sel = new Set(settings.genres), counts = genreCounts();
  const names = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
  const draw = () => {
    $("#sheet").innerHTML = `<div class="grab"></div><button class="close" data-close aria-label="Cerrar">${icon("x")}</button>
      <div class="set"><h3>Géneros</h3><p class="sub">Elige uno o varios. Se aplica a todas las pestañas.</p>
      <div class="group"><div class="checks">${names.map(n =>
        `<button class="ck ${sel.has(n) ? "on" : ""}" data-ck="${esc(n)}"><span class="box">${icon("check")}</span><span class="n">${esc(n)}</span><span class="c">${counts[n]}</span></button>`).join("")}</div></div></div>
      <div class="sticky-foot"><button class="btn sec" id="fclear">Quitar filtros</button><button class="btn pri" id="fapply">${sel.size ? `Ver ${sel.size} género${sel.size > 1 ? "s" : ""}` : "Ver todo"}</button></div>`;
    $("#sheet").querySelector(".checks").onclick = e => { const b = e.target.closest("[data-ck]"); if (!b) return; const k = b.dataset.ck; sel.has(k) ? sel.delete(k) : sel.add(k); const st = $("#sheet").scrollTop; draw(); $("#sheet").scrollTop = st; };
    $("#fclear").onclick = () => { sel.clear(); draw(); };
    $("#fapply").onclick = () => { settings.genres = [...sel]; saveSettings(); hideSheet(); render(); };
  };
  draw(); showSheet();
}
function notifBlock(){
  const T = [["weekly", "Resumen semanal", "Una vez a la semana: cuántos estrenos y bajadas de precio hay."],
             ["instant", "Películas nuevas", "Al momento, cada vez que llega una película nueva a la tienda."],
             ["targets", "Mis películas", "Cuando una de tu lista llega a tu precio, baja o deja de venderse."]];
  let st = "";
  if (!notifSupported()) st = `<p class="foot">Este navegador no permite notificaciones. Funcionarán cuando la app esté publicada y añadida a la pantalla de inicio del iPhone.</p>`;
  else if (Notification.permission === "denied") st = `<p class="foot">Las notificaciones están bloqueadas. Actívalas en los ajustes del sistema para Cartelera.</p>`;
  else if (Notification.permission === "default" && Object.values(NP).some(Boolean)) st = `<button class="perm" id="perm">Permitir notificaciones</button>`;
  return `<div class="group"><small>Notificaciones</small><div class="toggles" id="toggles">${T.map(([k, n, d]) =>
    `<button class="tg ${NP[k] ? "on" : ""}" data-tg="${k}" role="switch" aria-checked="${!!NP[k]}"><span class="tx"><b>${n}</b><small>${d}</small></span><span class="sw"></span></button>`).join("")}</div>${st}
    <p class="foot">Por ahora llegan al abrir la app. Cuando la publiquemos llegarán también con la app cerrada.</p></div>`;
}
async function askPermission(){ if (notifSupported() && Notification.permission === "default"){ try{ await Notification.requestPermission(); }catch(e){} } openSettings(); }
function openSettings(){
  const p = applyTheme(), t = x => new Date(x).toLocaleTimeString("es-ES", {hour:"2-digit", minute:"2-digit"});
  const th = [["auto", "Auto", "auto"], ["light", "Claro", "sun"], ["dark", "Oscuro", "moon"]];
  const ts = SERVER ? db.updated : db.lastRefresh;
  $("#sheet").innerHTML = `<div class="grab"></div><button class="close" data-close aria-label="Cerrar">${icon("x")}</button><div class="set"><h3>Ajustes</h3>
    ${notifBlock()}
    <div class="group"><small>Apariencia</small><div class="seg" id="seg">${th.map(([k, n, ic]) => `<button class="${settings.theme === k ? "on" : ""}" data-th="${k}">${icon(ic)}${n}</button>`).join("")}</div>
      <p class="foot">En automático, clara de día y oscura de noche: hoy amanece a las ${t(p.rise)} y anochece a las ${t(p.set)}.</p></div>
    <div class="group"><small>Catálogo</small>
      <button class="rowbtn" id="upd"><span>Actualizar ahora</span><small>${ts ? "Última: " + fmtDate(ts, {day:"numeric", month:"short", hour:"2-digit", minute:"2-digit"}) : ""}</small></button>
      <p class="foot">Versión 15 · ${SERVER ? `Preparado por el servidor: ${(db.total || Object.keys(db.items).length).toLocaleString("es-ES")} películas con historial desde el ${fmtDate(db.firstRefresh)}.`
        : `La app consulta la tienda de Apple directamente y guarda el historial en este dispositivo (${Object.keys(db.items).length.toLocaleString("es-ES")} películas desde el ${fmtDate(db.firstRefresh)}).`}
      Tus películas guardadas se quedan en este dispositivo.</p></div>
    ${SERVER ? "" : `<button class="danger" id="wipe">Borrar historial guardado</button>`}</div>`;
  $("#seg").onclick = e => { const b = e.target.closest("[data-th]"); if (!b) return; settings.theme = b.dataset.th; saveSettings(); render(); openSettings(); };
  $("#toggles").onclick = e => {
    const b = e.target.closest("[data-tg]"); if (!b) return;
    NP[b.dataset.tg] = !NP[b.dataset.tg]; save("cs_notif", NP);
    if (NP[b.dataset.tg] && notifSupported() && Notification.permission === "default") askPermission(); else openSettings();
  };
  if ($("#perm")) $("#perm").onclick = askPermission;
  $("#upd").onclick = () => { hideSheet(); refresh(true); };
  if ($("#wipe")) $("#wipe").onclick = () => { if (confirm("¿Borrar el historial guardado?")){ localStorage.removeItem("cs_db_es"); openDb(); hideSheet(); render(); refresh(true); } };
  const st = $("#sheet").scrollTop; showSheet(); $("#sheet").scrollTop = st;
}
function showSheet(){ if (!$("#sheet").querySelector("#wbtn")) $("#sheet").dataset.id = ""; $("#scrim").classList.add("on"); $("#sheet").scrollTop = 0; requestAnimationFrame(() => $("#sheet").classList.add("on")); }
function hideSheet(){ $("#scrim").classList.remove("on"); $("#sheet").classList.remove("on"); const v = $("#sheet video"); if (v) v.pause(); }

/* ===================== Eventos ===================== */
$("#btnSettings").innerHTML = icon("gear"); $("#btnSearch").innerHTML = icon("search");
$("#brand").onclick = e => { e.preventDefault(); tab = "new"; view = null; closeSearch(); render(); scrollTo({top:0, behavior:"smooth"}); };
$("#searchIcon").innerHTML = icon("search");
$("#nav").onclick = e => { const b = e.target.closest("[data-tab]"); if (!b) return; tab = b.dataset.tab; view = null; closeSearch(); render(); scrollTo({top:0}); };
$("#mode").onclick = e => { const b = e.target.closest("[data-m]"); if (!b || b.dataset.m === settings.mode) return; settings.mode = b.dataset.m; cap = null; saveSettings(); render(); };
$("#activeF").onclick = e => { const b = e.target.closest("[data-rm]"); if (!b) return; settings.genres = settings.genres.filter(g => g !== b.dataset.rm); saveSettings(); render(); };
$("#main").onclick = e => {
  if (e.target.closest("#ack")){ ackAlerts(); return; }
  if (e.target.closest("[data-back]")){ view = null; render(); scrollTo(0, 0); return; }
  const v = e.target.closest("[data-view]"); if (v){ view = v.dataset.view; render(); scrollTo(0, 0); return; }
  const m = e.target.closest("[data-more]"); if (m){ const k = m.dataset.more; shown[k] = (shown[k] || (tab === "deals" ? 36 : 60)) + 48; render(); return; }
  const pd = e.target.closest("[data-period]"); if (pd){ period = +pd.dataset.period; shown.all = 0; render(); return; }
  const dt = e.target.closest("[data-dt]"); if (dt){ dealTab = dt.dataset.dt; render(); return; }
  const cp = e.target.closest("[data-cap]"); if (cp){ const c = +cp.dataset.cap; cap = cap === c ? null : c; render(); return; }
  const c = e.target.closest("[data-id]"); if (c){ e.preventDefault(); openSheet(c.dataset.id); }
};
function closeSearch(){ query = ""; $("#search").value = ""; $("#searchbar").classList.remove("on"); }
$("#btnSearch").onclick = () => { const sb = $("#searchbar"); if (sb.classList.toggle("on")) $("#search").focus(); else { closeSearch(); render(); } };
let st; $("#search").oninput = e => { clearTimeout(st); st = setTimeout(() => { query = e.target.value.trim(); shown.search = 60; render(); searchRemote(query); }, 250); };
$("#searchCancel").onclick = () => { closeSearch(); render(); };
$("#sheet").onclick = e => {
  if (e.target.closest("[data-close]")) return hideSheet();
  // Si la app Apple TV no se abre (el iPhone se queda en la web), se usa el enlace normal.
  const a = e.target.closest("[data-tvapp]");
  if (a){ const web = a.dataset.tvapp; setTimeout(() => { if (!document.hidden) location.href = web; }, 1500); }
};
// Deslizar la hoja hacia abajo para cerrarla (en móvil), como en las apps de iOS.
(() => {
  const sh = $("#sheet"), scrim = $("#scrim");
  let x0 = 0, y0 = 0, t0 = 0, dy = 0, can = false, drag = false;
  const reset = () => { sh.style.transition = ""; sh.style.transform = ""; scrim.style.opacity = ""; };
  sh.addEventListener("touchstart", e => {
    can = innerWidth < 700 && e.touches.length === 1 && sh.scrollTop <= 0 && sh.classList.contains("on");
    drag = false; dy = 0; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = Date.now();
  }, {passive: true});
  sh.addEventListener("touchmove", e => {
    if (!can) return;
    const d = e.touches[0].clientY - y0, dx = e.touches[0].clientX - x0;
    if (!drag){
      if (d < -2 || Math.abs(dx) > Math.abs(d)) { can = false; return; }   // va hacia arriba o de lado: scroll normal
      if (d < 8) return;
      drag = true; sh.style.transition = "none"; y0 += 8;
    }
    dy = Math.max(0, e.touches[0].clientY - y0);
    sh.style.transform = `translateY(${dy}px)`;
    scrim.style.opacity = String(Math.max(0, 1 - dy / sh.offsetHeight));
    e.preventDefault();
  }, {passive: false});
  const end = () => {
    if (!drag) return; drag = false; can = false;
    const fast = dy / Math.max(1, Date.now() - t0) > .5;
    if (dy > Math.min(150, sh.offsetHeight * .3) || (fast && dy > 40)) { sh.style.transition = ""; scrim.style.opacity = ""; sh.style.transform = ""; hideSheet(); }
    else reset();
  };
  sh.addEventListener("touchend", end); sh.addEventListener("touchcancel", end);
})();
$("#scrim").onclick = hideSheet;
addEventListener("keydown", e => { if (e.key === "Escape") hideSheet(); });
// Tirar hacia abajo para buscar novedades (en cualquier pestaña), como en las apps de iOS.
// Devuelve el resultado para enseñarlo: "same" (todo al día), "new" (recarga con datos nuevos) o "error".
async function pullRefresh(){
  if (!SERVER){ await refresh(true); return statusMsg.err ? "error" : "same"; }
  // Con servidor: se mira la fecha de data.js sin descargarlo; si es más nuevo, se recarga la app.
  try{
    const r = await fetch("data.js?t=" + Date.now(), {method: "HEAD", cache: "no-store"});
    const lm = Date.parse(r.headers.get("last-modified") || "");
    // (Pages publica unos minutos después de que el servidor prepare los datos: margen de 15 min)
    if (r.ok && lm && lm > (db.updated || 0) + 15 * 60e3){
      await fetch("data.js", {cache: "reload"});
      try { sessionStorage.setItem("cs_tab", tab); sessionStorage.setItem("cs_pulled", "1"); } catch(e){}
      return "new";
    }
    if (!r.ok) throw new Error(r.status);
    runNotifications();
    return "same";
  }catch(e){ return "error"; }
}
(() => {
  const ind = document.createElement("div"); ind.id = "ptr";
  ind.innerHTML = `<div class="pi">${icon("refresh")}</div><span></span>`; document.body.appendChild(ind);
  const ico = ind.querySelector(".pi"), txt = ind.querySelector("span"), main = $("#main");
  const GO = 70, HOLD = 64, MAX = 110;
  let y0 = 0, x0 = 0, d = 0, can = false, drag = false, running = false;
  const set = (v, anim) => {
    main.style.transition = ind.style.transition = anim ? "transform .3s var(--ease), opacity .3s" : "none";
    main.style.transform = v ? `translateY(${v}px)` : "";
    ind.style.top = $("#hdr").getBoundingClientRect().bottom + "px";
    ind.style.height = v + "px"; ind.style.opacity = String(Math.min(1, v / 40));
  };
  const label = (t, cls) => { txt.textContent = t; ind.dataset.s = cls || ""; };
  addEventListener("touchstart", e => {
    can = !running && e.touches.length === 1 && scrollY <= 0 && !$("#scrim").classList.contains("on") && !e.target.closest("#hdr, #nav, input");
    drag = false; d = 0; y0 = e.touches[0].clientY; x0 = e.touches[0].clientX;
  }, {passive: true});
  addEventListener("touchmove", e => {
    if (!can) return;
    const dy = e.touches[0].clientY - y0, dx = e.touches[0].clientX - x0;
    if (!drag){
      if (dy < -2 || Math.abs(dx) > Math.abs(dy)) { can = false; return; }
      if (dy < 6) return;
      drag = true; y0 += 6; ico.innerHTML = icon("refresh");
    }
    d = Math.min(MAX, Math.max(0, e.touches[0].clientY - y0) * .5);
    set(d); ico.style.transform = `rotate(${d / GO * 300}deg)`;
    label(d >= GO ? "Suelta para actualizar" : "Desliza para actualizar", d >= GO ? "ready" : "");
    if (e.cancelable) e.preventDefault();
  }, {passive: false});
  const end = async () => {
    if (!drag) return; drag = false; can = false;
    if (d < GO){ set(0, true); return; }
    running = true; set(HOLD, true); ico.style.transform = ""; label("Buscando novedades…", "spin");
    const t0 = Date.now(), res = await pullRefresh();
    await new Promise(r => setTimeout(r, Math.max(0, 900 - (Date.now() - t0))));
    if (res === "new"){ label("Hay novedades. Cargando…", "ok"); location.reload(); return; }
    ico.innerHTML = icon(res === "error" ? "alert" : "check");
    label(res === "error" ? "Sin conexión. Inténtalo más tarde" : "Todo al día", res === "error" ? "err" : "ok");
    if (res !== "error") setStatus(""); render();
    await new Promise(r => setTimeout(r, 1300));
    set(0, true); running = false;
  };
  addEventListener("touchend", end); addEventListener("touchcancel", end);
  // Tras recargar por un "tirar para actualizar", confirmarlo.
  try { if (sessionStorage.getItem("cs_pulled")){ sessionStorage.removeItem("cs_pulled"); setTimeout(() => { setStatus("Catálogo actualizado ahora"); }, 300); } } catch(e){}
})();
$("#btnFilter").onclick = openFilters; $("#btnSettings").onclick = openSettings;
addEventListener("scroll", () => $("#hdr").classList.toggle("scrolled", scrollY > 4), {passive: true});
let rz; addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(render, 150); });
document.addEventListener("visibilitychange", () => { if (!document.hidden){ applyTheme(); setStatus(""); refresh(false); } });
setInterval(applyTheme, 60e3);

openDb(); setStatus(""); render();
// Películas guardadas que no vienen en data.js (no están destacadas): se piden a Apple al abrir.
if (SERVER){ const miss = W.ids.filter(id => !db.items[id]); if (miss.length) fetchItems(miss).then(() => { render(); runNotifications(); }); }
const SCHEMA = 2;                       // si el historial guardado es de una versión anterior, se actualiza ya (tráileres, géneros…)
refresh(!SERVER && db.lastRefresh && db.schema !== SCHEMA).then(() => { if (!SERVER && db.lastRefresh && db.schema !== SCHEMA){ db.schema = SCHEMA; saveDb(); } });
runNotifications();
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
