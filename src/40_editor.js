/* ---------------------------------------------------------------- editor */
let undoS = [], redoS = [], textT = null, SEL = null;
const edDeck = () => deckById(UI.deck);
const edCard = () => cardById(edDeck(), UI.card);
const edSide = () => { const c = edCard(); return c ? c[UI.side] : null; };
function flushText(){
  if (textT === null) return;
  clearTimeout(textT); textT = null;
  const s = edSide(); if (!s) return;
  const html = clean($('#edText').innerHTML);
  if (html !== s.html){ s.html = html; edCard().updated = new Date().toISOString(); setDirty(true); }
}
function leaveEditor(){
  flushText(); closePop();
  const d = edDeck(), c = edCard();
  /* a new card left completely empty is not kept */
  if (d && c && c._fresh && cardBlank(c)){ d.cards = d.cards.filter(x => x !== c); UI.card = null; }
  if (c) delete c._fresh;
}
function renderEditor(){
  const d = edDeck(), c = edCard(); if (!d || !c){ show(d ? 'deck' : 'home'); return; }
  $('#edDeckName').textContent = d.name;
  const i = d.cards.indexOf(c);
  $('#edCount').textContent = (i + 1) + ' / ' + d.cards.length;
  $('#edPrev').disabled = i <= 0; $('#edNext').disabled = i >= d.cards.length - 1;
  const seg = $('#sideSeg'), k = UI.side === 'back' ? 1 : 0;
  seg.style.setProperty('--i', k);
  $$('button', seg).forEach((b, j) => { b.classList.toggle('is-active', j === k); b.setAttribute('aria-pressed', j === k ? 'true' : 'false'); });
  $('#edSideLabel').textContent = UI.side === 'back' ? 'Back' : 'Front';
  const t = $('#edText'); t.innerHTML = c[UI.side].html;
  undoS = []; redoS = []; SEL = null;
  buildTools(); setMode(UI.mode, true);
  requestAnimationFrame(paintBase);
  updateEmpty();
}
function updateEmpty(){
  const s = edSide(), t = $('#edText');
  $('#edFace').classList.toggle('is-empty', !!s && !(t.textContent || '').trim() && !t.querySelector('li, img') && !s.ink.length && document.activeElement !== t);
}
function paintBase(){ const s = edSide(); if (s) paint($('#edFace canvas.base'), s.ink); }
function gotoCard(step){
  const d = edDeck(), c = edCard(); if (!d || !c) return;
  const i = d.cards.indexOf(c) + step; if (i < 0 || i >= d.cards.length) return;
  leaveEditor();
  const nd = edDeck(); const ni = nd.cards.indexOf(d.cards[i]);
  UI.card = d.cards[i].id; UI.side = 'front';
  if (ni >= 0) renderEditor(); else show('deck');
  scheduleWork();
}
function setSide(side){
  if (UI.side === side) return;
  flushText(); UI.side = side; renderEditor();
  $('#sideSeg').dispatchEvent(new CustomEvent('dl:seg', { bubbles: true }));
  scheduleWork();
}
async function deleteCard(){
  const d = edDeck(), c = edCard(); if (!d || !c) return;
  if (!cardBlank(c) && !(await confirmDialog({ title: 'Delete this card?', text: 'Both sides go. Your last saved file still has it until you save again.', confirm: 'Delete card' }))) return;
  const i = d.cards.indexOf(c); d.cards.splice(i, 1);
  touch(); toast('Card deleted', { type: 'info' });
  if (!d.cards.length){ UI.card = null; show('deck'); return; }
  UI.card = d.cards[Math.min(i, d.cards.length - 1)].id; UI.side = 'front'; renderEditor();
}

