<#
.SYNOPSIS
    Verifica guidata delle stampanti. Nessun comando da digitare.

.DESCRIPTION
    Mostra cosa sta succedendo al ponte e, in caso di problemi, spiega
    cosa fare in italiano semplice. Aperto dall'icona sul Desktop.
#>

$ErrorActionPreference = 'SilentlyContinue'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$TARGET   = Join-Path $env:LOCALAPPDATA 'QOPrintBridge'
$NODE_EXE = Join-Path $TARGET 'node\node.exe'
$LOG      = Join-Path $TARGET 'bridge.log'
$CFG      = Join-Path $env:USERPROFILE '.qo-print-bridge.json'

function Mostra($testo, $icona = 'Information', $titolo = 'Quick Order - Verifica stampanti') {
    [System.Windows.Forms.MessageBox]::Show(
        $testo, $titolo,
        [System.Windows.Forms.MessageBoxButtons]::OK,
        [System.Windows.Forms.MessageBoxIcon]::$icona
    ) | Out-Null
}

$rapporto = New-Object System.Collections.ArrayList

# 1. installazione presente?
if (-not (Test-Path $TARGET)) {
    Mostra ("Il ponte non risulta installato su questo PC.`n`n" +
            "Scarica e avvia l'installazione dal gestionale:`n" +
            "Gestione > Stampanti > Ponti di stampa.") 'Warning'
    exit 1
}

# 2. accoppiato?
if (-not (Test-Path $CFG)) {
    Mostra ("Il ponte e' installato ma questo PC non e' collegato al gestionale.`n`n" +
            "Riesegui l'installazione e inserisci il codice di accoppiamento`n" +
            "che trovi in: Gestione > Stampanti > Ponti di stampa > Aggiungi ponte.") 'Warning'
    exit 1
}

# 2b. componenti presenti?
if (-not (Test-Path $NODE_EXE)) {
    Mostra ("Manca un componente del ponte (Node).`n`n" +
            "Riesegui l'installazione: lo scarica da solo.") 'Warning'
    exit 1
}

# 3. processo attivo?
$processi = Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" |
    Where-Object { $_.CommandLine -like '*qo-print-bridge.js*' }

if ($processi) {
    [void]$rapporto.Add('[OK]  Il ponte di stampa e'' attivo.')
} else {
    [void]$rapporto.Add('[--]  Il ponte di stampa NON e'' attivo.')
}

# 4. ponte online nel gestionale?
$cfg = Get-Content $CFG -Raw | ConvertFrom-Json
[void]$rapporto.Add('')
[void]$rapporto.Add('Collegato a: ' + $cfg.url)
if ($cfg.paired_at) {
    [void]$rapporto.Add('Accoppiato il: ' + (Get-Date $cfg.paired_at -Format 'dd/MM/yyyy HH:mm'))
}

# 5. stampanti viste dal PC
$printers = Get-Printer
[void]$rapporto.Add('')
[void]$rapporto.Add('Stampanti installate su questo PC: ' + $printers.Count)
foreach ($p in $printers) {
    [void]$rapporto.Add('   - ' + $p.Name)
}

# 6. ultime righe del registro
[void]$rapporto.Add('')
if (Test-Path $LOG) {
    $righe = Get-Content $LOG -Tail 6
    [void]$rapporto.Add('Ultime attivita'':')
    foreach ($r in $righe) { [void]$rapporto.Add('   ' + $r) }
} else {
    [void]$rapporto.Add('Nessuna attivita'' registrata: il ponte non ha mai stampato.')
}

$testo = $rapporto -join "`r`n"

# 7. consiglio finale
if ($processi -and $printers.Count -gt 0) {
    $testo += "`r`n`r`nSe una comanda non esce, controlla nel gestionale:`r`n" +
              "Gestione > Stampanti > scheda Coda: la colonna Errore dice cosa`r`n" +
              "non ha funzionato (stampante spenta, nome sbagliato, carta finita)."
    Mostra $testo 'Information'
} else {
    $scelta = [System.Windows.Forms.MessageBox]::Show(
        $testo + "`r`n`r`nVuoi avviare il ponte adesso?",
        'Quick Order - Verifica stampanti',
        [System.Windows.Forms.MessageBoxButtons]::YesNo,
        [System.Windows.Forms.MessageBoxIcon]::Question
    )
    if ($scelta -eq [System.Windows.Forms.DialogResult]::Yes) {
        Start-Process 'wscript.exe' -ArgumentList ('"' + (Join-Path $TARGET 'bin\avvia.vbs') + '"') -WindowStyle Hidden
        Mostra 'Il ponte e'' stato avviato. Attendi 10 secondi e riprova la stampa di prova.' 'Information'
    }
}
