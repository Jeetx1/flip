/* ---------------------------------------------------------------- UI state + navigation */
const defaultUI = () => ({ page: 'home', deck: null, card: null, side: 'front', mode: 'type', tool: 'pen', color: '#1B1B1F', hl: '#FDE047', width: 1, fill: false, study: null });
let UI = defaultUI();
const uiState = () => JSON.parse(JSON.stringify(UI));
function show(page){
  if (UI.page === 'edit' && page !== 'edit') leaveEditor();
  closePop();
  UI.page = page;
  $$('#main > [data-page]').forEach(s => { s.hidden = s.dataset.page !== page; });
  if (page === 'home') renderHome(true);
  if (page === 'deck') renderDeck();
  if (page === 'edit') renderEditor();
  if (page === 'study') renderStudy();
  window.scrollTo({ top: 0, behavior: 'auto' });
  Kit.rest && Kit.rest();
  scheduleWork();
}
function enterApp(){
  STARTED = true;
  $('#start').classList.remove('on'); $('#app').hidden = false;
  if (UI.deck && !deckById(UI.deck)) UI = defaultUI();
  if (UI.page === 'edit' && !cardById(deckById(UI.deck), UI.card)) UI.page = 'deck';
  if (UI.page === 'study' && !(UI.study && deckById(UI.study.deck))){ UI.study = null; UI.page = UI.deck ? 'deck' : 'home'; }
  if (UI.page !== 'home' && !UI.deck) UI.page = 'home';
  fileLine();
  show(UI.page);
}

/* ---------------------------------------------------------------- ink: drawing strokes on canvases */
const FREE = { pen: 1, marker: 1, hl: 1 };
const WIDTHS = { pen: [2.6, 5, 9], marker: [8, 13, 20], hl: [20, 30, 44], line: [2.6, 5, 9], arrow: [2.6, 5, 9], rect: [2.6, 5, 9], ellipse: [2.6, 5, 9], eraser: [10, 20, 34] };
const pw = p => .35 + (p / 100) * 1.3;
function drawStroke(ctx, s){
  const P = s.p, st = s.pr ? 3 : 2, n = Math.floor(P.length / st);
  if (!n) return;
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = s.c; ctx.fillStyle = s.c;
  if (s.t === 'hl') ctx.globalAlpha = .36;
  if (FREE[s.t]){
    if (n === 1){ ctx.beginPath(); ctx.arc(P[0], P[1], s.w * (s.pr ? pw(P[2]) : 1) / 2, 0, Math.PI * 2); ctx.fill(); }
    else if (!s.pr){
      ctx.lineWidth = s.w; ctx.beginPath(); ctx.moveTo(P[0], P[1]);
      for (let i = 1; i < n - 1; i++){ const x = P[i * st], y = P[i * st + 1], x2 = P[(i + 1) * st], y2 = P[(i + 1) * st + 1]; ctx.quadraticCurveTo(x, y, (x + x2) / 2, (y + y2) / 2); }
      ctx.lineTo(P[(n - 1) * st], P[(n - 1) * st + 1]); ctx.stroke();
    } else {
      for (let i = 1; i < n; i++){
        ctx.lineWidth = s.w * pw((P[(i - 1) * 3 + 2] + P[i * 3 + 2]) / 2);
        ctx.beginPath(); ctx.moveTo(P[(i - 1) * 3], P[(i - 1) * 3 + 1]); ctx.lineTo(P[i * 3], P[i * 3 + 1]); ctx.stroke();
      }
    }
  } else {
    const x0 = P[0], y0 = P[1], x1 = P[2], y1 = P[3];
    ctx.lineWidth = s.w; ctx.beginPath();
    if (s.t === 'rect') ctx.rect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
    else if (s.t === 'ellipse') ctx.ellipse((x0 + x1) / 2, (y0 + y1) / 2, Math.max(.5, Math.abs(x1 - x0) / 2), Math.max(.5, Math.abs(y1 - y0) / 2), 0, 0, Math.PI * 2);
    else { ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); }
    if (s.f && (s.t === 'rect' || s.t === 'ellipse')){ ctx.globalAlpha = .2; ctx.fill(); ctx.globalAlpha = 1; }
    ctx.stroke();
    if (s.t === 'arrow'){
      const a = Math.atan2(y1 - y0, x1 - x0), L = Math.max(16, s.w * 4.2);
      ctx.beginPath(); ctx.moveTo(x1 - L * Math.cos(a - .45), y1 - L * Math.sin(a - .45)); ctx.lineTo(x1, y1); ctx.lineTo(x1 - L * Math.cos(a + .45), y1 - L * Math.sin(a + .45)); ctx.stroke();
    }
  }
  ctx.restore();
}
function paint(cv, strokes){
  const r = cv.getBoundingClientRect(); if (!r.width) return;
  const dpr = Math.min(3, window.devicePixelRatio || 1), w = Math.round(r.width * dpr), hh = Math.round(r.height * dpr);
  if (cv.width !== w || cv.height !== hh){ cv.width = w; cv.height = hh; }
  const ctx = cv.getContext('2d'); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, w, hh);
  ctx.setTransform(w / W, 0, 0, hh / H, 0, 0);
  (strokes || []).forEach(s => drawStroke(ctx, s));
}
/* a read-only face for thumbnails and study */
let IO = null;
function faceView(side, cls, label){
  const f = h('div', { class: 'face' + (cls ? ' ' + cls : '') }, [label ? h('span', { class: 'face__side' }, [label]) : null, h('div', { class: 'face__in' }, [h('div', { class: 'face__text', html: side.html })])]);
  const cv = h('canvas'); cv._ink = side.ink; f.appendChild(cv);
  if (!IO && 'IntersectionObserver' in window) IO = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting){ paint(e.target, e.target._ink); IO.unobserve(e.target); } }), { rootMargin: '200px' });
  requestAnimationFrame(() => { if (IO) IO.observe(cv); else paint(cv, cv._ink); });
  return f;
}
let resizeT = null;
window.addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(() => { $$('canvas').forEach(c => { if (c._ink && c.isConnected) paint(c, c._ink); }); if (UI.page === 'edit') paintBase(); }, 120); });