/* ---- the toolbar */
const TEXT_COLOURS = ['#1B1B1F', '#2563EB', '#DC2626', '#16A34A', '#EA580C', '#7C3AED', '#DB2777', '#0891B2', '#6B7280', '#A16207', '#FFFFFF'];
const HL_COLOURS = ['#FDE047', '#86EFAC', '#F9A8D4', '#93C5FD', '#FDBA74', '#C4B5FD'];
const SIZES = [['Small', 2], ['Normal', 3], ['Large', 5], ['Huge', 6]];
function tb(id, html, title, fn, extra){ const b = h('button', Object.assign({ type: 'button', class: 'tb', 'data-t': id, title, 'aria-label': title, html }, extra || {})); b.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch' || true) e.preventDefault(); }); b.addEventListener('click', e => fn(e, b)); return b; }
function buildTools(){
  const T = $('#tools'); if (T._built) { syncTools(); return; } T._built = true;
  const seg = h('div', { class: 'segmented', style: { '--n': 2 } }, [h('span', { class: 'segmented__thumb' }),
    h('button', { type: 'button', 'data-mode': 'type', onclick: () => setMode('type') }, ['Type']), h('button', { type: 'button', 'data-mode': 'draw', onclick: () => setMode('draw') }, ['Draw'])]);
  seg.id = 'modeSeg';
  const sep = () => h('span', { class: 'sep' });
  const g = (form, kids) => h('div', { class: 'grp', 'data-for': form }, kids);
  T.appendChild(seg);
  T.appendChild(g('type', [sep(),
    tb('bold', '<b>B</b>', 'Bold (Ctrl+B)', () => exec('bold')),
    tb('italic', '<em>I</em>', 'Italic (Ctrl+I)', () => exec('italic')),
    tb('underline', '<u>U</u>', 'Underline (Ctrl+U)', () => exec('underline')),
    tb('strikeThrough', '<s>S</s>', 'Strike through', () => exec('strikeThrough')),
    sep(),
    tb('tcolor', '<span style="font-size:16px">A</span><i class="bar"></i>', 'Text colour', (e, b) => colourPop(b, 'text')),
    tb('hilite', icon('hl', 19) + '<i class="bar"></i>', 'Highlight', (e, b) => colourPop(b, 'hl')),
    tb('size', icon('size', 20), 'Text size', (e, b) => sizePop(b)),
    sep(),
    tb('insertUnorderedList', icon('ul', 19), 'Bullet list', () => exec('insertUnorderedList')),
    tb('insertOrderedList', icon('ol', 19), 'Numbered list', () => exec('insertOrderedList')),
    tb('justifyLeft', icon('al', 19), 'Align left', () => exec('justifyLeft')),
    tb('justifyCenter', icon('ac', 19), 'Centre', () => exec('justifyCenter')),
    tb('clear', icon('clear', 19), 'Clear formatting', () => { exec('removeFormat'); exec('hiliteColor', 'transparent'); })
  ]));
  T.appendChild(g('draw', [sep(),
    tb('pen', icon('pen', 19), 'Pen (P)', () => setTool('pen')),
    tb('marker', icon('marker', 19), 'Marker (M)', () => setTool('marker')),
    tb('hl', icon('hl', 19), 'Highlighter (H)', () => setTool('hl')),
    tb('eraser', icon('eraser', 19), 'Eraser (E): wipes whole strokes', () => setTool('eraser')),
    sep(),
    tb('line', icon('line', 19), 'Line (L)', () => setTool('line')),
    tb('arrow', icon('arrow', 19), 'Arrow (A)', () => setTool('arrow')),
    tb('rect', icon('rect', 19), 'Rectangle (R)', () => setTool('rect')),
    tb('ellipse', icon('ellipse', 19), 'Circle / ellipse (O)', () => setTool('ellipse')),
    tb('fill', icon('fill', 19), 'Fill shapes', () => { UI.fill = !UI.fill; syncTools(); scheduleWork(); }),
    sep(),
    tb('icolor', '<i class="ink-dot"></i>', 'Ink colour', (e, b) => colourPop(b, UI.tool === 'hl' ? 'hl' : 'ink')),
    tb('width', '<i class="wd"></i>', 'Line width', () => { UI.width = (UI.width + 1) % 3; syncTools(); scheduleWork(); })
  ]));
  T.appendChild(g('type draw', [sep(),
    tb('image', icon('image', 19), 'Add a picture (or paste one with Ctrl+V)', () => pickImages()),
    sep(),
    tb('undo', icon('undo', 19), 'Undo (Ctrl+Z)', () => undo()),
    tb('redo', icon('redo', 19), 'Redo (Ctrl+Y)', () => redo())
  ]));
  T.appendChild(g('draw', [tb('wipe', icon('trash', 18), 'Clear the drawing on this side', () => wipeInk())]));
  syncTools();
}
function syncTools(){
  const T = $('#tools');
  T.classList.toggle('m-type', UI.mode === 'type'); T.classList.toggle('m-draw', UI.mode === 'draw');
  const seg = $('#modeSeg'), k = UI.mode === 'draw' ? 1 : 0;
  seg.style.setProperty('--i', k); $$('button', seg).forEach((b, j) => b.classList.toggle('is-active', j === k));
  ['pen', 'marker', 'hl', 'eraser', 'line', 'arrow', 'rect', 'ellipse'].forEach(t => { const b = $('[data-t="' + t + '"]', T); if (b) b.classList.toggle('is-on', UI.tool === t); });
  $('[data-t="fill"]', T).classList.toggle('is-on', !!UI.fill);
  $('[data-t="icolor"] .ink-dot', T).style.setProperty('--c', UI.tool === 'hl' ? UI.hl : UI.color);
  $('[data-t="tcolor"] .bar', T).style.setProperty('--c', UI.color);
  $('[data-t="hilite"] .bar', T).style.setProperty('--c', UI.hl);
  const wd = $('[data-t="width"] .wd', T), base = WIDTHS[UI.tool] || WIDTHS.pen; wd.style.height = [2, 4, 7][UI.width] + 'px';
  $('[data-t="width"]', T).title = 'Line width: ' + ['thin', 'medium', 'thick'][UI.width] + ' (' + base.length + ' steps)';
  const f = $('#edFace'); f.classList.toggle('is-draw', UI.mode === 'draw');
  ['pen', 'marker', 'hl', 'eraser', 'line', 'arrow', 'rect', 'ellipse'].forEach(t => f.classList.toggle('tool-' + t, UI.tool === t));
  syncFormatState();
}
function syncFormatState(){
  if (UI.mode !== 'type') return;
  ['bold', 'italic', 'underline', 'strikeThrough', 'insertUnorderedList', 'insertOrderedList'].forEach(c => {
    const b = $('[data-t="' + c + '"]', $('#tools')); if (!b) return;
    let on = false; try { on = inEditor() && document.queryCommandState(c); } catch (e){}
    b.classList.toggle('is-on', on);
  });
}
function setMode(m, quiet){
  UI.mode = m;
  const t = $('#edText');
  t.setAttribute('contenteditable', m === 'type' ? 'true' : 'false');
  if (m === 'draw' && document.activeElement === t) t.blur();
  $('#edNote').textContent = m === 'type'
    ? (PREF.penDraws ? 'Type with the keyboard; a pen always draws. Select words, then format them.' : 'Type with the keyboard. Switch to Draw to write by hand.')
    : 'Write with the pen, your finger or the mouse. Shift keeps shapes square and lines straight.';
  syncTools(); closePop();
  if (!quiet){ $('#modeSeg').dispatchEvent(new CustomEvent('dl:seg', { bubbles: true })); scheduleWork(); if (m === 'type') focusEnd(); }
}
function setTool(t){ UI.tool = t; if (UI.mode !== 'draw') setMode('draw'); syncTools(); closePop(); scheduleWork(); }

/* ---- text formatting (execCommand: old, but the one way that works the same in Safari, Edge and Chrome) */
function inEditor(){ const s = window.getSelection(); return !!(s && s.rangeCount && $('#edText').contains(s.anchorNode)); }
document.addEventListener('selectionchange', () => {
  if (UI.page !== 'edit') return;
  if (inEditor()){ SEL = window.getSelection().getRangeAt(0).cloneRange(); syncFormatState(); }
});
function restoreSel(){
  const t = $('#edText');
  if (inEditor()) return;
  t.focus({ preventScroll: true });
  const s = window.getSelection();
  if (SEL && t.contains(SEL.startContainer)){ s.removeAllRanges(); s.addRange(SEL); }
  else { const r = document.createRange(); r.selectNodeContents(t); r.collapse(false); s.removeAllRanges(); s.addRange(r); }
}
function focusEnd(){ const t = $('#edText'); if (document.activeElement === t) return; t.focus({ preventScroll: true }); const r = document.createRange(), s = window.getSelection(); r.selectNodeContents(t); r.collapse(false); s.removeAllRanges(); s.addRange(r); }
function exec(cmd, val){
  if (UI.mode !== 'type') setMode('type', true);
  restoreSel();
  try { document.execCommand('styleWithCSS', false, cmd !== 'fontSize'); } catch (e){}
  let ok = false;
  try { ok = document.execCommand(cmd, false, val === undefined ? null : val); } catch (e){}
  if (!ok && cmd === 'hiliteColor') try { document.execCommand('backColor', false, val); } catch (e){}
  onTextInput(); syncFormatState();
}
function onTextInput(){
  clearTimeout(textT); textT = setTimeout(flushText, 250);
  if (!dirty) setDirty(true);
  scheduleWork(); updateEmpty();
}

/* ---- popovers: colours and sizes */
let POP = null;
function closePop(){ if (POP){ const p = POP; POP = null; p.el.remove(); document.removeEventListener('pointerdown', p.off, true); if (p.onClose) p.onClose(); } }
function popover(anchor, content){
  closePop();
  const p = h('div', { class: 'pop' }, content);
  p.addEventListener('pointerdown', e => { if (!e.target.closest('label, input')) e.preventDefault(); });
  document.body.appendChild(p);
  const r = anchor.getBoundingClientRect();
  let top = r.bottom + 8; if (top + p.offsetHeight > window.innerHeight - 8) top = Math.max(8, r.top - p.offsetHeight - 8);
  p.style.left = clamp(r.left, 8, window.innerWidth - p.offsetWidth - 8) + 'px'; p.style.top = top + 'px';
  const off = e => { if (!p.contains(e.target) && !anchor.contains(e.target)) closePop(); };
  setTimeout(() => document.addEventListener('pointerdown', off, true), 0);
  POP = { el: p, off };
}
function colourPop(anchor, kind){
  if (POP && POP.anchor === anchor){ closePop(); return; }
  const list = kind === 'hl' ? HL_COLOURS : TEXT_COLOURS, curr = kind === 'hl' ? UI.hl : UI.color;
  const pick = c => {
    if (kind === 'hl'){ UI.hl = c; if (UI.mode === 'type' || anchor.dataset.t === 'hilite') exec('hiliteColor', c); }
    else { UI.color = c; if (anchor.dataset.t === 'tcolor') exec('foreColor', c); }
    syncTools(); scheduleWork(); closePop();
  };
  const custom = h('label', { title: 'Any colour' }, [h('input', { type: 'color', value: curr, onchange: e => pick(e.target.value.toUpperCase()) })]);
  const kids = list.map(c => h('button', { type: 'button', class: c === curr ? 'is-on' : '', style: { '--c': c }, 'aria-label': c, onclick: () => pick(c) }));
  if (kind === 'hl' && anchor.dataset.t === 'hilite') kids.push(h('button', { type: 'button', class: 'none', 'aria-label': 'No highlight', html: icon('x', 14), onclick: () => { exec('hiliteColor', 'transparent'); closePop(); } }));
  kids.push(custom);
  popover(anchor, [h('span', { class: 'row-label' }, [kind === 'hl' ? 'Highlight' : kind === 'text' ? 'Text colour' : 'Ink colour']), h('div', { class: 'pal' }, kids)]);
  POP.anchor = anchor;
}
function sizePop(anchor){
  if (POP && POP.anchor === anchor){ closePop(); return; }
  popover(anchor, SIZES.map(([l, n]) => h('button', { type: 'button', class: 'menu__item', style: { fontSize: [12, 14, 17, 21][SIZES.findIndex(s => s[1] === n)] + 'px' }, onclick: () => { exec('fontSize', n); closePop(); } }, [l])));
  POP.anchor = anchor;
}

/* ---- pictures: toolbar button, Ctrl+V and drag and drop. They sit in the card's text (embedded, scaled down so the
   file stays small) and the ink is drawn on top, so a screenshot can be marked up with the pen. */
const IMG_MAX = 1600;                                         // longest side in pixels
function imageFiles(dt){
  if (!dt) return [];
  const fromItems = Array.prototype.slice.call(dt.items || []).filter(i => i.kind === 'file' && /^image\//.test(i.type)).map(i => i.getAsFile()).filter(Boolean);
  return fromItems.length ? fromItems : Array.prototype.slice.call(dt.files || []).filter(f => /^image\//.test(f.type));
}
function loadImage(file){
  return new Promise((ok, no) => {
    const u = URL.createObjectURL(file), im = new Image();
    im.onload = () => { URL.revokeObjectURL(u); ok(im); };
    im.onerror = () => { URL.revokeObjectURL(u); no(new Error('not a picture')); };
    im.src = u;
  });
}
async function imageData(file){
  const im = await loadImage(file), k = Math.min(1, IMG_MAX / Math.max(im.naturalWidth, im.naturalHeight, 1));
  const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(im.naturalWidth * k)); cv.height = Math.max(1, Math.round(im.naturalHeight * k));
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, cv.width, cv.height);   // see-through parts on white, like the paper
  ctx.imageSmoothingQuality = 'high'; ctx.drawImage(im, 0, 0, cv.width, cv.height);
  /* screenshots stay sharp as PNG while small; photos and big shots go lossy (WebP, or JPEG where WebP can't be written) */
  if (file.type === 'image/png'){ const p = cv.toDataURL('image/png'); if (p.length < 450000) return p; }
  const w = cv.toDataURL('image/webp', .86);
  return /^data:image\/webp/.test(w) ? w : cv.toDataURL('image/jpeg', .86);
}
async function insertImages(files){
  if (!files.length || UI.page !== 'edit') return;
  const was = UI.mode;
  if (was !== 'type') setMode('type', true);
  let n = 0;
  for (const f of files){
    try {
      const src = await imageData(f);
      restoreSel();
      document.execCommand('insertHTML', false, '<img src="' + src + '">');
      n++;
    } catch (e){ toast('Could not add that picture', { type: 'error', sub: (f.name || 'The file') + ' is not a picture this browser can read.' }); }
  }
  if (n){ onTextInput(); flushText(); }
  if (was !== 'type') setMode(was, true);
}
function pickImages(){
  const inp = h('input', { type: 'file', accept: 'image/*', multiple: true, style: { position: 'fixed', left: '-9999px' } });
  inp.addEventListener('change', () => { const f = Array.prototype.slice.call(inp.files || []); inp.remove(); insertImages(f); });
  document.body.appendChild(inp); inp.click();
}
const IMG_SIZES = [['Small', 25], ['Medium', 50], ['Large', 75], ['Full width', 100]];
function imagePop(img){
  if (POP && POP.anchor === img){ closePop(); return; }
  const cur = (/^(\d+)%$/.exec(img.style.width) || [])[1];
  const set = w => { if (w) img.style.width = w + '%'; else img.removeAttribute('style'); onTextInput(); closePop(); };
  popover(img, [h('span', { class: 'row-label' }, ['Picture']),
    ...IMG_SIZES.map(([l, w]) => h('button', { type: 'button', class: 'menu__item' + (String(w) === cur ? ' is-selected' : ''), onclick: () => set(w) }, [l])),
    h('button', { type: 'button', class: 'menu__item' + (cur ? '' : ' is-selected'), onclick: () => set(0) }, ['Natural size']),
    h('button', { type: 'button', class: 'menu__item', 'data-act': 'remove', onclick: () => { img.remove(); onTextInput(); flushText(); closePop(); } }, ['Remove picture'])]);
  img.classList.add('is-sel');
  POP.anchor = img; POP.onClose = () => { img.classList.remove('is-sel'); if (!img.getAttribute('class')) img.removeAttribute('class'); };
}

/* ---- undo/redo: ink in Draw, the browser's own text undo in Type */
const snap = () => JSON.stringify(edSide().ink);
function pushUndo(){ undoS.push(snap()); if (undoS.length > 60) undoS.shift(); redoS = []; }
function undo(){
  if (UI.mode === 'type' && !undoS.length){ restoreSel(); try { document.execCommand('undo'); } catch (e){} onTextInput(); return; }
  if (!undoS.length) return;
  redoS.push(snap()); edSide().ink = JSON.parse(undoS.pop()); inkChanged();
}
function redo(){
  if (UI.mode === 'type' && !redoS.length){ restoreSel(); try { document.execCommand('redo'); } catch (e){} onTextInput(); return; }
  if (!redoS.length) return;
  undoS.push(snap()); edSide().ink = JSON.parse(redoS.pop()); inkChanged();
}
function inkChanged(){ edCard().updated = new Date().toISOString(); paintBase(); updateEmpty(); touch(); }
async function wipeInk(){
  const s = edSide(); if (!s || !s.ink.length) return;
  if (!(await confirmDialog({ title: 'Clear the drawing?', text: 'All handwriting and shapes on this side go. The typed text stays. Undo brings it back.', confirm: 'Clear drawing' }))) return;
  pushUndo(); s.ink = []; inkChanged();
}

/* ---- the pen: pointer events on the face (pen pressure, coalesced points, palm-free: one pointer at a time) */
let CUR = null, liveRAF = 0;
function toUnits(e){
  const r = $('#edFace').getBoundingClientRect();
  return { x: Math.round(clamp((e.clientX - r.left) / r.width, 0, 1) * W * 10) / 10, y: Math.round(clamp((e.clientY - r.top) / r.height, 0, 1) * H * 10) / 10 };
}
const prOf = e => Math.round(clamp(e.pressure || .5, .05, 1) * 100);
function wantsDraw(e){ return UI.mode === 'draw' || (e.pointerType === 'pen' && PREF.penDraws); }
function drawLive(){
  if (liveRAF) return;
  liveRAF = requestAnimationFrame(() => { liveRAF = 0; paint($('#edFace canvas.live'), CUR && CUR.s ? [CUR.s] : []); });
}
function distSeg(px, py, x0, y0, x1, y1){
  const dx = x1 - x0, dy = y1 - y0, L = dx * dx + dy * dy;
  const t = L ? clamp(((px - x0) * dx + (py - y0) * dy) / L, 0, 1) : 0;
  return Math.hypot(px - (x0 + t * dx), py - (y0 + t * dy));
}
function hits(s, x, y, r){
  const P = s.p, st = s.pr ? 3 : 2, n = Math.floor(P.length / st), pad2 = r + s.w / 2;
  if (FREE[s.t]){
    if (n === 1) return Math.hypot(P[0] - x, P[1] - y) <= pad2;
    for (let i = 1; i < n; i++) if (distSeg(x, y, P[(i - 1) * st], P[(i - 1) * st + 1], P[i * st], P[i * st + 1]) <= pad2) return true;
    return false;
  }
  const x0 = Math.min(P[0], P[2]), x1 = Math.max(P[0], P[2]), y0 = Math.min(P[1], P[3]), y1 = Math.max(P[1], P[3]);
  if (s.t === 'rect'){
    if (s.f && x >= x0 && x <= x1 && y >= y0 && y <= y1) return true;
    return [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]].some(q => distSeg(x, y, q[0], q[1], q[2], q[3]) <= pad2);
  }
  if (s.t === 'ellipse'){
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = Math.max(.5, (x1 - x0) / 2), ry = Math.max(.5, (y1 - y0) / 2);
    const k = Math.hypot((x - cx) / rx, (y - cy) / ry);
    if (s.f && k <= 1) return true;
    let prev = null;
    for (let i = 0; i <= 48; i++){ const a = i / 48 * Math.PI * 2, q = [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; if (prev && distSeg(x, y, prev[0], prev[1], q[0], q[1]) <= pad2) return true; prev = q; }
    return false;
  }
  return distSeg(x, y, P[0], P[1], P[2], P[3]) <= pad2;
}
function eraseAt(pt){
  const s = edSide(), r = WIDTHS.eraser[UI.width] / 2, before = s.ink.length;
  s.ink = s.ink.filter(k => !hits(k, pt.x, pt.y, r));
  if (s.ink.length !== before){ CUR.changed = true; paintBase(); }
}
function constrain(x0, y0, pt, t, e){
  if (!e.shiftKey) return pt;
  const dx = pt.x - x0, dy = pt.y - y0;
  if (t === 'rect' || t === 'ellipse'){ const m = Math.max(Math.abs(dx), Math.abs(dy)); return { x: x0 + Math.sign(dx || 1) * m, y: y0 + Math.sign(dy || 1) * m }; }
  const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4), L = Math.hypot(dx, dy);
  return { x: x0 + Math.cos(a) * L, y: y0 + Math.sin(a) * L };
}
function initPen(){
  const face = $('#edFace');
  face.addEventListener('pointerdown', e => {
    if (UI.page !== 'edit' || !wantsDraw(e)) return;
    if (CUR){ e.preventDefault(); return; }                     // a second finger or the palm: ignored
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault(); e.stopPropagation(); closePop();
    if (UI.mode === 'draw' && document.activeElement === $('#edText')) $('#edText').blur();
    flushText();
    try { face.setPointerCapture(e.pointerId); } catch (er){}
    const pt = toUnits(e);
    let tool = UI.mode === 'draw' ? UI.tool : 'pen';
    if (e.button === 5 || (e.buttons & 32)) tool = 'eraser';     // the pen's eraser end
    pushUndo();
    if (tool === 'eraser'){ CUR = { id: e.pointerId, tool, changed: false }; eraseAt(pt); return; }
    const s = { t: tool, c: tool === 'hl' ? UI.hl : UI.color, w: WIDTHS[tool][UI.width] };
    if (FREE[tool]){ s.p = [pt.x, pt.y]; if (e.pointerType === 'pen' && tool !== 'hl'){ s.pr = 1; s.p.push(prOf(e)); } }
    else { s.p = [pt.x, pt.y, pt.x, pt.y]; if (UI.fill && (tool === 'rect' || tool === 'ellipse')) s.f = 1; }
    CUR = { id: e.pointerId, tool, s, x0: pt.x, y0: pt.y };
    drawLive();
  }, true);
  face.addEventListener('pointermove', e => {
    if (!CUR || e.pointerId !== CUR.id) return;
    e.preventDefault();
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    (evs.length ? evs : [e]).forEach(ev => {
      const pt = toUnits(ev);
      if (CUR.tool === 'eraser'){ eraseAt(pt); return; }
      const s = CUR.s, P = s.p;
      if (FREE[CUR.tool]){
        const st = s.pr ? 3 : 2, lx = P[P.length - st], ly = P[P.length - st + 1];
        if (Math.hypot(pt.x - lx, pt.y - ly) < 1.2) return;
        P.push(pt.x, pt.y); if (s.pr) P.push(prOf(ev));
      } else { const q = constrain(CUR.x0, CUR.y0, pt, CUR.tool, ev); P[2] = Math.round(q.x * 10) / 10; P[3] = Math.round(q.y * 10) / 10; }
    });
    if (CUR.tool !== 'eraser') drawLive();
  });
  const end = e => {
    if (!CUR || e.pointerId !== CUR.id) return;
    const c = CUR; CUR = null;
    try { face.releasePointerCapture(e.pointerId); } catch (er){}
    if (c.tool === 'eraser'){ if (c.changed) inkChanged(); else undoS.pop(); return; }
    const s = c.s, P = s.p;
    if (!FREE[c.tool] && Math.hypot(P[2] - P[0], P[3] - P[1]) < 4){ undoS.pop(); paint($('#edFace canvas.live'), []); return; }
    edSide().ink.push(s);
    paint($('#edFace canvas.live'), []);
    inkChanged();
  };
  face.addEventListener('pointerup', end); face.addEventListener('pointercancel', end);
  /* in Type mode a click on the empty paper puts the caret at the end of the text */
  face.addEventListener('pointerup', e => { if (UI.mode === 'type' && !wantsDraw(e) && !$('#edText').contains(e.target) && e.target !== $('#edText')) focusEnd(); });
  const t = $('#edText');
  t.addEventListener('input', onTextInput);
  t.addEventListener('focus', updateEmpty); t.addEventListener('blur', () => { flushText(); updateEmpty(); });
  /* a pasted picture goes in as a picture; pasted text keeps line breaks, not the formatting of wherever it came from */
  t.addEventListener('paste', e => {
    const imgs = imageFiles(e.clipboardData);
    if (imgs.length){ e.preventDefault(); insertImages(imgs); return; }
    const txt = e.clipboardData && e.clipboardData.getData('text/plain');
    if (txt === undefined || txt === null) return;
    e.preventDefault(); document.execCommand('insertText', false, txt);
  });
  /* Ctrl+V while the text is not focused (Draw mode, after a click on the toolbar) still adds the picture */
  document.addEventListener('paste', e => {
    if (UI.page !== 'edit' || t.contains(e.target) || (e.target.closest && e.target.closest('input, textarea, [contenteditable="true"], .modal, dialog'))) return;
    const imgs = imageFiles(e.clipboardData);
    if (imgs.length){ e.preventDefault(); insertImages(imgs); }
  });
  /* dropping picture files on the card adds them where they land; anything else dropped is ignored */
  face.addEventListener('dragover', e => { if (UI.page === 'edit') e.preventDefault(); });
  face.addEventListener('drop', e => {
    e.preventDefault();
    const imgs = imageFiles(e.dataTransfer); if (!imgs.length) return;
    if (UI.mode === 'type' && document.caretRangeFromPoint){ const r = document.caretRangeFromPoint(e.clientX, e.clientY); if (r && t.contains(r.startContainer)) SEL = r; }
    insertImages(imgs);
  });
  t.addEventListener('drop', e => e.preventDefault());
  /* a click on a picture: its size, or remove it */
  t.addEventListener('click', e => { if (UI.mode === 'type' && e.target.tagName === 'IMG') imagePop(e.target); });
}

