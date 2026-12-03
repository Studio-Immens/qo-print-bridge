@echo off
REM ---------------------------------------------------------------------------
REM  Studio Immens Quick Order - Print Bridge
REM  Installazione su Windows: crea il comando e avvia l'accoppiamento.
REM ---------------------------------------------------------------------------
setlocal EnableDelayedExpansion

where node >nul 2>nul
if errorlevel 1 (
    echo.
    echo  Node.js non risulta installato.
    echo  Scaricalo da https://nodejs.org  ^(versione 18 o superiore^) e riprova.
    echo.
    pause
    exit /b 1
)

for /f "tokens=*" %%v in ('node -v') do set NODEV=%%v
echo  Node rilevato: %NODEV%

set HERE=%~dp0
set TARGET=%LOCALAPPDATA%\QOPrintBridge

if not exist "%TARGET%" mkdir "%TARGET%"
xcopy /E /I /Y /Q "%HERE%bin" "%TARGET%\bin" >nul
if exist "%HERE%package.json" copy /Y "%HERE%package.json" "%TARGET%\" >nul

echo.
echo  Ponte installato in: %TARGET%
echo.
set /p SITEURL= Indirizzo del sito (es. https://natillabistrot.it):
if "%SITEURL%"=="" (
    echo  Nessun indirizzo: installazione annullata.
    pause
    exit /b 1
)
set /p PAIRCODE= Codice di accoppiamento (Gestione ^> Stampanti ^> Ponti di stampa):

node "%TARGET%\bin\qo-print-bridge.js" --pair --url "%SITEURL%" --code "%PAIRCODE%"
if errorlevel 1 (
    echo.
    echo  Accoppiamento non riuscito. Controlla url e codice.
    pause
    exit /b 1
)

echo.
echo  Per avviare il ponte:  node "%TARGET%\bin\qo-print-bridge.js" --url %SITEURL%
echo  Per farlo partire da solo con Windows, vedi docs\GUIDA-STAMPANTI.md
echo.
pause
