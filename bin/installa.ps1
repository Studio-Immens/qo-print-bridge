<#
.SYNOPSIS
    Installazione del ponte di stampa, senza prompt dei comandi e senza
    che il cliente debba installare Node.js.

.DESCRIPTION
    Un solo doppio click. Lo script:
      1. scarica Node.js "portable" DENTRO la cartella del ponte
         (nessuna installazione a sistema, nessun permesso admin);
      2. copia il ponte in %LOCALAPPDATA%\QOPrintBridge;
      3. chiede indirizzo del sito e codice con una finestra grafica;
      4. accoppia il PC;
      5. registra l'avvio automatico a ogni login;
      6. crea le icone sul Desktop;
      7. avvia il ponte nascosto.
#>

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$VERSIONE = '1.3.1'
$SOURCE   = Split-Path -Parent $PSScriptRoot
$TARGET   = Join-Path $env:LOCALAPPDATA 'QOPrintBridge'
$NODE_DIR = Join-Path $TARGET 'node'
$NODE_EXE = Join-Path $NODE_DIR 'node.exe'
$LOG      = Join-Path $TARGET 'bridge.log'

# Pacchetto "Node esterno": nessun node.exe incluso. Usa il Node installato
# dall'utente e, se manca, manda al sito ufficiale invece di scaricarlo qui.
$NODE_ESTERNO = Test-Path -LiteralPath (Join-Path $SOURCE 'NODE-ESTERNO.txt')

function Mostra($testo, $titolo = 'Quick Order - Stampanti', $icona = 'Information') {
    [System.Windows.Forms.MessageBox]::Show(
        $testo, $titolo,
        [System.Windows.Forms.MessageBoxButtons]::OK,
        [System.Windows.Forms.MessageBoxIcon]::$icona
    ) | Out-Null
}

function Chiedi($domanda, $predefinito, $titolo) {
    $form = New-Object System.Windows.Forms.Form
    $form.Text            = $titolo
    $form.Size            = New-Object System.Drawing.Size(560, 230)
    $form.StartPosition   = 'CenterScreen'
    $form.FormBorderStyle = 'FixedDialog'
    $form.MaximizeBox     = $false
    $form.MinimizeBox     = $false
    $form.TopMost         = $true

    $label = New-Object System.Windows.Forms.Label
    $label.Text     = $domanda
    $label.Location = New-Object System.Drawing.Point(20, 18)
    $label.Size     = New-Object System.Drawing.Size(500, 50)
    $form.Controls.Add($label)

    $box = New-Object System.Windows.Forms.TextBox
    $box.Text     = $predefinito
    $box.Location = New-Object System.Drawing.Point(20, 75)
    $box.Size     = New-Object System.Drawing.Size(500, 28)
    $box.Font     = New-Object System.Drawing.Font('Segoe UI', 11)
    $form.Controls.Add($box)

    $ok = New-Object System.Windows.Forms.Button
    $ok.Text     = 'Continua'
    $ok.Location = New-Object System.Drawing.Point(320, 125)
    $ok.Size     = New-Object System.Drawing.Size(95, 34)
    $ok.DialogResult = [System.Windows.Forms.DialogResult]::OK
    $form.Controls.Add($ok)

    $annulla = New-Object System.Windows.Forms.Button
    $annulla.Text     = 'Annulla'
    $annulla.Location = New-Object System.Drawing.Point(425, 125)
    $annulla.Size     = New-Object System.Drawing.Size(95, 34)
    $annulla.DialogResult = [System.Windows.Forms.DialogResult]::Cancel
    $form.Controls.Add($annulla)

    $form.AcceptButton = $ok
    $form.CancelButton = $annulla
    $form.Add_Shown({ $box.Focus(); $box.SelectAll() })

    if ($form.ShowDialog() -ne [System.Windows.Forms.DialogResult]::OK) {
        return $null
    }
    return $box.Text.Trim()
}

