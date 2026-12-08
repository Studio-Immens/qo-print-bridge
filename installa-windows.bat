@echo off
REM ---------------------------------------------------------------------------
REM  Studio Immens Quick Order - Print Bridge
REM
REM  Questo file serve solo a fare doppio click: tutto il lavoro lo fa
REM  bin\installa.ps1, con finestre di dialogo (niente prompt dei comandi).
REM ---------------------------------------------------------------------------

set "PS1=%~dp0bin\installa.ps1"

if not exist "%PS1%" (
    echo.
    echo  File di installazione mancanti.
    echo  Scompatta di nuovo lo ZIP e riprova.
    echo.
    pause
    exit /b 1
)

REM Sblocca i file estratti dallo ZIP: toglie il "Mark of the Web" che fa
REM comparire gli avvisi di Windows. Non richiede permessi da amministratore.
powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-ChildItem -LiteralPath '%~dp0' -Recurse -File | Unblock-File -ErrorAction SilentlyContinue" >nul 2>&1

powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%PS1%"

REM Se qualcosa e' andato storto senza mostrare finestre, lo dico qui.
if errorlevel 1 (
    echo.
    echo  L'installazione non e' andata a buon fine.
    echo  Controlla il messaggio mostrato e riprova.
    echo.
    pause
)
