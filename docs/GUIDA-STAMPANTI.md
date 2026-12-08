# Collegare una stampante a Quick Order

Guida pratica per far uscire le comande su una stampante termica.
Scritta per chi gestisce il locale: **niente comandi da digitare**.

> **Documenti fiscali?** Questa guida parla di comande. Per la parte fiscale (documento
> commerciale, file dei corrispettivi, chi carica il file) c'è l'altra guida:
> [`GUIDA-FISCALITA.md`](GUIDA-FISCALITA.md). Oggi il canale fiscale diretto verso il
> registratore è **sperimentale e spento**: il percorso normale è il file XML.

---

## Prima di tutto: quale stampante avete?

| Caso | Come si riconosce | Difficoltà |
|---|---|---|
| **A. Termica di rete** (Ethernet) | ha una presa LAN, un IP, sta nella rete del locale | ⭐ la più semplice |
| **B. Termica USB su un PC** | si collega con il cavo USB al PC della cassa | ⭐⭐ serve un piccolo programma |
| **C. Termica Bluetooth** | si collega dal telefono | ⭐⭐⭐ solo da app dedicata |

> **Consiglio pratico.** Se dovete comprare una stampante, prendetela **di rete**:
> si configura una volta e non dipende da nessun PC acceso. Le USB costringono il
> PC della cassa a restare sempre acceso.

---

## Caso A — Termica di rete (consigliato)

La stampante stampa da sola: **non serve installare niente**, né sul PC né sul sito.

### 1. Trovate l'indirizzo IP della stampante

Accendete la stampante e collegate il cavo di rete. Per conoscere l'IP:

- **Modo semplice:** tenete premuto il tasto **FEED** mentre accendete. La
  stampante stampa una pagina di autotest con `IP Address: 192.168.x.x`.
- **Altri modi:** cercatela nell'app del router, oppure nel foglio illustrativo.

Scrivete l'indirizzo: vi serve tra poco.

### 2. Aggiungetela nel gestionale

**Gestione → Stampanti → Nuova stampante**

| Campo | Cosa mettere |
|---|---|
| **Nome** | qualcosa di riconoscibile: `Termica cucina` |
| **Tipo** | `Rete ESC/POS` |
| **Reparto** | quello che serve quella stampante: `Cucina`, `Bar`… |
| **Host / IP / Device** | l'indirizzo IP trovato al punto 1 |
| **Porta** | `9100` (standard; se non funziona provate `9101`) |
| **Attiva** | spuntato |

Salvate, poi premete **Test** accanto alla stampante: deve uscire un biglietto.
Se esce, avete finito.

**Fatto.** Ogni ordine confermato si stampa da solo.

---

## Caso B — Termica USB su un PC Windows

Il browser di un sito web **non può** parlare con una porta USB: serve un
piccolo programma sul PC, il **ponte**. Gira in background e inoltra le comande
alla stampante.

> **Cosa serve al cliente:** solo il PC acceso. **Non** deve aprire il prompt
> dei comandi e non servono permessi da amministratore. Il pacchetto normale
> include Node.js; chi preferisce può usare la variante che sfrutta il Node.js
> già installato sul PC.

### 1. Collegate la stampante e accendetela

Windows la riconosce da sola. Se non compare:

1. **Impostazioni → Bluetooth e dispositivi → Stampanti e scanner**
2. **Aggiungi stampante**
3. Scegliete la vostra termica dall'elenco

Annotate **il nome esatto** con cui compare (es. `EPSON TM-T20III`).

### 2. Scaricate il ponte

Nel gestionale: **Gestione → Stampanti → Ponti di stampa → Windows**.