# ---------------------------------------------------------------- progresso
function FinestraAvanzamento($messaggio) {
    $form = New-Object System.Windows.Forms.Form
    $form.Text            = 'Quick Order - Installazione'
    $form.Size            = New-Object System.Drawing.Size(520, 190)
    $form.StartPosition   = 'CenterScreen'
    $form.FormBorderStyle = 'FixedDialog'
    $form.MaximizeBox     = $false
    $form.MinimizeBox     = $false
    $form.TopMost         = $true
    $form.ControlBox      = $false

    $label = New-Object System.Windows.Forms.Label
    $label.Text     = $messaggio
    $label.Location = New-Object System.Drawing.Point(20, 18)
    $label.Size     = New-Object System.Drawing.Size(470, 40)
    $form.Controls.Add($label)

    $bar = New-Object System.Windows.Forms.ProgressBar
    $bar.Location = New-Object System.Drawing.Point(20, 70)
    $bar.Size     = New-Object System.Drawing.Size(470, 24)
    $bar.Style    = 'Continuous'
    $bar.Minimum  = 0
    $bar.Maximum  = 100
    $form.Controls.Add($bar)

    $detail = New-Object System.Windows.Forms.Label
    $detail.Text     = ''
    $detail.Location = New-Object System.Drawing.Point(20, 102)
    $detail.Size     = New-Object System.Drawing.Size(470, 36)
    $detail.ForeColor = [System.Drawing.Color]::DimGray
    $form.Controls.Add($detail)

    $form.Show()
    $form.Refresh()

    return @{ Form = $form; Bar = $bar; Detail = $detail }
}

function AggiornaAvanzamento($ui, $percento, $testo) {
    if (-not $ui) { return }
    $ui.Bar.Value = [Math]::Min(100, [Math]::Max(0, [int]$percento))
    if ($testo) { $ui.Detail.Text = $testo }
    $ui.Form.Refresh()
    [System.Windows.Forms.Application]::DoEvents()
}

# ---------------------------------------------------------------- Node.js
function NodeFunzionante($exe) {
    if (-not (Test-Path -LiteralPath $exe)) { return $false }
    try {
        $v = & $exe -v 2>$null
        if ($LASTEXITCODE -ne 0) { return $false }
        $major = [int](($v -replace '^v', '').Split('.')[0])
        return $major -ge 18
    } catch {
        return $false
    }
}

function TrovaNode {
    # 1) quello incluso nel ponte (preferito: non tocca il sistema)
    if (NodeFunzionante $NODE_EXE) { return $NODE_EXE }

    # 2) Node installato a sistema
    $cmd = Get-Command node -ErrorAction SilentlyContinue
    if ($cmd -and (NodeFunzionante $cmd.Source)) { return $cmd.Source }
    foreach ($c in @(
        (Join-Path $env:ProgramFiles 'nodejs\node.exe'),
        (Join-Path ${env:ProgramFiles(x86)} 'nodejs\node.exe'),
        (Join-Path $env:LOCALAPPDATA 'Programs\nodejs\node.exe')
    )) {
        if ($c -and (NodeFunzionante $c)) { return $c }
    }
    return $null
}

