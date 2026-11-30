/* FLIP · interface and logic checks (synthetic data only: the built-in example deck).
   node tests/test_app.js [docs/index.html] [shots_dir]      (NODE_PATH must reach playwright) */
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), { pathToFileURL } = require('url');
const FILE = path.resolve(process.argv[2] || path.join(__dirname, '..', 'docs', 'index.html')); const SHOTS = process.argv[3] || path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c){ pass++; console.log('  ok  ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const URL_ = pathToFileURL(FILE).href;
const NOPICK = () => { window.showSaveFilePicker = undefined; window.showOpenFilePicker = undefined; window.showDirectoryPicker = undefined; };

async function draw(page, sel, pts, type){
  /* synthetic pointer events, so the pen (pointerType pen, pressure) can be tested too */
  await page.evaluate(([sel, pts, type]) => {
    const el = document.querySelector(sel), r = el.getBoundingClientRect();
    const ev = (n, p, i) => el.dispatchEvent(new PointerEvent(n, { bubbles: true, cancelable: true, pointerId: 7, pointerType: type, isPrimary: true, button: n === 'pointermove' ? -1 : 0, buttons: n === 'pointerup' ? 0 : 1, pressure: n === 'pointerup' ? 0 : .3 + .5 * (i / pts.length), clientX: r.left + p[0] * r.width, clientY: r.top + p[1] * r.height }));
    ev('pointerdown', pts[0], 0); pts.slice(1).forEach((p, i) => ev('pointermove', p, i + 1)); ev('pointerup', pts[pts.length - 1], pts.length);
  }, [sel, pts, type]);
}
const inkOf = page => page.evaluate(() => { const d = DATA.decks.find(x => x.id === UI.deck); const c = d.cards.find(x => x.id === UI.card); return c[UI.side].ink; });

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  /* ---------- desktop: the full round */
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, acceptDownloads: true });
  await ctx.addInitScript(NOPICK);
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(URL_);
  await page.waitForSelector('#wahl .btn');
  ok(await page.locator('#wahl .btn').count() === 2, 'first start: Open + Start fresh (no Continue yet)');
  await page.locator('#wahl .btn', { hasText: 'Start fresh' }).click();
  await page.waitForSelector('[data-page="deck"]:not([hidden])');
  ok(await page.locator('#cardGrid .thumb:not(.add)').count() === 3, 'start fresh adds the example deck (3 cards)');
  await page.screenshot({ path: path.join(SHOTS, 'desk-deck.png') });

  /* a new card: type + format */
  await page.locator('#cardGrid .thumb.add').click();
  await page.waitForSelector('[data-page="edit"]:not([hidden])');
  await page.locator('#edText').click();
  await page.keyboard.type('Deckungsbeitrag');
  await page.keyboard.press('Control+A');
  await page.locator('[data-t="bold"]').click();
  await page.locator('[data-t="hilite"]').click();
  const sw = await page.locator('.pop .pal button').evaluateAll(bs => bs.slice(0, 2).map(b => getComputedStyle(b).backgroundColor));
  ok(sw[0] === 'rgb(253, 224, 71)' && sw[1] === 'rgb(134, 239, 172)', 'highlight swatches show their colours (' + sw.join(' / ') + ')');
  await page.locator('.pop .pal button').first().click();
  await page.keyboard.press('End'); await page.keyboard.type(' = Erlös minus variable Kosten');
  await page.waitForTimeout(400);
  const front = await page.evaluate(() => { const d = DATA.decks.find(x => x.id === UI.deck); return d.cards[d.cards.length - 1].front.html; });
  ok(/<b>|font-weight/.test(front), 'bold is stored'); ok(/background-color/.test(front), 'highlight is stored');
  ok(await page.locator('#saveBtn.is-dirty').count() === 1, 'Save blinks after a change');

  /* pictures: Ctrl+V in the text, Ctrl+V in Draw mode, the toolbar button; size and remove; stored in the side's html */
  const makePng = (w, hh) => page.evaluate(([w, hh]) => { const c = document.createElement('canvas'); c.width = w; c.height = hh; const x = c.getContext('2d'); x.fillStyle = '#2563EB'; x.fillRect(0, 0, w, hh); x.fillStyle = '#DC2626'; x.fillRect(w / 4, hh / 4, w / 2, hh / 2); return c.toDataURL('image/png'); }, [w, hh]);
  const pasteImg = (sel, w, hh) => page.evaluate(([sel, w, hh]) => new Promise(res => {
    const c = document.createElement('canvas'); c.width = w; c.height = hh; const x = c.getContext('2d'); x.fillStyle = '#16A34A'; x.fillRect(0, 0, w, hh);
    c.toBlob(b => { const dt = new DataTransfer(); dt.items.add(new File([b], 'shot.png', { type: 'image/png' })); document.querySelector(sel).dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt })); res(); }, 'image/png');
  }), [sel, w, hh]);
  await page.keyboard.press('End');
  await pasteImg('#edText', 400, 300); await page.waitForTimeout(500);
  ok(await page.locator('#edText img').count() === 1, 'Ctrl+V pastes a picture into the text');
  await page.locator('#modeSeg button[data-mode="draw"]').click();
  await pasteImg('body', 3200, 1600); await page.waitForTimeout(700);
  const big = await page.evaluate(() => { const i = document.querySelectorAll('#edText img')[1]; return i ? i.naturalWidth + 'x' + i.naturalHeight : 'none'; });
  ok(big === '1600x800', 'Ctrl+V in Draw mode adds it too, scaled to 1600 px (' + big + ')');
  ok(await page.locator('#modeSeg button.is-active').textContent() === 'Draw', 'and stays in Draw mode');
  await page.locator('#modeSeg button[data-mode="type"]').click();
  const pngPath = path.join(SHOTS, 'upload-test.png'); fs.writeFileSync(pngPath, Buffer.from((await makePng(300, 200)).split(',')[1], 'base64'));
  const [ic] = await Promise.all([page.waitForEvent('filechooser'), page.locator('[data-t="image"]').click()]);
  await ic.setFiles(pngPath); await page.waitForTimeout(600);
  ok(await page.locator('#edText img').count() === 3, 'the picture button adds a file');
  await page.locator('#edText img').first().click();
  await page.locator('.pop .menu__item', { hasText: 'Medium' }).click();
  await page.locator('#edText img').nth(2).click();
  await page.locator('.pop .menu__item', { hasText: 'Remove picture' }).click();
  await page.waitForTimeout(400);
  const fh = await page.evaluate(() => { const d = DATA.decks.find(x => x.id === UI.deck); return d.cards[d.cards.length - 1].front.html; });
  ok((fh.match(/<img src="data:image\/(png|webp|jpeg);base64,/g) || []).length === 2 && /<img[^>]*style="width:50%"/.test(fh) && !/is-sel|class=/.test(fh), 'pictures stored (size set, one removed)');
  ok(await page.evaluate(() => !sideBlank({ html: '<img src="data:image/png;base64,AAAA">', ink: [] })), 'a side with only a picture is not empty');
  await page.screenshot({ path: path.join(SHOTS, 'desk-pictures.png') });

  /* the pen draws in Type mode (no switching) */
  await draw(page, '#edFace', [[.1, .8], [.2, .85], [.3, .82], [.4, .88]], 'pen');
  let ink = await inkOf(page);
  ok(ink.length === 1 && ink[0].t === 'pen' && ink[0].pr === 1, 'a pen stroke in Type mode is ink with pressure');
  /* mouse in Type mode does not draw */
  await draw(page, '#edFace', [[.6, .8], [.7, .85]], 'mouse');
  ok((await inkOf(page)).length === 1, 'the mouse in Type mode does not draw');

  /* Draw mode: rectangle, ellipse, arrow, highlighter, eraser, undo/redo */
  await page.locator('#modeSeg button[data-mode="draw"]').click();
  await page.locator('[data-t="rect"]').click(); await draw(page, '#edFace', [[.55, .6], [.7, .7], [.9, .9]], 'mouse');
  await page.locator('[data-t="ellipse"]').click(); await draw(page, '#edFace', [[.1, .1], [.3, .3]], 'mouse');
  await page.locator('[data-t="arrow"]').click(); await draw(page, '#edFace', [[.4, .4], [.5, .5]], 'mouse');
  await page.locator('[data-t="hl"]').click(); await draw(page, '#edFace', [[.1, .5], [.5, .52]], 'touch');
  ink = await inkOf(page);
  ok(ink.map(s => s.t).join() === 'pen,rect,ellipse,arrow,hl', 'shapes and highlighter stored in order (' + ink.map(s => s.t).join() + ')');
  ok(ink[1].p.length === 4 && ink[1].p[2] > ink[1].p[0], 'rectangle keeps its two corners');
  await page.locator('[data-t="eraser"]').click(); await draw(page, '#edFace', [[.3, .51], [.32, .51]], 'mouse');
  ok((await inkOf(page)).length === 4, 'eraser wipes the stroke it touches');
  await page.locator('[data-t="undo"]').click();
  ok((await inkOf(page)).length === 5, 'undo brings it back');
  await page.locator('[data-t="redo"]').click();
  ok((await inkOf(page)).length === 4, 'redo removes it again');
  const px = await page.evaluate(() => { const c = document.querySelector('#edFace canvas.base'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; });
  ok(px > 500, 'ink is painted on the canvas (' + px + ' px)');
  /* back side */
  await page.locator('#sideSeg button[data-side="back"]').click();
  await page.locator('#modeSeg button[data-mode="type"]').click();
  await page.keyboard.type('Contribution margin');
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(SHOTS, 'desk-editor.png') });

  /* the working copy: reload → Continue where you left off, same card and side */
  await page.evaluate(() => writeWork());
  await page.waitForTimeout(300);
  page.removeAllListeners('dialog'); page.on('dialog', d => d.accept());
  await page.reload();
  await page.waitForSelector('#wahl .btn');
  const cont = page.locator('#wahl .btn', { hasText: 'Continue where you left off' });
  ok(await cont.count() === 1, 'Continue where you left off is offered');
  const sub = await cont.locator('small').textContent();
  ok(/card 4 of 4, back/.test(sub) && /not saved/.test(sub), 'it says where: ' + sub);
  await cont.click();
  await page.waitForSelector('[data-page="edit"]:not([hidden])');
  ok(await page.locator('#edSideLabel').textContent() === 'Back', 'continues on the back of the same card');
  ok((await page.locator('#edText').textContent()).includes('Contribution margin'), 'typed text is back');
  await page.locator('#sideSeg button[data-side="front"]').click();
  ok((await inkOf(page)).length === 4, 'ink is back');
  ok(await page.locator('#saveBtn.is-dirty').count() === 1, 'still marked unsaved');

  /* study: due cards, flip with Space, grade with keys */
  await page.locator('#edBack').click();
  await page.locator('#studyBtn').click();
  await page.waitForSelector('[data-page="study"]:not([hidden])');
  ok(await page.locator('#showBtn').count() === 1, 'study starts with Show answer');
  await page.keyboard.press('Space');
  ok(await page.locator('.flipper.is-flipped').count() === 1, 'Space turns the card');
  ok(await page.locator('.grades .btn').count() === 4, 'four grades');
  await page.screenshot({ path: path.join(SHOTS, 'desk-study.png') });
  await page.keyboard.press('3');
  ok(/3 left/.test(await page.locator('.study-top .note').textContent()), 'Good moves on (3 left)');
  await page.keyboard.press('Space'); await page.keyboard.press('1');
  ok(/3 left/.test(await page.locator('.study-top .note').textContent()), 'Again puts the card back in the queue');
  for (let i = 0; i < 3; i++){ await page.keyboard.press('Space'); await page.keyboard.press('4'); }
  ok(await page.locator('.done').count() === 1, 'session done screen');
  const srs = await page.evaluate(() => { const d = DATA.decks[0]; return { log: Object.values(DATA.log).reduce((a, b) => a + b, 0), due: d.cards.filter(c => isDue(c)).length, lapses: d.cards.reduce((a, c) => a + c.srs.lapses, 0), later: d.cards.filter(c => c.srs.due > today()).length }; });
  ok(srs.log === 5, 'five reviews logged'); ok(srs.due === 0 && srs.later === 4, 'nothing due after the session, all four scheduled later');
  ok(srs.lapses === 1, 'the Again is counted as a lapse');

  /* save (download fallback) and open it again */
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#saveBtn').click()]);
  const name = dl.suggestedFilename(); const p = path.join(SHOTS, name); await dl.saveAs(p);
  ok(/^\d{4}-\d{2}-\d{2}_FLIP\.json$/.test(name), 'file name ' + name);
  const J = JSON.parse(fs.readFileSync(p, 'utf8'));
  ok(J.app === 'flip' && J.decks[0].cards.length === 4 && J.settings.theme === 'prism' && J.saved, 'file holds decks, cards, look and stamp');
  ok(J.decks[0].cards[3].front.ink.length === 4, 'file holds the ink');
  ok((J.decks[0].cards[3].front.html.match(/<img /g) || []).length === 2, 'file holds the pictures');
  ok(await page.locator('#saveBtn.is-dirty').count() === 0, 'Saved after saving');
  /* a tampered file: scripts never survive */
  J.decks[0].cards[0].front.html = '<b>ok</b><img src=x onerror="window.__x=1"><img src="https://example.com/a.png"><img src="data:image/png;base64,iVBORw0KGgo=" onerror="window.__x=1" style="width:50%;position:fixed"><script>window.__x=1</script><span onclick="x()" style="color:red;background:url(x)">t</span>';
  fs.writeFileSync(p, JSON.stringify(J));
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.locator('#openBtn').click()]);
  await fc.setFiles(p);
  await page.waitForSelector('[data-page="home"]:not([hidden])');
  const h0 = await page.evaluate(() => DATA.decks[0].cards[0].front.html);
  ok(!/script|onclick|onerror|url|example\.com|src="x"|fixed/.test(h0) && /<b>ok<\/b>/.test(h0) && /color/.test(h0), 'opened file is cleaned: ' + h0);
  ok((h0.match(/<img/g) || []).length === 1 && h0.includes('<img src="data:image/png;base64,iVBORw0KGgo=" style="width:50%">'), 'only embedded pictures survive, without handlers');
  ok(await page.evaluate(() => !window.__x), 'no script ran');
  await page.screenshot({ path: path.join(SHOTS, 'desk-home.png') });
  await ctx.close();

  /* ---------- phone, three looks: no sideways scrolling; screenshots */
  for (const look of ['prism', 'glass', 'ember']){
    const c2 = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    await c2.addInitScript(t => { localStorage.setItem('dl.theme.flip', t); }, look);
    await c2.addInitScript(NOPICK);
    const pg = await c2.newPage();
    pg.on('pageerror', e => errors.push(look + ': ' + e.message));
    await pg.goto(URL_);
    await pg.waitForSelector('#wahl .btn');
    await pg.screenshot({ path: path.join(SHOTS, 'phone-' + look + '-start.png') });
    await pg.locator('#wahl .btn', { hasText: 'Start fresh' }).click();
    await pg.waitForSelector('[data-page="deck"]:not([hidden])');
    await pg.locator('.crumb[data-go="home"]').click();
    await pg.waitForTimeout(1300);
    await pg.screenshot({ path: path.join(SHOTS, 'phone-' + look + '-home.png') });
    const wide = await pg.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(wide <= 0, look + ': no sideways scrolling on the phone (' + wide + ')');
    await pg.locator('.deck').first().click();
    await pg.locator('#cardGrid .thumb:not(.add)').nth(1).click();
    await pg.waitForSelector('[data-page="edit"]:not([hidden])');
    await pg.locator('#sideSeg button[data-side="back"]').click();
    await pg.waitForTimeout(300);
    await pg.screenshot({ path: path.join(SHOTS, 'phone-' + look + '-editor.png') });
    await pg.locator('#modeSeg button[data-mode="draw"]').click();
    await draw(pg, '#edFace', [[.2, .2], [.3, .25], [.4, .2], [.5, .3]], 'touch');
    ok((await inkOf(pg)).length === 3, look + ': a finger draws in Draw mode');
    await pg.screenshot({ path: path.join(SHOTS, 'phone-' + look + '-draw.png') });
    await pg.locator('#edBack').click();
    await pg.locator('#studyBtn').click();
    await pg.locator('.stage').click();
    await pg.waitForTimeout(700);
    await pg.screenshot({ path: path.join(SHOTS, 'phone-' + look + '-study.png') });
    ok(await pg.locator('.grades .btn').count() === 4, look + ': tap turns the card');
    await pg.locator('.stage').click();
    ok(await pg.locator('.flipper.is-flipped').count() === 0 && await pg.locator('.grades .btn').count() === 4, look + ': a second tap turns it back to the question, grades stay');
    await pg.locator('.stage').click();
    ok(await pg.locator('.flipper.is-flipped').count() === 1, look + ': a third tap shows the answer again');
    await pg.locator('#setBtn').click(); await pg.waitForTimeout(500);
    await pg.screenshot({ path: path.join(SHOTS, 'phone-' + look + '-settings.png') });
    await c2.close();
  }
  ok(!errors.length, 'no script errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
  await browser.close();
  console.log('\n' + pass + '/' + (pass + fail) + ' checks passed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