/* ---------------------------------------------------------------- decks page */
function figures(){
  const t = today(); let due = 0, cards = 0; const dueDecks = new Set();
  const ahead = new Array(14).fill(0), created = {};
  DATA.decks.forEach(d => d.cards.forEach(c => {
    cards++; const day = (c.created || '').slice(0, 10); created[day] = (created[day] || 0) + 1;
    if (isDue(c, t)){ due++; dueDecks.add(d.id); }
    else if (c.srs.due && !cardBlank(c)){ const k = dayDiff(t, c.srs.due); if (k >= 0 && k < 14) ahead[k]++; }
  }));
  ahead[0] += due;
  const last14 = []; for (let i = 13; i >= 0; i--) last14.push(DATA.log[addDays(t, -i)] || 0);
  const week = last14.slice(-7).reduce((a, b) => a + b, 0);
  const run = []; let acc = 0; Object.keys(created).sort().forEach(d => { acc += created[d]; run.push(acc); });
  return [
    { label: 'Due today', value: due, foot: due ? 'in ' + plural(dueDecks.size, 'deck') : 'all caught up', spark: ahead },
    { label: 'Reviewed this week', value: week, foot: (DATA.log[t] || 0) + ' today', spark: last14 },
    { label: 'Cards', value: cards, foot: 'in ' + plural(DATA.decks.length, 'deck'), spark: run.length > 1 ? run : [0, cards] }
  ];
}
function smooth(pts){
  let d = 'M' + pts[0][0].toFixed(1) + ',' + pts[0][1].toFixed(1);
  for (let i = 1; i < pts.length; i++){ const a = pts[i - 1], b = pts[i], mx = (a[0] + b[0]) / 2; d += 'C' + mx.toFixed(1) + ',' + a[1].toFixed(1) + ' ' + mx.toFixed(1) + ',' + b[1].toFixed(1) + ' ' + b[0].toFixed(1) + ',' + b[1].toFixed(1); }
  return d;
}
const sparkSignal = (svg, phase) => { try { svg.dispatchEvent(new CustomEvent('dl:spark', { bubbles: true, detail: { phase } })); } catch (e){} };
function sparkDraw(svg, data, run, delay){
  const Wd = Math.max(40, Math.round(svg.getBoundingClientRect().width || 200)), Hd = 34, px = 4, py = 5;
  svg.setAttribute('viewBox', '0 0 ' + Wd + ' ' + Hd);
  if (!svg._built){ svg.innerHTML = '<path class="spark__glow"/><path class="spark__line"/><path class="spark__trail t1"/><path class="spark__trail t2"/><path class="spark__trail t3"/><circle class="spark__head" r="2.6"/>'; svg._built = true; }
  svg._data = data;
  let d = '';
  if (data.length > 1){ const lo = Math.min.apply(null, data), hi = Math.max.apply(null, data), r = hi - lo || 1; d = smooth(data.map((v, i) => [px + i / (data.length - 1) * (Wd - 2 * px), Hd - py - (v - lo) / r * (Hd - 2 * py)])); }
  $$('.spark__glow, .spark__line, .spark__trail', svg).forEach(p => p.setAttribute('d', d));
  if (run) sparkRun(svg, delay || 0); else { svg.classList.add('is-done'); sparkSignal(svg, 'rest'); }
}
function sparkRun(svg, delay){
  const line = $('.spark__line', svg), total = line.getTotalLength ? line.getTotalLength() : 0;
  if (REDUCED || !total){ svg.classList.add('is-done'); sparkSignal(svg, 'rest'); return; }
  const dur = Number(Kit.tok('--spark-dur')) || 1100, tl = Number(Kit.tok('--spark-trail-len')) || .25, glow = $('.spark__glow', svg), head = $('.spark__head', svg);
  const trails = [['.t1', 1], ['.t2', .5], ['.t3', .2]].map(([c, f]) => [$(c, svg), Math.max(4, tl * f * total)]);
  const run = svg._run = {};
  [line, glow].forEach(p => { p.style.strokeDasharray = total + ' ' + total; p.style.strokeDashoffset = total; });
  trails.forEach(([p]) => { p.style.strokeDasharray = '0 ' + total * 2; });
  head.setAttribute('transform', 'translate(-20 -20)');
  svg.classList.remove('is-done', 'is-pending'); svg.classList.add('is-running'); sparkSignal(svg, 'start');
  const t0 = performance.now() + delay, ease = x => x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
  (function step(now){
    if (svg._run !== run) return;
    const x = Math.max(0, Math.min(1, (now - t0) / dur)), dd = ease(x) * total;
    line.style.strokeDashoffset = total - dd; glow.style.strokeDashoffset = total - dd;
    trails.forEach(([p, L]) => { const l = Math.min(L, dd); p.style.strokeDasharray = l + ' ' + total * 2; p.style.strokeDashoffset = -(dd - l); });
    if (x > 0){ const pt = line.getPointAtLength(dd); head.setAttribute('transform', 'translate(' + pt.x.toFixed(2) + ' ' + pt.y.toFixed(2) + ')'); }
    if (x < 1) requestAnimationFrame(step);
    else { line.style.strokeDasharray = ''; line.style.strokeDashoffset = ''; svg.classList.remove('is-running'); svg.classList.add('is-done'); sparkSignal(svg, 'end'); }
  })(performance.now());
}
function revealNumber(el, to){
  const from = Number(el.dataset.v || 0), done = () => el.dispatchEvent(new CustomEvent('dl:number', { bubbles: true }));
  el.dataset.v = to;
  if (Kit.numberReveal(el, from, to, v => tsd(v), done)) return;
  if (REDUCED || from === to){ el.textContent = tsd(to); done(); return; }
  const t0 = performance.now(), dur = 800;
  (function step(t){ const x = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - x, 3); el.textContent = tsd(from + (to - from) * e); if (x < 1) requestAnimationFrame(step); else done(); })(t0);
}
let kpiSig = '';
function renderKPIs(animate){
  const g = $('#kpiGrid'), F = figures(), sig = JSON.stringify(F.map(k => [k.value, k.spark]));
  const replay = animate && sig !== kpiSig; kpiSig = sig;
  if (!g.children.length) F.forEach(() => g.appendChild(h('div', { class: 'card kpi' })));
  F.forEach((k, i) => {
    const c = g.children[i];
    let val = $('.kpi__value b', c);
    if (!val){
      val = h('b', {}, ['0']);
      c.appendChild(h('div', {}, [h('div', { class: 'kpi__label' }, [h('span', {}, [k.label])]), h('div', { class: 'kpi__value' }, [val])]));
      const foot = h('div', {}, [h('div', { class: 'kpi__foot' })]);
      const s = document.createElementNS(NS, 'svg'); s.setAttribute('class', 'spark'); s.setAttribute('aria-hidden', 'true');
      foot.insertBefore(s, foot.firstChild); c.appendChild(foot);
    }
    sparkDraw($('.spark', c), k.spark, replay, i * 120);
    $('.kpi__foot', c).textContent = k.foot;
    if (replay || val.dataset.v === undefined) revealNumber(val, k.value); else { val.textContent = tsd(k.value); val.dataset.v = k.value; }
  });
}
function renderHome(animate){
  renderKPIs(animate);
  const g = $('#deckGrid'); g.innerHTML = '';
  if (!DATA.decks.length){
    g.appendChild(h('div', { class: 'card empty', style: { gridColumn: '1 / -1' } }, [
      h('div', { class: 'empty__art', html: icon('cards', 30) }), h('h3', { class: 'empty__title' }, ['No decks yet']),
      h('p', { class: 'empty__text' }, ['Make a deck for each subject, then fill it with cards: type, write with the pen, draw shapes.']),
      h('div', { class: 'page-actions', style: { justifyContent: 'center', marginTop: '14px' } }, [
        h('button', { type: 'button', class: 'btn btn--primary', onclick: () => deckDialog() }, [h('span', { class: 'btn__label' }, ['New deck'])]),
        h('button', { type: 'button', class: 'btn btn--secondary', onclick: addExample }, [h('span', { class: 'btn__label' }, ['Add an example deck'])])
      ])
    ]));
    return;
  }
  const t = today();
  DATA.decks.forEach(d => {
    const due = d.cards.filter(c => isDue(c, t)).length, nw = d.cards.filter(c => isNew(c) && !cardBlank(c)).length;
    const studyBtn = h('button', { type: 'button', class: 'btn btn--sm ' + (due ? 'btn--primary' : 'btn--secondary'), onclick: e => { e.stopPropagation(); startStudy(d.id, !due); } }, [h('span', { class: 'btn__label' }, [due ? 'Study ' + due : 'Review all'])]);
    if (!d.cards.some(c => !cardBlank(c))) studyBtn.disabled = true;
    g.appendChild(h('div', { class: 'card deck c' + d.colour, role: 'button', tabindex: '0', onclick: () => { UI.deck = d.id; show('deck'); }, onkeydown: e => { if (e.key === 'Enter'){ UI.deck = d.id; show('deck'); } } }, [
      h('h3', {}, [d.name]),
      h('div', { class: 'deck__meta' }, [h('span', { class: 'chip' }, [plural(d.cards.length, 'card')]), due ? h('span', { class: 'chip is-due' }, [due + ' due']) : null, nw ? h('span', { class: 'chip' }, [nw + ' new']) : null]),
      h('div', { class: 'deck__foot' }, [h('span', { class: 'dot-c' }), studyBtn])
    ]));
  });
}
function deckDialog(d){
  const inp = h('input', { class: 'input', value: d ? d.name : '', placeholder: 'e.g. KORE · Kostenrechnung', autocomplete: 'off', maxlength: '80' });
  let col = d ? d.colour : (DATA.decks.length % 5) + 1;
  const cols = h('div', { class: 'colours' }, [1, 2, 3, 4, 5].map(i => h('button', { type: 'button', class: 'c' + i + (i === col ? ' is-on' : ''), 'aria-label': 'Colour ' + i, onclick: e => { col = i; $$('button', cols).forEach(b => b.classList.toggle('is-on', b === e.currentTarget)); } })));
  const body = h('div', { style: { display: 'grid', gap: '16px' } }, [h('label', { class: 'field' }, [h('span', { class: 'field__label' }, ['Name']), inp]), h('div', { class: 'field' }, [h('span', { class: 'field__label' }, ['Colour']), cols])]);
  const no = h('button', { type: 'button', class: 'btn btn--ghost' }, ['Cancel']);
  const yes = h('button', { type: 'button', class: 'btn btn--primary' }, [d ? 'Save' : 'Create deck']);
  const m = modal({ title: d ? 'Rename deck' : 'New deck', danger: false, body, actions: [no, yes], focus: inp });
  const go = () => {
    const name = inp.value.trim(); if (!name){ inp.focus(); return; }
    if (d){ d.name = name; d.colour = col; touch(); m.close(); show(UI.page); return; }
    const nd = { id: uid(), name, colour: col, created: new Date().toISOString(), cards: [] };
    DATA.decks.push(nd); touch(); m.close(); UI.deck = nd.id; show('deck');
  };
  no.onclick = () => m.close(); yes.onclick = go;
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
}

