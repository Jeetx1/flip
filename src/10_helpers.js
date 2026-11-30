<!-- ============================================================ THE APP -->
<script id="app">
/* =====================================================================
   FLIP · flash cards you type, write and draw (preview, built from the Design Lab starter)
   Main devices: both. Windows (keyboard + pen) for making cards, iPhone for studying and quick edits.
   - Card face = paper, 4:3, every size in container units, so text and ink line up on every screen.
   - Text: contenteditable with the classic formatting (bold, italic, underline, strike, colour, highlight, size,
     lists, alignment). Ink: vector strokes in a 1000 × 750 space (pen with pressure, marker, highlighter, eraser,
     line, arrow, rectangle, ellipse), so drawings stay sharp and the data file stays small.
   - A pen always draws (setting), so on Windows you type with the keyboard and write with the pen, no switching.
   - Working copy in IndexedDB on every change and at once when the app goes to the background:
     the start screen offers "Continue where you left off" (deck, card, side, study session).
   - Save chain: Save to folder (app folder + 02 BACKUP, Kit.folder.save) → back into the opened file →
     file picker → share sheet (iPhone: Save to Files) → download. Saved elsewhere → asks first.
   Never hard-code theme colours here: tokens or CSS classes. The ink and text palettes are content (they are
   stored in the cards) and sit on paper that is light in every look.
   ===================================================================== */
'use strict';
const APP = { id: 'flip', name: 'FLIP', file: 'FLIP', defaultTheme: 'prism', build: (document.querySelector('meta[name="build"]') || {}).content || 'preview' };

