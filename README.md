# Studio Immens Quick Order — Print Bridge

Collega le stampanti termiche del locale al gestionale **Studio Immens Quick Order**.

Gira su **Windows** e **Linux** (anche Raspberry Pi). Non ha dipendenze: usa solo Node.

```
Gestionale (WordPress)  <--HTTPS-->  questo ponte  --USB o LAN-->  stampante termica
```

## Cosa serve

- **Node.js 18** o superiore ([nodejs.org](https://nodejs.org))
- Il gestionale raggiungibile dal PC del locale (anche in HTTPS)
- Una stampante termica ESC/POS, USB o di rete

Il ponte non scarica nulla da internet: parla solo con il vostro sito.

## Installazione

### Windows

1. Installate Node da [nodejs.org](https://nodejs.org) (versione LTS).
2. Scaricate lo ZIP della release e scompattatelo.
3. Fate doppio click su **`installa-windows.bat`**.
4. Inserite indirizzo del sito e codice di accoppiamento.

### Linux / Raspberry

```bash
tar -xzf qo-print-bridge-linux.tar.gz
cd qo-print-bridge
bash installa-linux.sh
```

### A mano (se preferite)

```bash
node bin/qo-print-bridge.js --pair --url https://natillabistrot.it --code ABC12345
node bin/qo-print-bridge.js --url https://natillabistrot.it
```

Il primo comando associa il PC; il secondo avvia il ponte. Il token viene salvato in
`~/.qo-print-bridge.json` (solo leggibile dal vostro utente).

## Comandi

| Comando | Cosa fa |
|---|---|
| `--pair --url ... --code ...` | associa questo PC al gestionale |
| `--url ...` | avvia il ponte |
| `--discover` | elenca le stampanti viste da questo PC |
| `--forget` | cancella il token salvato |
| `--help` | aiuto |

## Dove si prende il codice di accoppiamento

Nel gestionale: **Gestione → Stampanti → Ponti di stampa → Aggiungi ponte**.
Il codice dura 15 minuti ed è monouso.

## Documentazione

La guida passo-passo per collegare una stampante, con i casi reali
(USB su Windows, USB su Linux, termica di rete, problemi comuni):

👉 **[docs/GUIDA-STAMPANTI.md](docs/GUIDA-STAMPANTI.md)**

## Sicurezza

- Il token è univoco per ogni ponte e si revoca da Gestione → Stampanti.
- Il ponte accetta solo comandi che arrivano dal vostro sito.
- Le stampe non passano da servizi esterni.

## Sviluppo

```bash
node --test test/          # test completi, senza stampante
node bin/qo-print-bridge.js --discover
```

## Licenza

GPL-2.0-or-later — Studio Immens.
