/* ---------------------------------------------------------------- files: open, save (the one door in and out) */
const isDataName = n => /^\d{4}-\d{2}-\d{2}_FLIP( \d+| \(\d+\))?\.json$/i.test(n);
const stampOf = t => { try { return JSON.parse(t).saved || null; } catch (e){ return null; } };
function checkText(t, out){
  try { const d = JSON.parse(t); return d.saved === out.saved && d.decks.length === out.decks.length && d.decks.reduce((s, k) => s + k.cards.length, 0) === out.decks.reduce((s, k) => s + k.cards.length, 0); }
  catch (e){ return false; }
}
function askConflict(o){
  return new Promise(res => {
    let answered = false;
    const f = o.files && o.files[0];
    const text = o.kind === 'today'
      ? '“' + f.name + '” is already in “' + o.folder + '” and is not the version this window started from.'
      : '“' + (f ? f.name : 'The file') + '” was saved ' + (f && f.stamp ? 'on ' + stampLong(f.stamp) + ' ' : '') + 'after this window opened its version, maybe on the iPhone.';
    const neu = h('button', { type: 'button', class: 'btn btn--primary' }, ['Save as a new file']);
    const ers = h('button', { type: 'button', class: 'btn btn--secondary' }, ['Replace it']);
    const no = h('button', { type: 'button', class: 'btn btn--ghost' }, ['Cancel']);
    const m = modal({ title: o.kind === 'today' ? 'Today’s file is already there' : 'Saved elsewhere', text: text + ' A new file keeps both.', danger: false, actions: [neu, ers, no], three: true, onClose: () => { if (!answered) res(null); } });
    neu.onclick = () => { answered = true; res('neu'); m.close(); };
    ers.onclick = () => { answered = true; res('ersetzen'); m.close(); };
    no.onclick = () => m.close();
  });
}
async function pickerSave(name, text){
  const blob = new Blob([text], { type: 'application/json' });
  if (typeof window.showSaveFilePicker === 'function' && !TOUCH){
    try {
      const fh = await window.showSaveFilePicker({ suggestedName: name, id: 'dl-' + APP.id, types: [{ description: 'FLIP data', accept: { 'application/json': ['.json'] } }] });
      const w = await fh.createWritable(); await w.write(blob); await w.close();
      return { ok: true, name: fh.name, handle: fh, how: 'picker' };
    } catch (e){ if (e && e.name === 'AbortError') return { abort: true }; }
  }
  if (navigator.canShare){
    try {
      const file = new File([blob], name, { type: 'application/json' });
      if (navigator.canShare({ files: [file] })){ await navigator.share({ files: [file] }); return { ok: true, name, how: 'share' }; }
    } catch (e){ if (e && e.name === 'AbortError') return { abort: true }; }
  }
  const u = URL.createObjectURL(blob), a = h('a', { href: u, download: name });
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(u); a.remove(); }, 800);
  return { ok: true, name, how: 'download' };
}
let saving = false;
async function save(){
  if (saving) return; saving = true;
  try { await saveInner(); } finally { saving = false; }
}
async function saveInner(){
  flushText();
  const out = Object.assign({}, DATA, { saved: new Date().toISOString(), settings: Object.assign({}, DATA.settings, { theme: Kit.theme() }) });
  const text = JSON.stringify(out);
  let r = null;
  try {
    /* 1 · Save to folder: today's file into the app folder, the files it replaces into the backup folder */
    if (Kit.folder.can && await Kit.folder.get()){
      const f = await Kit.folder.save({ name: fileName(), text, copyName: copyName(), basis: FILE.basis, isData: isDataName, stamp: stampOf, check: t => checkText(t, out), ask: askConflict });
      if (f && f.cancel) return;
      if (f && (f.missing || f.denied)){
        toast(f.missing ? '“' + f.folder + '” cannot be found any more' : 'No access to “' + f.folder + '”', { type: 'error', sub: 'Choose the folder again.' });
        folderDialog(); return;
      }
      if (f && f.name) r = { ok: true, name: f.name, handle: f.handle, how: 'folder', folder: f.folder, moved: f.moved || [], noBackup: f.noBackup };
    }
    /* 2 · back into the file this window opened (computer) — but not over a version saved elsewhere */
    if (!r && FILE.handle && !TOUCH){
      let ok = true;
      try { if (FILE.handle.queryPermission && await FILE.handle.queryPermission({ mode: 'readwrite' }) !== 'granted') ok = (await FILE.handle.requestPermission({ mode: 'readwrite' })) === 'granted'; } catch (e){ ok = false; }
      if (ok){
        let there = null; try { there = stampOf(await (await FILE.handle.getFile()).text()); } catch (e){}
        let wahl = 'ersetzen';
        if (there && there !== FILE.basis) wahl = await askConflict({ kind: 'newer', files: [{ name: FILE.handle.name, stamp: there }] });
        if (!wahl) return;
        if (wahl === 'ersetzen'){
          const w = await FILE.handle.createWritable(); await w.write(text); await w.close();
          if (!checkText(await (await FILE.handle.getFile()).text(), out)) throw new Error(FILE.handle.name + ' did not read back the same.');
          r = { ok: true, name: FILE.handle.name, handle: FILE.handle, how: 'file' };
        } else {
          const p = await pickerSave(copyName(), text); if (p.abort) return; r = p;
        }
      }
    }
    /* 3 · picker → share sheet → download */
    if (!r){ const p = await pickerSave(fileName(), text); if (p.abort) return; r = p; }
  } catch (e){ toast('Not saved', { type: 'error', sub: String(e && e.message || e), ms: 7000 }); return; }
  if (!r || !r.ok){ toast('Not saved', { type: 'error' }); return; }
  DATA.saved = out.saved; DATA.settings = out.settings;
  FILE = { name: r.name, handle: r.handle || (r.how === 'share' || r.how === 'download' ? null : FILE.handle), basis: out.saved };
  if (r.handle) Work.put('handle', r.handle);
  setDirty(false); fileLine(); writeWork();
  document.dispatchEvent(new CustomEvent('dl:saved', { detail: r }));
  const msg = {
    folder: ['Saved to “' + r.folder + '”', r.name + (r.moved && r.moved.length ? ' · ' + plural(r.moved.length, 'older file') + ' moved to the backup folder' : '') + (r.noBackup ? ' · no backup folder chosen' : '')],
    file: ['Saved', r.name], picker: ['Saved', r.name], share: ['Handed to the share sheet', 'Pick Save to Files'], download: ['Downloaded', r.name]
  }[r.how];
  toast(msg[0], { type: 'success', sub: msg[1] });
}
function readJsonFile(f){ return f.text().then(t => { try { return { name: f.name, data: JSON.parse(t) }; } catch (e){ return { name: f.name, error: 'This file is not valid JSON.' }; } }); }
function pickByInput(){
  return new Promise(ok => {
    const inp = h('input', { type: 'file', accept: '.json,application/json', hidden: true });
    inp.onchange = () => { const f = inp.files && inp.files[0]; inp.remove(); if (!f) return ok(null); readJsonFile(f).then(ok); };
    document.body.appendChild(inp); inp.click();
  });
}
/* replacing unsaved work always asks first */
async function openFile(unsaved){
  if (unsaved && !(await confirmDialog({ title: 'Open another file?', text: 'This device has changes that are not in a saved file. Opening a file replaces them.', confirm: 'Open anyway' }))) return false;
  let r = null, handle = null;
  if (typeof window.showOpenFilePicker === 'function' && !TOUCH){
    try { const hs = await window.showOpenFilePicker({ id: 'dl-' + APP.id, types: [{ description: 'FLIP data', accept: { 'application/json': ['.json'] } }] }); handle = hs[0]; r = await readJsonFile(await handle.getFile()); }
    catch (e){ if (e && e.name === 'AbortError') return false; r = await pickByInput(); }
  } else r = await pickByInput();
  if (!r) return false;
  if (r.error || !r.data || !(r.data.app === APP.id || Array.isArray(r.data.decks))){ toast('Could not open ' + r.name, { type: 'error', sub: r.error || 'Not a FLIP data file.' }); return false; }
  DATA = normalize(r.data);
  FILE = { name: r.name, handle, basis: DATA.saved || null };
  Work.put('handle', handle);
  if (DATA.settings.theme) Kit.set(DATA.settings.theme, 'file');            // opening a file applies its look
  UI = defaultUI();
  enterApp(); setDirty(false); writeWork();
  toast('Opened', { type: 'success', sub: r.name + ' · ' + plural(counts().cards, 'card') });
  return true;
}
/* Save to folder: the app folder (APPS/FLIP) and its backup folder, each chosen once per site */
async function folderDialog(){
  const app = await Kit.folder.get(), bk = await Kit.folder.backup();
  const row = (label, name, btn) => h('div', { class: 'frow' }, [h('div', {}, [h('b', {}, [label]), h('small', {}, [name || 'not chosen yet'])]), btn]);
  const pick = h('button', { type: 'button', class: 'btn btn--secondary btn--sm' }, [app ? 'Change…' : 'Choose…']);
  const pickB = h('button', { type: 'button', class: 'btn btn--ghost btn--sm' }, [bk ? 'Change…' : 'Choose…']);
  const body = h('div', { class: 'folders' }, [
    row('App folder', app && app.name, pick), row('Backup folder', bk && bk.name, pickB),
    h('p', { class: 'note' }, ['Choose OneDrive › APPS › FLIP: its 02 BACKUP becomes the backup folder by itself. Every Save then writes today’s YYYY-MM-DD_FLIP.json there and moves the older ones into the backup folder. Nothing is ever deleted.'])
  ]);
  const stop = h('button', { type: 'button', class: 'btn btn--ghost' }, ['Stop using folders']);
  const go = h('button', { type: 'button', class: 'btn btn--primary' }, ['Save now']);
  const m = modal({ title: 'Save to folder', danger: false, body, actions: app ? [stop, h('span', { class: 'spacer' }), go] : [go] });
  pick.onclick = async () => {
    const before = app && app.name;
    try { const f = await Kit.folder.choose(); m.close(); toast('App folder: “' + f.name + '”', { type: 'success', sub: before && before !== f.name ? 'Was “' + before + '”' : ((await Kit.folder.backup()) ? 'Backup folder: “' + (await Kit.folder.backup()).name + '”' : 'Choose a backup folder too') }); folderDialog(); }
    catch (e){ if (!(e && e.name === 'AbortError')) toast('No folder chosen', { type: 'error', sub: String(e && e.message || e) }); }
  };
  pickB.onclick = async () => {
    try { const f = await Kit.folder.chooseBackup(); m.close(); toast('Backup folder: “' + f.name + '”', { type: 'success' }); folderDialog(); }
    catch (e){ if (!(e && e.name === 'AbortError')) toast('No backup folder chosen', { type: 'error', sub: String(e && e.message || e) }); }
  };
  stop.onclick = async () => { await Kit.folder.forget(); m.close(); toast('Folders forgotten', { type: 'info', sub: 'Save writes into the opened file again' }); };
  go.onclick = async () => { if (!(await Kit.folder.get())){ pick.click(); return; } m.close(); save(); };
}