Oppure direttamente: [release del ponte](https://github.com/Studio-Immens/qo-print-bridge/releases/latest)

Ci sono due pacchetti Windows:

- **`qo-print-bridge-windows.zip`** → Node.js già incluso, non serve installare nulla.
- **`qo-print-bridge-windows-node.zip`** → usa il Node.js già presente sul PC.
  Se manca, l'installer apre [nodejs.org/it/download](https://nodejs.org/it/download):
  scaricate la versione **LTS**, installatela con Avanti/Avanti/Fine e riprovate.

### Se Windows blocca il download o l'installazione

Windows può mostrare **“Windows ha protetto il PC”** o il browser può dire che
il file “non è comune”. Non significa che ci sia un virus: è un pacchetto nuovo
scaricato da internet.

1. Nel browser scegliete **Mantieni / Conserva**.
2. Se l'avviso compare al doppio click: **Ulteriori informazioni → Esegui comunque**.
3. Se lo ZIP resta bloccato: tasto destro sullo ZIP → **Proprietà** → spuntate
   **Sblocca** → OK, poi scompattate di nuovo.

Le stesse istruzioni sono nel file **`ISTRUZIONI-WINDOWS.txt`** dentro lo ZIP.
La versione senza Node contiene solo script e non ha eseguibili da sbloccare.

### 3. Scompattate lo ZIP dove volete

Va bene anche sul Desktop. Dentro trovate:

```
qo-print-bridge/
  installa-windows.bat        ← questo
  ISTRUZIONI-WINDOWS.txt
  bin/
  node/                       ← solo nel pacchetto con Node incluso
  docs/
```

### 4. Doppio click su `installa-windows.bat`

Compare una finestra "Quick Order - Installazione". Fa tutto da sola:

- prepara il programma di stampa (nella versione completa lo scarica se manca;
  nella versione “node” usa il Node.js già installato)
- copia i file
- **vi chiede l'indirizzo del sito** → `https://natillabistrot.it`
- **vi chiede il codice** (vedi punto 5)
- crea le icone sul Desktop
- imposta l'avvio automatico a ogni accensione
- avvia subito il ponte

Alla fine compare **"Installazione completata"**.

### 5. Dove prendo il codice?

**Gestione → Stampanti → Ponti di stampa**

Scrivete un nome (`Cassa sala`) e premete **Aggiungi ponte**. Compare un
codice di 8 lettere: incollatelo nella finestra dell'installazione.
Dura **15 minuti** e vale per **un solo** PC.

> Se il codice è scaduto l'installazione ve lo dice chiaramente e potete
> rifarla: bastano 30 secondi.

### 6. Dite al gestionale quale stampante usare

**Gestione → Stampanti → Nuova stampante**

| Campo | Cosa mettere |
|---|---|
| **Nome** | `Termica cassa` |
| **Tipo** | `Ponte locale (USB/LAN)` |
| **Reparto** | il reparto servito |
| **Ponte** | il ponte creato al punto 5 (`Cassa sala`) |
| **Connessione** | `USB` |
| **Host / IP / Device** | **il nome esatto della stampante in Windows** |

Salvate. In **Ponti di stampa** trovate anche **Stampanti scoperte** con il
collegamento *Aggiungi come stampante*: potete usare quello invece di scrivere
il nome a mano.

Premete **Test**: deve uscire il biglietto.

### Fatto. Cosa succede da qui in poi

- Il ponte parte **da solo** a ogni accensione del PC.
- Sul Desktop ci sono due icone:
  - **Quick Order - Stampa** → riavvia il ponte se serve
  - **Quick Order - Verifica stampanti** → controllo guidato, senza comandi
- Se qualcosa non funziona, aprite **Quick Order - Verifica stampanti**:
  vi dice in italiano cosa non va (ponte spento, stampante non installata,
  ultime attività).

### Se la stampa non esce

1. Doppio click su **Quick Order - Verifica stampanti** sul Desktop
2. Leggete il messaggio
3. Nel gestionale aprite **Gestione → Stampanti → scheda Coda**: la colonna
   **Errore** dice cosa non ha funzionato (stampante spenta, nome sbagliato…)

---

## Caso B-bis — Termica USB su Linux / Raspberry

Un solo comando, che installa anche Node se manca:

```bash
bash installa-linux.sh
```

Chiede indirizzo e codice, installa il servizio e lo avvia. Poi aggiungete la
stampante come nel caso B, punto 6, con **Host / IP / Device** = `/dev/usb/lp0`.

Verifica e registro:

```bash
systemctl --user status qo-print-bridge
journalctl --user -u qo-print-bridge -f
```

Se il device non compare: `ls /dev/usb/lp*`. Se non c'è nulla, l'utente deve
essere nel gruppo `lp` (lo script lo fa, ma serve uscire e rientrare).

---

## Caso C — Termica Bluetooth

Onestamente: **sconsigliato** per la cassa.

Un sito web non può usare il Bluetooth. Quasi tutte le termiche Bluetooth hanno
anche la porta USB: collegatele via USB e usate il caso B.

---

## I reparti: chi stampa cosa

Ogni prodotto ha un **reparto** (Bar, Cucina…). Quando arriva un ordine con
prodotti di reparti diversi, partono **comande separate**: il caffè va alla
stampante del bar, la pizza a quella della cucina.

Assegnate il reparto ai prodotti da **Gestione → Prodotti**, e la stampante al
reparto da **Gestione → Stampanti**.

Se un reparto non ha stampante, la comanda non esce da sola: potete stamparla
a mano da **Ordini Reparti**, con il pulsante **Stampa comanda**.

---

## Problemi frequenti

| Sintomo | Causa | Rimedio |
|---|---|---|
| Il Test non stampa nulla | IP o porta sbagliati | ricontrollate l'autotest della stampante |
| Funziona il ping ma non stampa | porta diversa da 9100 | provate 9101 |
| Il ponte dice `offline` | il programma è chiuso | icona **Quick Order - Stampa** |
| Sulla coda vedo `failed` | dettaglio nella colonna Errore | spesso stampante spenta o nome errato |
| Esce `&nbsp;` o simboli strani | codepage della termica | impostate la termica su `CP858` o `CP437` |
| Taglia il testo a metà | larghezza carta | in Stampanti scegliete 58 o 80 mm come la vostra |
| Non esce niente su USB Windows | nome stampante errato | **Quick Order - Verifica stampanti** vi elenca i nomi esatti |
| Il codice è "non valido" | scaduto (15 min) o già usato | generatene un altro e rifate l'installazione |
| "Questa stampante non accetta dati RAW" | non è una ESC/POS | servono stampanti termiche, non ufficio o PDF |
| Windows dice "Windows ha protetto il PC" | file scaricato da internet | **Ulteriori informazioni → Esegui comunque** |
| Il browser blocca lo ZIP | reputazione del file nuova | scegliete **Mantieni**; se serve, Proprietà → **Sblocca** |
| "Node.js non trovato" (pacchetto `-node`) | Node non installato | installate la LTS da nodejs.org e riprovate |

---

## Domande rapide

**Devo tenere acceso il PC?**
Solo per le stampanti USB. Con una termica di rete no.

**Devo installare qualcosa?**
Con `qo-print-bridge-windows.zip` no: contiene già tutto, Node compreso.
Con `qo-print-bridge-windows-node.zip` serve Node.js 18+ (una volta sola,
dal sito ufficiale nodejs.org).

**Servono permessi da amministratore?**
No.

**Posso avere più stampanti?**
Sì, quante volete, una per reparto. Anche più ponti su PC diversi.

**Se il sito va giù, le comande si perdono?**
No. Restano in coda e vengono stampate quando il ponte torna a rispondere.

**Le comande passano da internet?**
Passano solo dal vostro sito, in HTTPS. Nessun servizio esterno.

**Ho cambiato PC. Devo rifare tutto?**
Rifate l'installazione sul nuovo PC e revocate il vecchio ponte da
Gestione → Stampanti → Ponti di stampa.
