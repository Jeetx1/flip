/* ---------------------------------------------------------------- settings sheet (the look lives here: rule for new apps) */
function settings(){
  const pen = h('input', { type: 'checkbox', role: 'switch' }); pen.checked = !!PREF.penDraws;
  pen.onchange = () => { PREF.penDraws = pen.checked; savePref(); if (UI.page === 'edit') setMode(UI.mode, true); };
  const btn = (l, fn, cls) => h('button', { type: 'button', class: 'btn btn--sm ' + (cls || 'btn--secondary'), onclick: () => { m.close(); fn(); } }, [l]);
  const body = h('div', {}, [
    h('div', { class: 'set-grp' }, [h('span', { class: 'row-label' }, ['Appearance']), Kit.appearanceUI()]),
    h('div', { class: 'set-grp' }, [h('span', { class: 'row-label' }, ['Writing']),
      h('label', { class: 'switch' }, [h('span', {}, [h('b', {}, ['A pen always draws']), h('small', {}, ['Type with the keyboard and write with the pen, without switching to Draw.'])]), pen])]),
    h('div', { class: 'set-grp' }, [h('span', { class: 'row-label' }, ['Data file']),
      h('div', { class: 'row' }, [btn('Open a file…', () => openFile(dirty)), btn('Save', save, 'btn--primary'), Kit.folder.can ? btn('Save to folder…', folderDialog) : null, btn('Add the example deck', addExample, 'btn--ghost')]),
      h('p', { class: 'note' }, [FILE.name ? 'Working on ' + FILE.name + (FILE.basis ? ', saved ' + stampLong(FILE.basis) : '') + '.' : 'Not saved to a file yet.', ' Every change is also kept on this device, so you can continue where you left off.'])]),
    h('p', { class: 'build-line' }, [APP.name + ' · build ' + APP.build])
  ]);
  const m = modal({ title: 'Settings', danger: false, body });
}

/* ---------------------------------------------------------------- example deck (synthetic) */
function addExample(){
  const mk = (f, b, ink) => { const c = newCard(); c.front.html = f; c.back.html = b; if (ink) c.back.ink = ink; return c; };
  const circle = { t: 'ellipse', c: '#DC2626', w: 5, p: [330, 300, 670, 470] };
  const arrow = { t: 'arrow', c: '#2563EB', w: 5, p: [180, 620, 330, 500] };
  const d = { id: uid(), name: 'Example: how FLIP works', colour: 2, created: new Date().toISOString(), cards: [
    mk('<div style="text-align:center"><b>What does FLIP do?</b></div>', '<div style="text-align:center">Flash cards you <b>type</b>, <i>write</i> and <span style="background-color:#FDE047">draw</span>.</div>'),
    mk('<div style="text-align:center">Where do drawings go?</div>', '<div style="text-align:center"><font size="5">On top of the text</font></div><div style="text-align:center">circle a word, add an arrow</div>', [circle, arrow]),
    mk('<div style="text-align:center">How do I study?</div>', '<ul><li>Open a deck, press <b>Study</b></li><li>Tap the card to turn it</li><li>Rate it: <span style="color:#DC2626">Again</span>, Hard, <span style="color:#16A34A">Good</span>, Easy</li></ul>')
  ] };
  DATA.decks.push(d); touch(); UI.deck = d.id; show('deck');
}