function ScaricaNodePortable {
    # Versione LTS corrente, architettura del PC.
    $arch = if ([Environment]::Is64BitOperatingSystem) { 'x64' } else { 'x86' }

    $ui = FinestraAvanzamento 'Preparo il programma di stampa. Operazione automatica, non serve fare nulla.'
    try {
        AggiornaAvanzamento $ui 5 'Cerco la versione piu recente...'

        $index = Invoke-RestMethod -Uri 'https://nodejs.org/dist/index.json' -UseBasicParsing -TimeoutSec 30
        $lts   = $index | Where-Object { $_.lts -and $_.files -contains ("win-$arch-zip") } | Select-Object -First 1
        if (-not $lts) {
            throw 'Impossibile determinare la versione LTS di Node.js.'
        }

        $versione = $lts.version
        $file     = "node-$versione-win-$arch.zip"
        $url      = "https://nodejs.org/dist/$versione/$file"
        $zip      = Join-Path $env:TEMP $file

        AggiornaAvanzamento $ui 15 ("Scarico il componente di stampa ($versione)...")

        # Download con avanzamento reale.
        Add-Type -AssemblyName System.Net.Http
        $client = New-Object System.Net.Http.HttpClient
        $client.Timeout = [TimeSpan]::FromMinutes(10)
        $response = $client.GetAsync($url, [System.Net.Http.HttpCompletionOption]::ResponseHeadersRead).GetAwaiter().GetResult()
        if (-not $response.IsSuccessStatusCode) {
            throw "Download non riuscito (codice $($response.StatusCode))."
        }
        $total = [long]$response.Content.Headers.ContentLength
        $in    = $response.Content.ReadAsStreamAsync().GetAwaiter().GetResult()
        $out   = [System.IO.File]::Create($zip)
        $buf   = New-Object byte[] 81920
        $done  = 0
        $ultimo = 0
        while (($letto = $in.Read($buf, 0, $buf.Length)) -gt 0) {
            $out.Write($buf, 0, $letto)
            $done += $letto
            if ($total -gt 0) {
                $p = 15 + [int](75 * $done / $total)
                if ($p -ne $ultimo) {
                    $ultimo = $p
                    AggiornaAvanzamento $ui $p ("Scarico il componente di stampa... {0:N0} MB di {1:N0} MB" -f ($done/1MB), ($total/1MB))
                }
            }
        }
        $out.Close(); $in.Close(); $client.Dispose()

        AggiornaAvanzamento $ui 92 'Installo il componente...'
        if (Test-Path $NODE_DIR) { Remove-Item $NODE_DIR -Recurse -Force }
        New-Item -ItemType Directory -Path $NODE_DIR -Force | Out-Null

        $tmp = Join-Path $env:TEMP ('qo-node-' + [guid]::NewGuid().ToString('N'))
        Expand-Archive -LiteralPath $zip -DestinationPath $tmp -Force
        # Lo zip contiene una cartella node-vX-win-x64/
        $inner = Get-ChildItem -LiteralPath $tmp -Directory | Select-Object -First 1
        if (-not $inner) { throw 'Pacchetto di Node.js non valido.' }
        Copy-Item -Path (Join-Path $inner.FullName '*') -Destination $NODE_DIR -Recurse -Force
        Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
        Remove-Item $zip -Force -ErrorAction SilentlyContinue

        AggiornaAvanzamento $ui 100 'Fatto.'
        Start-Sleep -Milliseconds 400
    } finally {
        if ($ui) { $ui.Form.Close(); $ui.Form.Dispose() }
    }

    if (-not (NodeFunzionante $NODE_EXE)) {
        throw 'Il componente scaricato non funziona su questo PC.'
    }
    return $NODE_EXE
}

# ---------------------------------------------------------------- avvio
function CreaAvvioAutomatico {
    $vbs = Join-Path $TARGET 'bin\avvia.vbs'
    $runKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
    if (-not (Test-Path $runKey)) { New-Item -Path $runKey -Force | Out-Null }
    $comando = 'wscript.exe "' + $vbs + '"'
    Set-ItemProperty -Path $runKey -Name 'QOPrintBridge' -Value $comando -Force
}

function CreaScorciatoie {
    $desktop = [Environment]::GetFolderPath('Desktop')
    $ws = New-Object -ComObject WScript.Shell

    $avvio = $ws.CreateShortcut((Join-Path $desktop 'Quick Order - Stampa.lnk'))
    $avvio.TargetPath       = 'wscript.exe'
    $avvio.Arguments        = '"' + (Join-Path $TARGET 'bin\avvia.vbs') + '"'
    $avvio.WorkingDirectory = $TARGET
    $avvio.Description      = 'Avvia il ponte di stampa Quick Order'
    $avvio.IconLocation     = 'C:\Windows\System32\shell32.dll,27'
    $avvio.Save()

    $verifica = $ws.CreateShortcut((Join-Path $desktop 'Quick Order - Verifica stampanti.lnk'))
    $verifica.TargetPath       = 'powershell.exe'
    $verifica.Arguments        = '-NoProfile -ExecutionPolicy Bypass -File "' + (Join-Path $TARGET 'bin\verifica.ps1') + '"'
    $verifica.WorkingDirectory = $TARGET
    $verifica.Description      = 'Controlla che le stampanti rispondano'
    $verifica.IconLocation     = 'C:\Windows\System32\shell32.dll,21'
    $verifica.Save()
}

