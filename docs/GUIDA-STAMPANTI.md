# Collegare una stampante a Quick Order

Guida pratica per far uscire le comande su una stampante termica.
Scritta per chi gestisce il locale, non per programmatori.

---

## Prima di tutto: quale stampante avete?

Ci sono tre casi. Trovate il vostro e seguite quella sezione.

| Caso | Come si riconosce | Difficoltà |
|---|---|---|
| **A. Termica di rete** (Ethernet) | ha una presa LAN, un IP, sta nella rete del locale | ⭐ la più semplice |
| **B. Termica USB su un PC** | si collega con il cavo USB al PC della cassa | ⭐⭐ serve il ponte |
| **C. Termica Bluetooth** | si collega dal telefono | ⭐⭐⭐ solo da app dedicata |

> **Consiglio pratico.** Se dovete comprare una stampante, prendetela **di rete**:
> si configura una volta e non dipende da nessun PC acceso. Le USB costringono il
> PC della cassa a restare sempre acceso.

---

## Caso A — Termica di rete (consigliato)

La stampante stampa da sola: non serve installare niente sul PC.

### 1. Trovate l'indirizzo IP della stampante

Accendete la stampante e collegate il cavo di rete. Per conoscere l'IP:

- **Modo semplice:** tenete premuto il tasto **FEED** mentre accendete. La
  stampante stampa una pagina di autotest con `IP Address: 192.168.x.x`.
- **Altri modi:** cercate la stampante nell'app del router, oppure nel foglio
  illustrativo del modello.

Scrivete l'indirizzo: vi servirà tra poco.

### 2. Verificate che il PC la raggiunga

Aprire il terminale (Prompt dei comandi su Windows) e digitare:

```
ping 192.168.1.50
```

Sostituite l'indirizzo con il vostro. Se risponde, siete a posto.

### 3. Aggiungetela nel gestionale

**Gestione → Stampanti → Nuova stampante**

| Campo | Cosa mettere |
|---|---|
| **Nome** | qualcosa di riconoscibile: `Termica cucina` |
| **Tipo** | `Rete ESC/POS` |
| **Reparto** | il reparto che quella stampante serve: `Cucina`, `Bar`… |
| **Host / IP / Device** | l'indirizzo IP trovato al punto 1 |
| **Porta** | `9100` (è lo standard; se non funziona provate `9100`, poi `9101`) |
| **Attiva** | spuntato |

Salvate, poi premete **Test** accanto alla stampante: deve uscire un biglietto
di prova. Se esce, avete finito.

### 4. Dite al sistema quale reparto stampa dove

Il reparto lo avete già scelto al punto 3. Ogni comanda andrà alla stampante
del reparto giusto: una comanda del Bar andrà alla stampante del Bar.

**Fatto.** Da qui in avanti, ogni ordine confermato si stampa da solo.

---

## Caso B — Termica USB su un PC

Il browser di un sito web **non può** parlare con una porta USB: serve un
piccolo programma sul PC, il **ponte**. Gira in background e inoltra le
comande alla stampante.

Cosa serve: il PC della cassa deve restare acceso quando volete stampare.

### 1. Installate Node.js

