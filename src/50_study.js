/* ---------------------------------------------------------------- study */
function shuffle(a){ for (let i = a.length - 1; i > 0; i--){ const j = Math.floor(Math.random() * (i + 1)); const x = a[i]; a[i] = a[j]; a[j] = x; } return a; }
function startStudy(deckId, all){
  const d = deckById(deckId); if (!d) return;
  const t = today();
  let q = d.cards.filter(c => !cardBlank(c) && (all || isDue(c, t))).map(c => c.id);
  if (!q.length){ toast(all ? 'This deck has no cards with content yet' : 'Nothing due in this deck', { type: 'info' }); return; }
  if (PREF.shuffle) shuffle(q);
  UI.deck = deckId;
  UI.study = { deck: deckId, q, i: 0, flipped: false, reverse: !!PREF.reverse, n: { again: 0, hard: 0, good: 0, easy: 0 }, total: q.length, all: !!all, again: {} , done: false };
  show('study');
}
function renderStudy(){
  const s = UI.study, d = s && deckById(s.deck);
  if (!d){ show(UI.deck ? 'deck' : 'home'); return; }
  $('#stDeckName').textContent = d.name;
  const box = $('#stBody'); box.innerHTML = '';
  while (s.i < s.q.length && !cardById(d, s.q[s.i])) s.i++;   // a card deleted meanwhile
  if (s.i >= s.q.length || s.done){ s.done = true; box.appendChild(studyDone(d)); return; }
  const c = cardById(d, s.q[s.i]);
  const [a, b] = s.reverse ? [c.back, c.front] : [c.front, c.back];
  const left = s.q.length - s.i;
  box.appendChild(h('div', { class: 'study-top' }, [
    h('div', { class: 'progress', 'aria-hidden': 'true' }, [h('i', { style: { '--p': (s.i / s.q.length).toFixed(3) } })]),
    h('span', { class: 'note' }, [left + ' left']),
    h('button', { type: 'button', class: 'btn btn--ghost btn--sm btn--icon', title: 'Edit this card', 'aria-label': 'Edit this card', html: icon('edit', 17), onclick: () => { UI.card = c.id; UI.side = s.flipped !== s.reverse ? 'back' : 'front'; show('edit'); } })
  ]));
  const flipper = h('div', { class: 'flipper' + (s.flipped ? ' is-flipped' : '') }, [faceView(a, 'front', s.reverse ? 'Back' : 'Front'), faceView(b, 'back', s.reverse ? 'Front' : 'Back')]);
  /* a tap on the turned card turns it back to the question (and again to the answer); the grades stay */
  box.appendChild(h('div', { class: 'stage', onclick: () => { if (!s.flipped) flip(); else flipper.classList.toggle('is-flipped'); }, title: 'Tap to turn the card' }, [flipper]));
  const ctl = h('div', { class: 'study-ctl', id: 'stCtl' });
  box.appendChild(ctl);
  studyControls();
}
function studyControls(){
  const s = UI.study, ctl = $('#stCtl'); if (!ctl) return;
  ctl.innerHTML = '';
  if (!s.flipped){
    ctl.appendChild(h('button', { type: 'button', class: 'btn btn--primary btn--block', id: 'showBtn', onclick: flip }, [h('span', { class: 'btn__label' }, ['Show answer'])]));
    ctl.appendChild(h('p', { class: 'note hint' }, [TOUCH ? 'Or tap the card.' : 'Or press Space, or click the card.']));
    return;
  }
  const c = cardById(deckById(s.deck), s.q[s.i]);
  const G = [['again', 'Again', 'g-again'], ['hard', 'Hard', 'g-hard'], ['good', 'Good', 'g-good'], ['easy', 'Easy', 'g-easy']];
  ctl.appendChild(h('div', { class: 'grades' }, G.map(([g, l, cls], k) => h('button', { type: 'button', class: 'btn btn--secondary ' + cls, 'data-g': g, onclick: () => answer(g) }, [h('b', {}, [l]), h('small', {}, [g === 'again' ? 'again soon' : fmtDays(nextOf(c, g).days)])]))));
  ctl.appendChild(h('p', { class: 'note hint' }, [TOUCH ? 'How well did you know it?' : 'Keys 1 – 4. How well did you know it?']));
}
function flip(){
  const s = UI.study; if (!s || s.flipped) return;
  s.flipped = true;
  const f = $('#stBody .flipper'); if (f) f.classList.add('is-flipped');
  studyControls(); scheduleWork();
}
function answer(g){
  const s = UI.study; if (!s || !s.flipped) return;
  const d = deckById(s.deck), c = cardById(d, s.q[s.i]);
  if (c){
    grade(c, g); s.n[g]++;
    if (g === 'again' && (s.again[c.id] || 0) < 3){ s.again[c.id] = (s.again[c.id] || 0) + 1; s.q.push(c.id); }
  }
  s.i++; s.flipped = false;
  touch(); renderStudy();
}
function studyDone(d){
  const s = UI.study, n = s.n, sum = n.again + n.hard + n.good + n.easy;
  const due = d.cards.filter(c => isDue(c)).length;
  return h('div', { class: 'card done' }, [
    h('span', { class: 'eyebrow' }, ['Session done']),
    h('h2', {}, [sum ? plural(s.total, 'card') + ' reviewed' : 'Nothing reviewed']),
    h('div', { class: 'deck__meta' }, [h('span', { class: 'chip g-again' }, ['Again ' + n.again]), h('span', { class: 'chip g-hard' }, ['Hard ' + n.hard]), h('span', { class: 'chip g-good' }, ['Good ' + n.good]), h('span', { class: 'chip g-easy' }, ['Easy ' + n.easy])]),
    h('div', { class: 'page-actions' }, [
      h('button', { type: 'button', class: 'btn btn--secondary', onclick: () => { UI.study = null; show('deck'); } }, ['Back to the deck']),
      due ? h('button', { type: 'button', class: 'btn btn--primary', onclick: () => startStudy(d.id, false) }, ['Study ' + due + ' due']) : h('button', { type: 'button', class: 'btn btn--primary', onclick: () => startStudy(d.id, true) }, ['Review all again'])
    ]),
    h('p', { class: 'note', style: { marginTop: '16px' } }, [dirty ? 'Save to keep your progress in the file.' : ''])
  ]);
}