/* ---------------------------------------------------------------- helpers */
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.prototype.slice.call((r || document).querySelectorAll(s));
const NS = 'http://www.w3.org/2000/svg';
const REDUCED = Kit.REDUCED, TOUCH = Kit.TOUCH;
function h(tag, attrs, kids){
  const e = document.createElement(tag);
  for (const a in (attrs || {})){
    const v = attrs[a];
    if (v === null || v === undefined || v === false) continue;
    if (a === 'class') e.className = v;
    else if (a === 'html') e.innerHTML = v;
    /* custom properties (--c, --n …) need setProperty: Object.assign ignores them silently */
    else if (a === 'style' && typeof v === 'object') for (const p in v){ if (p.slice(0, 2) === '--') e.style.setProperty(p, v[p]); else e.style[p] = v[p]; }
    else if (a.slice(0, 2) === 'on' && typeof v === 'function') e.addEventListener(a.slice(2), v);
    else e.setAttribute(a, v === true ? '' : v);
  }
  (kids || []).forEach(k => { if (k !== null && k !== undefined && k !== false) e.appendChild(typeof k === 'string' || typeof k === 'number' ? document.createTextNode(String(k)) : k); });
  return e;
}
const icon = (id, s) => '<svg width="' + (s || 18) + '" height="' + (s || 18) + '"><use href="#i-' + id + '"/></svg>';
const pad = n => String(n).padStart(2, '0');
/* a calendar day is an ISO string handled in UTC; today comes from the local clock (BUILD GUIDE §6.7) */
function today(){ const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function addDays(iso, n){ const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function dayDiff(a, b){ return Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 864e5); }
function dateLong(iso){ const p = iso.split('-'); return p[2] + '.' + p[1] + '.' + p[0]; }
function stampLong(s){ try { const d = new Date(s); return pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + '.' + d.getFullYear() + ', ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); } catch (e){ return ''; } }
function tsd(x, dec){
  dec = dec || 0;
  const s = Math.abs(x).toFixed(dec).split('.');
  return (x < 0 && Math.abs(x) >= Math.pow(10, -dec) / 2 ? '−' : '') + s[0].replace(/\B(?=(\d{3})+(?!\d))/g, '’') + (s[1] ? '.' + s[1] : '');
}
const plural = (n, one, more) => tsd(n) + ' ' + (n === 1 ? one : (more || one + 's'));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ---------------------------------------------------------------- app icon (draft for approval, same series as the FINAL icons:
   pearl tile, one indigo crystal shape with a light and a dark face, the spectral sun, one glint) */
const FLIP_ICON = u => ('<svg viewBox="0 0 100 100" aria-hidden="true"><defs>'
  + '<linearGradient id="__U__pb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#E4E0F7"/></linearGradient>'
  + '<radialGradient id="__U__pg" cx=".15" cy=".05" r=".8"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></radialGradient>'
  + '<filter id="__U__sh" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4"/></filter>'
  + '<linearGradient id="__U__al" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8A7BFF"/><stop offset="1" stop-color="#5B48F5"/></linearGradient>'
  + '<linearGradient id="__U__ar" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4632E6"/><stop offset="1" stop-color="#2416A0"/></linearGradient>'
  + '<linearGradient id="__U__cr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#E6E1FF"/><stop offset="1" stop-color="#B9AEFF"/></linearGradient>'
  + '<linearGradient id="__U__sp" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#16B2E3"/><stop offset=".35" stop-color="#1FC796"/><stop offset=".65" stop-color="#FFAA2E"/><stop offset="1" stop-color="#FF5C8A"/></linearGradient>'
  + '<radialGradient id="__U__sun" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#FFF1DC"/></radialGradient>'
  + '<clipPath id="__U__cf"><rect x="26" y="40" width="52" height="36" rx="5"/></clipPath></defs>'
  + '<rect width="100" height="100" fill="url(#__U__pb)"/><rect width="100" height="100" fill="url(#__U__pg)"/>'
  + '<circle cx="74" cy="25" r="9" fill="url(#__U__sun)"/><circle cx="74" cy="25" r="9" fill="none" stroke="url(#__U__sp)" stroke-width="1.6"/>'
  + '<ellipse cx="52" cy="82" rx="30" ry="4" fill="#3A28C9" opacity=".25" filter="url(#__U__sh)"/>'
  + '<rect x="20" y="30" width="50" height="35" rx="5" fill="url(#__U__cr)" transform="rotate(-11 45 47)"/>'
  + '<g transform="rotate(5 52 58)"><g clip-path="url(#__U__cf)"><rect x="26" y="40" width="52" height="36" fill="url(#__U__al)"/><polygon points="58,40 78,40 78,76 44,76" fill="url(#__U__ar)"/></g>'
  + '<path d="M31 40.2h42" stroke="url(#__U__sp)" stroke-width="1.6" stroke-linecap="round"/>'
  + '<path d="M33 52h20M33 59h13" stroke="#FFFFFF" stroke-opacity=".6" stroke-width="2.6" stroke-linecap="round"/>'
  + '<path d="M31 35.38 Q31.3465 39.6535 35.62 40 Q31.3465 40.3465 31 44.62 Q30.6535 40.3465 26.38 40 Q30.6535 39.6535 31 35.38Z" fill="#FFFFFF"/></g>'
  + '</svg>').replace(/__U__/g, u);

/* ---------------------------------------------------------------- data model
   { app:'flip', v:1, saved, settings:{ theme }, decks:[{ id, name, colour 1..5, created, cards:[card] }], log:{ 'YYYY-MM-DD': reviews } }
   card: { id, created, updated, front:side, back:side, srs:{ box, due, reps, lapses, last } }
   side: { html, ink:[stroke] }   stroke: { t:'pen|marker|hl|line|arrow|rect|ellipse', c:'#rrggbb', w, p:[x,y(,pressure)…], pr?:1, f?:1 }
   Unknown fields are always kept. */
const W = 1000, H = 750;
const blank = () => ({ app: APP.id, v: 1, saved: null, settings: {}, decks: [], log: {} });
let DATA = blank();
const newSide = () => ({ html: '', ink: [] });
function newCard(){ const t = new Date().toISOString(); return { id: uid(), created: t, updated: t, front: newSide(), back: newSide(), srs: { box: 0, due: null, reps: 0, lapses: 0, last: null } }; }

const OK_TAGS = { B: 1, STRONG: 1, I: 1, EM: 1, U: 1, S: 1, STRIKE: 1, SPAN: 1, FONT: 1, BR: 1, DIV: 1, P: 1, UL: 1, OL: 1, LI: 1, SUB: 1, SUP: 1, MARK: 1 };
const DROP_TAGS = { SCRIPT: 1, STYLE: 1, IFRAME: 1, OBJECT: 1, EMBED: 1, SVG: 1, LINK: 1, META: 1, VIDEO: 1, AUDIO: 1, CANVAS: 1, TEMPLATE: 1, FORM: 1, INPUT: 1, BUTTON: 1, TEXTAREA: 1, SELECT: 1 };
const OK_STYLE = ['color', 'background-color', 'text-align', 'font-weight', 'font-style', 'text-decoration-line'];
/* pictures live inside the card's text as embedded data (never a link to elsewhere); width as a share of the card */
const IMG_SRC = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
/* text from a file or the clipboard: only formatting and embedded pictures survive (no scripts, links, fonts or sizes from elsewhere) */
function clean(html){
  const t = document.createElement('template'); t.innerHTML = String(html || '');
  (function walk(n){
    Array.prototype.slice.call(n.childNodes).forEach(c => {
      if (c.nodeType === 3) return;
      if (c.nodeType !== 1){ c.remove(); return; }
      if (c.tagName === 'IMG'){
        const src = c.getAttribute('src') || '', w = /^(\d{1,3})%$/.exec(c.style.width || '');
        if (!IMG_SRC.test(src)){ c.remove(); return; }
        Array.prototype.slice.call(c.attributes).forEach(a => c.removeAttribute(a.name));
        c.setAttribute('src', src); if (w && +w[1] >= 10 && +w[1] <= 100) c.setAttribute('style', 'width:' + w[1] + '%');
        return;
      }
      if (DROP_TAGS[c.tagName]){ c.remove(); return; }
      walk(c);
      if (!OK_TAGS[c.tagName]){ c.replaceWith.apply(c, Array.prototype.slice.call(c.childNodes)); return; }
      Array.prototype.slice.call(c.attributes).forEach(a => {
        const n2 = a.name.toLowerCase();
        if (n2 === 'style'){
          const keep = OK_STYLE.map(p => { const v = c.style.getPropertyValue(p); return v && !/url|expression/i.test(v) ? p + ':' + v : ''; }).filter(Boolean).join(';');
          if (keep) c.setAttribute('style', keep); else c.removeAttribute('style');
        } else if (!(c.tagName === 'FONT' && (n2 === 'size' || n2 === 'color'))) c.removeAttribute(a.name);
      });
    });
  })(t.content);
  return t.innerHTML;
}
function textOf(html){ const t = document.createElement('template'); t.innerHTML = html || ''; return (t.content.textContent || '').replace(/\s+/g, ' ').trim(); }
const sideBlank = s => !s || (!textOf(s.html) && !(s.ink && s.ink.length) && !/<img\b/i.test(s.html || ''));
const cardBlank = c => sideBlank(c.front) && sideBlank(c.back);
function normSide(s){ s = s && typeof s === 'object' ? s : {}; s.html = clean(s.html); s.ink = Array.isArray(s.ink) ? s.ink.filter(k => k && typeof k.t === 'string' && Array.isArray(k.p)) : []; return s; }
function normalize(d){
  d = d && typeof d === 'object' ? d : blank();
  d.app = APP.id; d.v = d.v || 1; d.settings = d.settings && typeof d.settings === 'object' ? d.settings : {};
  d.log = d.log && typeof d.log === 'object' ? d.log : {};
  d.decks = (Array.isArray(d.decks) ? d.decks : []).filter(k => k && typeof k === 'object').map(k => {
    k.id = k.id || uid(); k.name = String(k.name || 'Deck'); k.colour = clamp(Number(k.colour) || 1, 1, 5); k.created = k.created || new Date().toISOString();
    k.cards = (Array.isArray(k.cards) ? k.cards : []).filter(c => c && typeof c === 'object').map(c => {
      c.id = c.id || uid(); c.front = normSide(c.front); c.back = normSide(c.back);
      c.srs = Object.assign({ box: 0, due: null, reps: 0, lapses: 0, last: null }, c.srs || {});
      c.created = c.created || new Date().toISOString(); c.updated = c.updated || c.created; return c;
    });
    return k;
  });
  return d;
}
const deckById = id => DATA.decks.find(d => d.id === id) || null;
const cardById = (d, id) => d ? d.cards.find(c => c.id === id) || null : null;
const counts = () => DATA.decks.reduce((a, d) => (a.cards += d.cards.length, a), { decks: DATA.decks.length, cards: 0 });

/* ---------------------------------------------------------------- spaced repetition (Leitner boxes)
   A new card is due at once. Again → box 0, again today (and once more at the end of this session);
   Hard → half the box's interval; Good → next box; Easy → two boxes up. */
const IV = [0, 1, 2, 4, 8, 16, 32, 64, 128];
const isDue = (c, t) => !cardBlank(c) && (!c.srs.due || c.srs.due <= (t || today()));
const isNew = c => !c.srs.reps;
function nextOf(c, g){
  const b = c.srs.box || 0;
  if (g === 'again') return { box: 0, days: 0 };
  if (g === 'hard') { const nb = Math.max(1, b); return { box: nb, days: Math.max(1, Math.round(IV[nb] / 2)) }; }
  if (g === 'good') { const nb = Math.min(IV.length - 1, b + 1); return { box: nb, days: IV[nb] }; }
  const nb = Math.min(IV.length - 1, b + 2); return { box: nb, days: IV[nb] };
}
const fmtDays = n => n <= 0 ? 'today' : n === 1 ? '1 day' : n < 30 ? n + ' days' : '≈ ' + Math.round(n / 30) + ' mo';
function grade(c, g){
  const t = today(), n = nextOf(c, g);
  c.srs.box = n.box; c.srs.due = addDays(t, n.days); c.srs.reps = (c.srs.reps || 0) + 1; c.srs.last = t;
  if (g === 'again') c.srs.lapses = (c.srs.lapses || 0) + 1;
  DATA.log[t] = (DATA.log[t] || 0) + 1;
}

/* ---------------------------------------------------------------- per-device preferences (not in the file) */
const PREF_KEY = 'flip.prefs';
let PREF = { penDraws: true, shuffle: true, reverse: false };
try { Object.assign(PREF, JSON.parse(localStorage.getItem(PREF_KEY) || '{}')); } catch (e){}
function savePref(){ try { localStorage.setItem(PREF_KEY, JSON.stringify(PREF)); } catch (e){} }

/* ---------------------------------------------------------------- the working copy (Continue where you left off)
   IndexedDB, because handwriting adds up and the origin's localStorage is shared with the other apps.
   Falls back to localStorage where IndexedDB is not available (some local-file browsers). */
const Work = (function(){
  const DB = 'flip-work', LS = 'flip.work';
  let dbp = null;
  function db(){
    if (!dbp) dbp = new Promise((ok, no) => {
      try { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }
      catch (e){ no(e); }
    });
    return dbp;
  }
  async function get(k){
    try { const d = await db(); return await new Promise((ok, no) => { const q = d.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => ok(q.result === undefined ? null : q.result); q.onerror = () => no(q.error); }); }
    catch (e){ if (k !== 'work') return null; try { return JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e2){ return null; } }
  }
  async function put(k, v){
    try { const d = await db(); await new Promise((ok, no) => { const tx = d.transaction('kv', 'readwrite'); if (v === null) tx.objectStore('kv').delete(k); else tx.objectStore('kv').put(v, k); tx.oncomplete = () => ok(); tx.onerror = () => no(tx.error); tx.onabort = () => no(tx.error); }); return true; }
    catch (e){
      if (k !== 'work') return false;
      try { if (v === null) localStorage.removeItem(LS); else localStorage.setItem(LS, JSON.stringify(v)); return true; } catch (e2){ return false; }
    }
  }
  return { get, put };
})();
let STARTED = false, dirty = false, workT = null, workFailed = false;
let FILE = { name: null, handle: null, basis: null };
function scheduleWork(){ if (!STARTED) return; clearTimeout(workT); workT = setTimeout(writeWork, 350); }
async function writeWork(){
  clearTimeout(workT); workT = null;
  if (!STARTED) return;
  flushText();
  const ok = await Work.put('work', { v: 1, at: new Date().toISOString(), data: DATA, ui: uiState(), dirty, fileName: FILE.name, basis: FILE.basis });
  if (!ok && !workFailed){ workFailed = true; toast('Could not keep a working copy', { type: 'error', sub: 'The storage on this device may be full. Save your file now.', ms: 7000 }); }
  if (ok) workFailed = false;
}
/* every change to the cards goes through here */
function touch(){ setDirty(true); scheduleWork(); }

/* ---------------------------------------------------------------- unsaved state */
const fileName = () => today() + '_' + APP.file + '.json';
const copyName = () => today() + '_' + APP.file + ' COPY.json';
function setDirty(v){
  dirty = v;
  $$('.save').forEach(b => {
    b.classList.toggle('is-dirty', v);
    $('.btn__label', b).textContent = v ? 'Save' : 'Saved';
    b.title = v ? 'Unsaved changes (Ctrl/Cmd + S)' : 'Everything is saved';
  });
}
function fileLine(){ $('#fileLine').textContent = FILE.name ? FILE.name : (counts().cards ? 'Not saved to a file yet' : 'No data file yet'); }

