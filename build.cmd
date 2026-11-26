@echo off
rem Builds the single-file app from src\ into docs\index.html (plain byte concatenation, same as build.sh)
rem and copies the hosting files from pwa\ into docs\. Double-click it on any Windows PC: nothing to install.
cd /d "%~dp0"
if not exist docs mkdir docs
copy /b /y src\01_head.html+src\02_dl_tokens.html+src\03_tokens.html+src\04_dl_components.html+src\05_styles.html+src\06_dl_effects.html+src\07_effects.html+src\08_body.html+src\09_dl_kit.html+src\10_helpers.js+src\20_files.js+src\30_pages.js+src\40_editor.js+src\50_study.js+src\99_boot.js docs\index.html >nul
if errorlevel 1 (echo Build failed. & pause & exit /b 1)
for %%f in (manifest.webmanifest sw.js icon-180.png icon-192.png icon-512.png) do copy /b /y pwa\%%f docs\%%f >nul
echo Built docs\index.html from src\. Open it in Chrome or Edge to check.
if "%~1"=="" pause