/* ---------------------------------------------------------------- start screen */
function describeWork(w){
  const d = w.data, ui = w.ui || {}, k = (d.decks || []).find(x => x.id === ui.deck);
  const parts = [];
  if (k){
    if (ui.page === 'study' && ui.study && !ui.study.done) parts.push(k.name + ' · studying, ' + (ui.study.q.length - ui.study.i) + ' left');
    else if (ui.page === 'edit'){ const i = k.cards.findIndex(c => c.id === ui.card); parts.push(k.name + (i >= 0 ? ' · card ' + (i + 1) + ' of ' + k.cards.length + (ui.side === 'back' ? ', back' : '') : '')); }
    else parts.push(k.name);
  } else parts.push(plural((d.decks || []).length, 'deck') + ' · ' + plural((d.decks || []).reduce((s, x) => s + (x.cards || []).length, 0), 'card'));
  parts.push(w.dirty ? 'not saved to a file yet' : 'saved');
  if (w.at) parts.push(stampLong(w.at));
  return parts.join(' · ');
}
async function startScreen(){
  const w = await Work.get('work');
  const box = $('#wahl'); box.innerHTML = '';
  const has = w && w.data && Array.isArray(w.data.decks);
  const choice = (cls, title, sub, fn) => h('button', { type: 'button', class: 'btn ' + cls, onclick: fn }, [h('span', {}, [h('b', {}, [title]), sub ? h('small', {}, [sub]) : null])]);
  if (has) box.appendChild(choice('btn--primary', 'Continue where you left off', describeWork(w), async () => {
    DATA = normalize(w.data); UI = Object.assign(defaultUI(), w.ui || {});
    FILE = { name: w.fileName || null, handle: null, basis: w.basis || null };
    try { const hd = await Work.get('handle'); if (hd && w.fileName && hd.name === w.fileName) FILE.handle = hd; } catch (e){}
    enterApp(); setDirty(!!w.dirty);
  }));
  box.appendChild(choice(has ? 'btn--secondary' : 'btn--primary', 'Open a data file', 'YYYY-MM-DD_FLIP.json', () => openFile(has && w.dirty)));
  box.appendChild(choice('btn--ghost', 'Start fresh', has ? 'Empty decks; asks first if work here is not saved' : 'Empty decks, with an example to try', async () => {
    if (has && w.dirty && !(await confirmDialog({ title: 'Start fresh?', text: 'The work on this device that is not in a saved file will be gone. Open or save it first if you need it.', confirm: 'Start fresh' }))) return;
    DATA = blank(); UI = defaultUI(); FILE = { name: null, handle: null, basis: null };
    Work.put('handle', null);
    enterApp(); setDirty(false);
    if (!has) addExample(); else writeWork();
  }));
}

/* ---------------------------------------------------------------- keys */
document.addEventListener('keydown', e => {
  const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
  if (mod && k === 's'){ e.preventDefault(); if (STARTED) save(); return; }
  if (!STARTED || MODALS) return;
  const typing = e.target.closest && e.target.closest('input, textarea, [contenteditable="true"]');
  if (UI.page === 'study' && !typing && !mod){
    if ((k === ' ' || k === 'enter') && UI.study && !UI.study.flipped){ e.preventDefault(); flip(); return; }
    const g = { '1': 'again', '2': 'hard', '3': 'good', '4': 'easy' }[k];
    if (g && UI.study && UI.study.flipped){ e.preventDefault(); answer(g); return; }
    if (k === 'escape'){ show('deck'); return; }
  }
  if (UI.page === 'edit'){
    if (mod && !e.shiftKey && k === 'z' && (UI.mode === 'draw' || !typing)){ e.preventDefault(); undo(); return; }
    if (mod && (k === 'y' || (e.shiftKey && k === 'z')) && (UI.mode === 'draw' || !typing)){ e.preventDefault(); redo(); return; }
    if (!typing && !mod && UI.mode === 'draw'){
      const t = { p: 'pen', m: 'marker', h: 'hl', e: 'eraser', l: 'line', a: 'arrow', r: 'rect', o: 'ellipse' }[k];
      if (t){ e.preventDefault(); setTool(t); return; }
      if (k === 't'){ e.preventDefault(); setMode('type'); return; }
    }
    if (!typing && !mod && UI.mode === 'type' && k === 'd'){ e.preventDefault(); setMode('draw'); return; }
    if (!typing && !mod && (k === 'arrowleft' || k === 'arrowright')){ e.preventDefault(); gotoCard(k === 'arrowleft' ? -1 : 1); return; }
    if (k === 'escape' && !POP){ show('deck'); return; }
    if (k === 'escape') closePop();
  }
});