/* ---------------------------------------------------------------- one deck */
function dueLabel(c){
  if (cardBlank(c)) return 'Empty';
  if (isNew(c)) return 'New';
  const k = dayDiff(today(), c.srs.due || today());
  return k <= 0 ? 'Due' : 'in ' + fmtDays(k);
}
function renderDeck(){
  const d = deckById(UI.deck); if (!d){ show('home'); return; }
  const t = today(), due = d.cards.filter(c => isDue(c, t)).length;
  $('#deckTitle').textContent = d.name;
  $('#deckEyebrow').textContent = 'Deck';
  $('#deckLead').textContent = plural(d.cards.length, 'card') + (due ? ' · ' + due + ' due today' : ' · nothing due today');
  const sb = $('#studyBtn'); $('.btn__label', sb).textContent = due ? 'Study ' + due : 'Review all';
  sb.disabled = !d.cards.some(c => !cardBlank(c));
  const s = UI.study, can = s && s.deck === d.id && !s.done && s.i < s.q.length;
  $('#resumeBtn').hidden = !can;
  if (can) $('.btn__label', $('#resumeBtn')).textContent = 'Resume (' + (s.q.length - s.i) + ' left)';
  /* study options as chips (per device) */
  let tb = $('#deckOpts');
  if (!tb){
    tb = h('div', { class: 'page-actions', id: 'deckOpts' });
    $('#cardSearch').closest('.toolbar').appendChild(tb);
  }
  tb.innerHTML = '';
  [['shuffle', 'Shuffle'], ['reverse', 'Back first']].forEach(([k, l]) => tb.appendChild(h('button', { type: 'button', class: 'chip chip--filter' + (PREF[k] ? ' is-on' : ''), 'aria-pressed': PREF[k] ? 'true' : 'false', onclick: e => { PREF[k] = !PREF[k]; savePref(); e.currentTarget.classList.toggle('is-on', PREF[k]); e.currentTarget.setAttribute('aria-pressed', PREF[k]); } }, [l])));
  renderCardGrid();
}
function renderCardGrid(){
  const d = deckById(UI.deck); if (!d) return;
  const q = $('#cardSearch').value.trim().toLowerCase().normalize('NFC');
  const g = $('#cardGrid'); g.innerHTML = '';
  g.appendChild(h('button', { type: 'button', class: 'thumb add', onclick: () => addCard() }, [h('div', { class: 'face' }, [h('span', { html: icon('plus', 26) + 'New card' })]), h('div', { class: 'thumb__meta' }, [' '])]));
  let shown = 0;
  d.cards.forEach((c, i) => {
    if (q && !(textOf(c.front.html) + ' ' + textOf(c.back.html)).toLowerCase().normalize('NFC').includes(q)) return;
    shown++;
    g.appendChild(h('button', { type: 'button', class: 'thumb', 'aria-label': 'Card ' + (i + 1), onclick: () => { UI.card = c.id; UI.side = 'front'; show('edit'); } }, [
      faceView(c.front), h('div', { class: 'thumb__meta' }, [h('span', {}, ['#' + (i + 1)]), h('span', {}, [dueLabel(c)])])
    ]));
  });
  if (q && !shown) g.appendChild(h('p', { class: 'note', style: { gridColumn: '1 / -1' } }, ['No typed text matches “' + q + '”. Handwriting is not searchable.']));
}
function addCard(){
  const d = deckById(UI.deck); if (!d) return;
  const c = newCard(); c._fresh = true; d.cards.push(c);
  UI.card = c.id; UI.side = 'front'; UI.mode = UI.mode || 'type';
  touch(); show('edit');
  if (UI.mode === 'type') setTimeout(() => { try { $('#edText').focus(); } catch (e){} }, 50);
}