# ---------------------------------------------------------------- main
try {
    # 1. cartella e copia dei file
    if (-not (Test-Path $TARGET)) { New-Item -ItemType Directory -Path $TARGET -Force | Out-Null }
    foreach ($voce in @('bin', 'package.json', 'README.md', 'docs', 'LICENSE')) {
        $sorgente = Join-Path $SOURCE $voce
        if (Test-Path -LiteralPath $sorgente) {
            Copy-Item -LiteralPath $sorgente -Destination $TARGET -Recurse -Force
        }
    }

    # 2. Node: incluso nel ponte, gia' installato sul PC, oppure scaricato.
    $node = TrovaNode
    if (-not $node -and $NODE_ESTERNO) {
        Mostra ("Questo pacchetto usa il Node.js gia' installato sul PC, ma non l'ho trovato (serve la versione 18 o successiva).`n`n" +
                "1. Si aprira' il sito ufficiale Node.js.`n" +
                "2. Scarica la versione LTS per Windows e installala (Avanti, Avanti, Fine).`n" +
                "3. Torna qui e fai di nuovo doppio click su installa-windows.bat.`n`n" +
                "In alternativa puoi usare il pacchetto Windows con Node incluso.") 'Quick Order - Node.js necessario' 'Warning'
        Start-Process 'https://nodejs.org/it/download'
        exit 1
    }
    if (-not $node) {
        $node = ScaricaNodePortable
    }

    # 3. dati di collegamento
    $sito = Chiedi "Indirizzo del gestionale (es. https://natillabistrot.it)" 'https://' 'Quick Order - Collegamento al sito'
    if ([string]::IsNullOrWhiteSpace($sito) -or $sito -eq 'https://') { exit 0 }

    Mostra ("Ora serve il CODICE DI ACCOPPIAMENTO.`n`n" +
            "Nel gestionale apri:  Gestione > Stampanti > Ponti di stampa > Aggiungi ponte.`n`n" +
            "Compare un codice di 8 lettere: copialo e incollalo nella finestra successiva.`n" +
            "Il codice vale 15 minuti e solo per questo PC.") 'Quick Order - Codice di accoppiamento'

    $codice = Chiedi 'Incolla qui il codice di 8 lettere mostrato dal gestionale' '' 'Quick Order - Codice di accoppiamento'
    if ([string]::IsNullOrWhiteSpace($codice)) { exit 0 }
    $codice = $codice.Trim().ToUpper()

    # 4. accoppiamento
    $bin = Join-Path $TARGET 'bin\qo-print-bridge.js'
    $chiave = 'Ponte ' + $env:COMPUTERNAME
    $output = & $node $bin --pair --url $sito.TrimEnd('/') --code $codice --name $chiave 2>&1 | Out-String

    if ($LASTEXITCODE -ne 0) {
        $motivo = 'Accoppiamento non riuscito.'
        if ($output -match 'scaduto|non valido|invalid') {
            $motivo = "Il codice non e' valido oppure e' scaduto (vale 15 minuti)."
        }
        Mostra ($motivo + "`n`nDettaglio: " + $output.Trim()) 'Quick Order - Codice non valido' 'Error'
        exit 1
    }

    # 5. avvio automatico + icone
    CreaAvvioAutomatico
    CreaScorciatoie

    # 6. lo avvio subito, in background
    Start-Process -FilePath 'wscript.exe' -ArgumentList ('"' + (Join-Path $TARGET 'bin\avvia.vbs') + '"') -WindowStyle Hidden

    Mostra ("Fatto! Il ponte di stampa e' installato e ora e' attivo.`n`n" +
            "Si avviera' da solo a ogni accensione del PC.`n`n" +
            "Sul Desktop trovi:`n" +
            "  - Quick Order - Stampa   (riavvia il ponte)`n" +
            "  - Quick Order - Verifica stampanti   (controllo guidato)`n`n" +
            "Prossimo passo: aggiungi la stampante in`n" +
            "Gestione > Stampanti > Nuova stampante, scegliendo`n" +
            "Tipo: Ponte locale (USB/LAN).") 'Quick Order - Installazione completata'
}
catch {
    Mostra ("Si e' verificato un problema durante l'installazione.`n`n" + $_.Exception.Message +
            "`n`nSe Windows ha mostrato 'Windows ha protetto il PC', premi`n" +
            "'Ulteriori informazioni' e poi 'Esegui comunque'.`n`n" +
            "Se il problema si ripete, controlla la connessione a internet`n" +
            "e riprova.") 'Quick Order - Errore' 'Error'
    exit 1
}
