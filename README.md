<img src="pwa/icon-192.png" width="96" alt="">

# FLIP

Flash cards you type, write and draw, in one offline HTML app. Type with the classic formatting (bold, italic,
underline, strike, colours, highlight, sizes, lists), write by hand with a pen or a finger (pressure, marker,
highlighter, eraser), add lines, arrows, rectangles and circles. Study with spaced repetition (Again, Hard, Good, Easy).
No libraries, no server, no tracking. Three looks under Settings (Glass, Ember, Prism), built on the Design Lab system.

The app holds no data: your cards are a separate `.json` file you open in it. Every change is also kept on the device
(IndexedDB), so the start screen offers *Continue where you left off*. Save writes the file: into a chosen folder or
back into the opened file (Chrome/Edge on a computer), to the share sheet (iPhone), or as a download.

- App: `docs/index.html`, built from `src/` (plain concatenation) by `./build.sh`, or on Windows by double-clicking
  `build.cmd`; served by GitHub Pages from `/docs` together with the manifest, icons and offline cache from `pwa/`.
- Tests: `./run_tests.sh` (Node + Playwright with Chromium; synthetic example deck only). CI runs them on every push
  and fails if `docs/` is not the build of `src/` and `pwa/`.
- Version: `src/01_head.html` (`<meta name="build">`) and `pwa/sw.js` (`CACHE`) carry the same build number; the app
  shows it at the bottom of Settings. The build stops if they differ.

## Structure

| Path | What |
|---|---|
| `src/01_head.html` | head, look before first paint, fixed app icon, build version |
| `src/02_dl_tokens.html`, `04_dl_components.html`, `06_dl_effects.html`, `09_dl_kit.html` | Design Lab kit (theme tokens, components, signature effects, theme modules + kit runtime). Copied from the kit, never edited here |
| `src/03_tokens.html`, `05_styles.html`, `07_effects.html` | FLIP's own colours (paper), styles and effect (*The flip*), tokens only |
| `src/08_body.html` | markup: start screen, header, decks, deck, editor, study |
| `src/10_helpers.js` | helpers, app icon, data model, text cleaning, spaced repetition, working copy |
| `src/20_files.js` | open, save (folder, opened file, picker, share sheet, download), dialogs |
| `src/30_pages.js` | navigation, ink drawing, decks page with key figures, deck page |
| `src/40_editor.js` | card editor: toolbar, text formatting, colours, ink tools, pen input, eraser, undo |
| `src/50_study.js` | study session and grading |
| `src/99_boot.js` | settings, example deck, start screen, keys, boot, hosting (manifest, offline cache) |
| `pwa/` | manifest, offline cache (`sw.js`), home-screen icons |
| `tests/` | `test_app.js` (logic and interface, phone and desktop, three looks), `smoke.js` (Design Lab) |

## Your data stays out of this repository

A GitHub Pages repository is public. Everything personal is git-ignored: `private/`, every `.json` except
`package.json`, backups and dated copies of the app. Before committing, the changes should list only `src/`, `pwa/`,
`docs/`, `tests/` and the files in this folder.