/* ---------------------------------------------------------------- boot */
Kit.init({
  app: APP.id, defaultTheme: APP.defaultTheme,
  icon: (theme, u) => FLIP_ICON(u),
  toolEffects: [{ id: 'flip', kind: 'signature', tool: 'FLIP', name: 'The flip', desc: 'Cards turn over in 3D when you show the answer. Off: the answer fades in.' }],
  onTheme: (id, first) => { if (!first) $$('#kpiGrid .spark').forEach(s => { if (s._data) sparkDraw(s, s._data, false); }); },
  toast: (m, o) => toast(m, o)
});
(function wire(){
  const steps = [
    () => { $('#saveBtn').onclick = save; $('#openBtn').onclick = () => openFile(dirty); const fb = $('#folderBtn'); fb.hidden = !Kit.folder.can; fb.onclick = folderDialog; $('#setBtn').onclick = settings; },
    () => { $('#newDeckBtn').onclick = () => deckDialog(); $$('[data-go]').forEach(b => b.onclick = () => show(b.dataset.go)); },
    () => { $('#studyBtn').onclick = () => { const d = deckById(UI.deck); startStudy(UI.deck, !d.cards.some(c => isDue(c))); }; $('#resumeBtn').onclick = () => show('study');
            $('#deckEditBtn').onclick = () => deckDialog(deckById(UI.deck));
            $('#deckDelBtn').onclick = async () => { const d = deckById(UI.deck); if (!d) return; if (!(await confirmDialog({ title: 'Delete “' + d.name + '”?', text: 'The deck and its ' + plural(d.cards.length, 'card') + ' go. Your last saved file still has them until you save again.', confirm: 'Delete deck' }))) return; DATA.decks = DATA.decks.filter(x => x !== d); if (UI.study && UI.study.deck === d.id) UI.study = null; UI.deck = null; touch(); show('home'); toast('Deck deleted', { type: 'info' }); };
            let st = null; $('#cardSearch').addEventListener('input', () => { clearTimeout(st); st = setTimeout(renderCardGrid, 150); }); },
    () => { $('#edBack').onclick = () => show('deck'); $('#stBack').onclick = () => show('deck'); $('#edPrev').onclick = () => gotoCard(-1); $('#edNext').onclick = () => gotoCard(1);
            $('#edNew').onclick = () => { leaveEditor(); addCard(); }; $('#edDel').onclick = deleteCard; $('#edFlip').onclick = () => setSide(UI.side === 'front' ? 'back' : 'front');
            $$('#sideSeg button').forEach(b => b.onclick = () => setSide(b.dataset.side)); },
    initPen,
    () => window.addEventListener('beforeunload', e => { if (STARTED) writeWork(); if (dirty){ e.preventDefault(); e.returnValue = ''; } }),
    /* iOS may close a home-screen app in the background without warning: keep the working copy at once */
    () => { document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') writeWork(); else if (STARTED && UI.page === 'home') renderHome(false); }); window.addEventListener('pagehide', () => writeWork()); },
    () => { document.title = APP.name; },
    /* hosted (GitHub Pages): manifest and the offline cache. Opened as a local file, none of this is loaded,
       and the app works exactly the same. */
    () => {
      if (!(location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) return;
      document.head.appendChild(h('link', { rel: 'manifest', href: 'manifest.webmanifest' }));
      if ('serviceWorker' in navigator){
        const before = !!navigator.serviceWorker.controller;
        navigator.serviceWorker.register('sw.js').catch(() => {});
        navigator.serviceWorker.addEventListener('controllerchange', () => { if (before) toast('A new version is ready.', { type: 'info', sub: 'Close and reopen the app to use it.', ms: 6000 }); });
      }
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    },
    startScreen
  ];
  steps.forEach(fn => { try { const r = fn(); if (r && r.catch) r.catch(e => console.error(e)); } catch (e){ console.error(e); } });
})();
</script>
</body>
</html>