Andate su [nodejs.org](https://nodejs.org) e scaricate la versione **LTS**
(la prima che trovate). Installate con le opzioni predefinite.

Per controllare che sia andata: aprite il Prompt dei comandi e digitate
`node -v`. Deve rispondere `v18.x` o superiore.

### 2. Installate la stampante in Windows

Collegate la termica via USB e accendetela. Windows la riconosce da sola.
Se non compare:

1. **Impostazioni → Bluetooth e dispositivi → Stampanti e scanner**
2. **Aggiungi stampante**
3. Scegliete la vostra termica dall'elenco

Annotate **il nome esatto** con cui compare (es. `EPSON TM-T20III`): servirà.

### 3. Scaricate il ponte

Scaricate lo ZIP della release dal repository e scompattatelo dove volete
(va bene anche sul Desktop).

### 4. Fate partire l'installazione

Doppio click su **`installa-windows.bat`**.

Vi chiederà due cose:

1. **Indirizzo del sito** → `https://natillabistrot.it`
2. **Codice di accoppiamento** → vedi punto 5

### 5. Generate il codice nel gestionale

**Gestione → Stampanti → Ponti di stampa**

Scrivete un nome (`Cassa sala`) e premete **Aggiungi ponte**.
Compare un codice di 8 lettere: copiatelo subito, dura **15 minuti** e vale
per **un solo** PC.

### 6. Collegate la stampante al ponte

Tornate in **Gestione → Stampanti → Nuova stampante**:

| Campo | Cosa mettere |
|---|---|
| **Nome** | `Termica cassa` |
| **Tipo** | `Ponte locale (USB/LAN)` |
| **Reparto** | il reparto servito |
| **Ponte** | scegliete il ponte creato al punto 5 (`Cassa sala`) |
| **Connessione** | `USB` |
| **Host / IP / Device** | **il nome esatto della stampante in Windows** |

Salvate. In **Ponti di stampa** comparirà **Stampanti scoperte** con un
collegamento *Aggiungi come stampante*: potete usare quello invece di
scrivere il nome a mano.

### 7. Avviate il ponte

Il programma di installazione vi ha già accoppiato il PC. Ora serve avviarlo:

```
node "%LOCALAPPDATA%\QOPrintBridge\bin\qo-print-bridge.js" --url https://natillabistrot.it
```

Deve comparire:

```
[..] Ponte avviato (v1.0.0) verso https://natillabistrot.it
[..] Intervallo di polling: 2500 ms
```

Lasciate la finestra aperta. In **Gestione → Stampanti** il ponte deve
risultare **online**.

Ora premete **Test**: deve uscire il biglietto.

### 8. Fatelo partire da solo (consigliato)

Aprire quella finestra a mano ogni mattina è scomodo. Create un'attività
automatica:

1. **Menu Start → "Utilità di pianificazione"**
2. **Crea attività di base**
3. Nome: `Quick Order Print Bridge`
4. Trigger: **All'avvio del computer**
5. Azione: **Avvia programma**
   - Programma: il percorso di `node.exe` (di solito `C:\Program Files\nodejs\node.exe`)
   - Argomenti: `"C:\Users\VOSTRO_NOME\AppData\Local\QOPrintBridge\bin\qo-print-bridge.js" --url https://natillabistrot.it`
   - *Avvia in*: `C:\Users\VOSTRO_NOME\AppData\Local\QOPrintBridge`
6. Spuntate **Esegui anche se l'utente non ha effettuato l'accesso**
7. Salvate

### Se la stampa non esce

Aprire il Prompt dei comandi nella cartella del ponte e lanciare:

```
powershell -ExecutionPolicy Bypass -File bin\diagnostica.ps1
```

Elenca le stampanti e verifica che siano raggiungibili. Poi:

```
node bin\qo-print-bridge.js --discover
```

Deve elencare la vostra termica. Se non c'è, Windows non l'ha installata.

---

## Caso B-bis — Termica USB su Linux / Raspberry

### 1. Installate Node

```bash
sudo apt update && sudo apt install -y nodejs
node -v   # serve 18 o superiore
```

Se la versione è vecchia, usate [nvm](https://github.com/nvm-sh/nvm) oppure
il repository ufficiale di Node.

### 2. Collegate la stampante e trovate il device

```bash
ls /dev/usb/lp*
```

Dovete vedere qualcosa come `/dev/usb/lp0`. Se non c'è:

```bash
lsusb                       # la stampante compare?
sudo usermod -a -G lp $USER # datevi i permessi sul gruppo stampanti
```

Poi **uscite e rientrate** nel sistema (o riavviate), altrimenti i permessi
non si applicano.

Per verificare che scriva:

```bash
echo -e "Prova\n\n\n" | sudo tee /dev/usb/lp0
```

### 3. Installate il ponte

```bash
tar -xzf qo-print-bridge-linux.tar.gz
cd qo-print-bridge
bash installa-linux.sh
```

Vi chiede indirizzo e codice di accoppiamento (come al punto 5 del caso B).

### 4. Aggiungete la stampante nel gestionale

Come nel caso B, punto 6, ma con **Host / IP / Device** = `/dev/usb/lp0`.

### 5. Avviate il ponte

```bash
~/.local/bin/qo-print-bridge --url https://natillabistrot.it
```

### 6. Servizio automatico

```bash
mkdir -p ~/.config/systemd/user
cat > ~/.config/systemd/user/qo-print-bridge.service <<'EOF'
[Unit]
Description=Quick Order Print Bridge
After=network-online.target

[Service]
ExecStart=%h/.local/bin/qo-print-bridge --url https://natillabistrot.it
Restart=always
RestartSec=10

[Install]
WantedBy=default.target
EOF

systemctl --user daemon-reload
systemctl --user enable --now qo-print-bridge
systemctl --user status qo-print-bridge
```

### Con CUPS (alternativa al device)

Se preferite passare da CUPS invece che dal device:

```bash
lpstat -p          # elenca le code
```

E nel gestionale mettete come **Host / IP / Device** il **nome della coda**.

---

## Caso C — Termica Bluetooth

Onestamente: **sconsigliato** per la cassa.

Un sito web non può usare il Bluetooth. Servirebbe un'app nativa con i
permessi Bluetooth, quindi un progetto separato. Se avete già una stampante
Bluetooth, la strada più semplice è:

1. collegarla a un PC via USB (quasi tutti i modelli Bluetooth hanno anche USB)
2. usare il caso B

---

## Come sapere se funziona

Tre controlli, in ordine:

**1. Il ponte è online?**
Gestione → Stampanti → Ponti di stampa → la colonna **Stato** deve dire `online`.
Se dice `offline`, il programma sul PC non sta girando.

**2. La stampante è attiva?**
Gestione → Stampanti → la colonna **Attiva** deve essere spuntata.

**3. Arrivano i lavori?**
Gestione → Stampanti → scheda **Coda**: qui vedete ogni singola stampa con
lo stato (`pending`, `printed`, `failed`) e l'eventuale errore.
Se è `failed`, leggete la colonna **Errore**: dice cosa non ha funzionato.

---

## I reparti: chi stampa cosa

Ogni prodotto ha un **reparto** (Bar, Cucina…). Quando arriva un ordine con
prodotti di reparti diversi, partono **comande separate**: il caffè va alla
stampante del bar, la pizza a quella della cucina.

Assegnate il reparto a ogni prodotto da **Gestione → Prodotti**, e la
stampante al reparto da **Gestione → Stampanti**.

Se un reparto non ha stampante, la comanda non esce da sola: potete però
stamparla a mano da **Ordini Reparti**, con il pulsante **Stampa comanda**
(scegliendo la stampante al momento).

---

## Problemi frequenti

| Sintomo | Causa | Rimedio |
|---|---|---|
| Il Test non stampa nulla | IP o porta sbagliati | ricontrollate l'autotest della stampante |
| Funziona il ping ma non stampa | porta diversa da 9100 | provate 9101, oppure leggete il manuale |
| Il ponte dice `offline` | il programma è chiuso | riavviatelo, o create il servizio automatico |
| Sulla coda vedo `failed` | dettaglio nella colonna Errore | spesso è la stampante spenta o il nome sbagliato |
| Esce `&nbsp;` o simboli strani | codepage della termica | impostate la termica su `CP858` o `CP437` |
| Taglia il testo a metà | larghezza carta | in Stampanti scegliete 58 mm o 80 mm come la vostra |
| Non esce niente su USB Windows | permessi o nome errato | `powershell -File bin\diagnostica.ps1` |
| Il codice di accoppiamento "non è valido" | scaduto (15 min) o già usato | generatene un altro |

---

## Domande rapide

**Devo tenere acceso il PC?**
Solo per le stampanti USB. Con una termica di rete no.

**Posso avere più stampanti?**
Sì, quante volete, una per reparto. Anche più ponti su PC diversi.

**Se il sito va giù, le comande si perdono?**
No. Restano in coda e vengono stampate quando il ponte torna a rispondere.

**Le comande passano da internet?**
Passano solo dal vostro sito, in HTTPS. Nessun servizio esterno.

**Ho cambiato PC. Devo rifare tutto?**
Rifate l'accoppiamento (punto 5) sul nuovo PC e revocate il vecchio ponte
da Gestione → Stampanti → Ponti di stampa.