/* ---------------------------------------------------------------- toasts, dialogs */
function toast(msg, o){
  o = o || {};
  const box = $('#toasts'), type = o.type || 'info', ic = { success: 'check', info: 'info', error: 'alert' }[type];
  const t = h('div', { class: 'toast toast--' + type }, [h('span', { class: 'toast__icon', html: icon(ic, 14) }), h('div', { class: 'toast__body' }, [msg, o.sub ? h('small', {}, [o.sub]) : null])]);
  box.appendChild(t);
  while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => { t.classList.add('is-leaving'); setTimeout(() => t.remove(), 260); }, o.ms || (type === 'error' ? 5200 : 3000));
}
let MODALS = 0;
function modal(o){
  const prev = document.activeElement;
  const closeBtn = h('button', { type: 'button', class: 'modal__close', 'aria-label': 'Close', html: icon('x', 15) });
  const box = h('div', { class: 'modal', role: o.danger ? 'alertdialog' : 'dialog', 'aria-modal': 'true', 'aria-label': o.title }, [
    h('div', { class: 'modal__grip' }),
    h('div', { class: 'modal__head' }, [o.danger ? h('div', { class: 'modal__icon', html: icon('alert', 22) }) : null,
      h('div', {}, [h('h2', { class: 'modal__title' }, [o.title]), o.text ? h('p', { class: 'modal__text' }, [o.text]) : null]), closeBtn]),
    o.body || null,
    o.actions ? h('div', { class: 'modal__actions' + (o.three ? ' drei' : '') }, o.actions) : null
  ]);
  const ov = h('div', { class: 'overlay' }, [box]);
  document.body.appendChild(ov); MODALS++;
  document.dispatchEvent(new CustomEvent('dl:overlay', { detail: { open: true } }));
  let isOpen = true;
  function close(){
    if (!isOpen) return; isOpen = false; MODALS--;
    document.removeEventListener('keydown', key, true);
    ov.classList.add('is-closing');
    document.dispatchEvent(new CustomEvent('dl:overlay', { detail: { open: false } }));
    setTimeout(() => ov.remove(), REDUCED ? 180 : 260);
    if (o.onClose) o.onClose();
    if (prev && prev.focus && prev !== document.body) try { prev.focus({ preventScroll: true }); } catch (e){}
  }
  function key(e){ if (e.key === 'Escape'){ e.stopPropagation(); close(); } }
  closeBtn.onclick = close;
  ov.addEventListener('click', e => { if (e.target === ov) close(); });
  document.addEventListener('keydown', key, true);
  setTimeout(() => { const f = o.focus || box.querySelector('.modal__actions .btn--primary, .modal__actions .btn--danger') || closeBtn; try { f.focus({ preventScroll: true }); } catch (e){} }, 60);
  return { close, box };
}
function confirmDialog(o){
  return new Promise(res => {
    let answered = false;
    const no = h('button', { type: 'button', class: 'btn btn--ghost' }, [o.cancel || 'Cancel']);
    const yes = h('button', { type: 'button', class: 'btn ' + (o.danger === false ? 'btn--primary' : 'btn--danger') }, [o.confirm]);
    const m = modal({ title: o.title, text: o.text, danger: o.danger !== false, actions: [no, yes], onClose: () => { if (!answered) res(false); } });
    no.onclick = () => m.close();
    yes.onclick = () => { answered = true; res(true); m.close(); };
  });
}

