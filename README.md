# Studio Immens Quick Order — Print Bridge

Collega le stampanti termiche del locale al gestionale **Studio Immens Quick Order**.

```
Gestionale (WordPress)  <--HTTPS-->  questo ponte  --USB o LAN-->  stampante termica
```

## Cosa deve fare il cliente

**Windows:** scompattare lo ZIP e fare doppio click su `installa-windows.bat`.
Nient'altro. **Node.js è incluso nel pacchetto**: non va installato, non servono
permessi da amministratore, non si apre il prompt dei comandi.

**Linux / Raspberry:** `bash installa-linux.sh`. Se Node manca, lo installa.

## Cosa serve

- Windows 10/11 oppure Linux (anche Raspberry Pi)
- Una stampante termica ESC/POS, USB o di rete
- Il gestionale raggiungibile dal PC (anche in HTTPS)

Le stampanti **di rete** non hanno bisogno di questo ponte: si configurano
direttamente dal gestionale.

## Installazione

### Windows

1. Scarica lo ZIP della release.
2. Scompattalo dove vuoi (anche sul Desktop).
3. Doppio click su **`installa-windows.bat`**.
4. Inserisci indirizzo del sito e codice di accoppiamento.

Lo script crea le icone sul Desktop e imposta l'avvio automatico.

### Linux / Raspberry

```bash
tar -xzf qo-print-bridge-linux.tar.gz
cd qo-print-bridge
bash installa-linux.sh
```

## Comandi (per chi vuole usarli)

| Comando | Cosa fa |
|---|---|
| `--pair --url ... --code ...` | associa questo PC al gestionale |
| `--url ...` | avvia il ponte |
| `--discover` | elenca le stampanti viste da questo PC |
| `--forget` | cancella il token salvato |
| `--help` | aiuto |

## Dove si prende il codice di accoppiamento

**Gestione → Stampanti → Ponti di stampa → Aggiungi ponte**.
Dura 15 minuti ed è monouso.

## Documentazione

Guida passo-passo per collegare una stampante, con i casi reali
(USB su Windows, USB su Linux, termica di rete, problemi comuni):

👉 **[docs/GUIDA-STAMPANTI.md](docs/GUIDA-STAMPANTI.md)**

## Sicurezza

- Token univoco per ogni ponte, revocabile da Gestione → Stampanti.
- Il ponte risponde solo a richieste autenticate del vostro sito.
- Le stampe non passano da servizi esterni.

## Sviluppo

```bash
node --test test/          # test completi, senza stampante
node bin/qo-print-bridge.js --discover
```

Struttura:

- `bin/qo-print-bridge.js` — client, ciclo di polling, stampa (rete, device, CUPS)
- `bin/installa.ps1` — installazione Windows con finestre grafiche
- `bin/avvia.vbs` — avvio invisibile all'accensione
- `bin/verifica.ps1` — diagnostica guidata per il cliente
- `bin/raw-print.ps1` — invio RAW allo spooler Windows
- `bin/diagnostica.ps1` — verifica tecnica delle stampanti

## Licenza

GPL-2.0-or-later — Studio Immens. Il binario Node.js incluso è distribuito
sotto licenza MIT (vedi `node/LICENSE.Node.js`).
