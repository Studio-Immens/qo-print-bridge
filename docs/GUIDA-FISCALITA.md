# La fiscalità, spiegata a chi sta al banco

Questa guida serve a chi gestisce un ristorante, non a chi programma. Spiega cosa fa oggi la
sezione **Fiscalità** di Quick Order, cosa bisogna preparare, e — soprattutto — cosa **non** fa
ancora, così nessuno si trova a scoprirlo davanti a un cliente o a un controllo.

> **Prima di tutto.** Questo software non è un registratore telematico e non trasmette nulla
> all'Agenzia delle Entrate al posto tuo. Prepara i **documenti commerciali** e il **file dei
> corrispettivi** da caricare a mano. Le decisioni fiscali vanno prese con il tuo commercialista:
> qui trovi gli strumenti, non un parere.

---

## 1. A cosa serve, in una frase

Chiude un conto, e il software registra da solo il documento commerciale con l'IVA giusta, così a
fine giornata hai un file pronto invece di ricostruire tutto a mano.

---

## 2. Cosa trovi nella sezione Fiscalità

La trovi in **Gestione → Sistema → Fiscalità**. Ha tre schede.

### Ristorante

I tuoi dati: ragione sociale, partita IVA, codice fiscale, sede, regime fiscale. Sono quelli che
finiscono sul documento, quindi prendili dalla visura o dal contratto — non a memoria.

Se un campo è sbagliato, il software te lo dice **accanto al campo**, in italiano, e non salva
niente finché non è a posto. Un'anagrafica a metà è peggio di un'anagrafica vuota.

### Uscita fiscale

Da dove escono i documenti. Resta accesa **una sola uscita alla volta**: due uscite sullo stesso
incasso produrrebbero due documenti, e quello non è un fastidio, è un illecito. Se provi ad
accenderne una seconda, il software te lo spiega e ti dice di spegnere la prima.

Oggi è disponibile **un solo canale**:

- **File XML** — il software prepara i documenti e tu (o il tuo commercialista, o chi ti assiste)
  carica il file sul portale. Non serve nessun dispositivo collegato.

Nella stessa scheda scegli anche **come** devono uscire i documenti:

| Modalità | Cosa succede |
|---|---|
| **Immediata** | alla chiusura del conto il documento parte subito |
| **Differita** | il documento va in coda e lo mandi tu quando vuoi |
| **Manuale** | niente parte da solo: emetti dal singolo ordine |

Il pulsante **Prova connessione** serve a controllare che la configurazione sia completa. Ti
risponde in chiaro, per esempio *"Manca la partita IVA del ristorante"*. Non serve la licenza Pro
per configurare: serve per **emettere**.

### Documenti

La coda, divisa in quattro gruppi:

- **Da trasmettere** — documenti pronti che aspettano l'invio
- **Da verificare** — casi in cui il registratore non ha risposto: **non** sono stati rimandati da
  soli, perché un secondo invio potrebbe emettere un secondo documento. Guardi lo scontrino e
  scegli: *"Verificato sul RT: emesso"* oppure *"Non emesso: rimetti in coda"*
- **Emessi** — i documenti che sono usciti, con il numero interno, chi ha caricato il file e quando
- **Esclusi ed errori** — documenti esclusi, in errore, o fermi a metà invio

In testa trovi **Scarica la bozza dei corrispettivi del giorno** e il campo per indicare **chi ha
caricato il file**. Puoi filtrare per giorno: serve quando il commercialista ti chiede "quelli di
martedì".

---

## 3. La procedura, dal primo giorno

1. **Compila l'anagrafica.** Senza partita IVA il software non produce nulla di valido.
2. **Scegli l'uscita.** Oggi: File XML.
3. **Scegli la modalità.** Se sei all'inizio, lascia **Manuale**: vedi cosa succede prima di
   automatizzare.
4. **Fai una prova.** Chiudi un conto di prova, guarda la scheda Documenti, scarica la bozza.
5. **Porta la bozza al commercialista.** Falla controllare **prima** di caricare qualsiasi cosa.
6. **Solo dopo**, passa alla modalità che preferisci.

---

## 4. Cosa il software NON fa (oggi)

Questa parte è importante quanto le altre. È scritta qui perché non deve essere una sorpresa.

- **Non è un registratore telematico.** Non ha l'accreditamento dell'Agenzia delle Entrate e non
  trasmette i corrispettivi. Prepara i file; l'invio lo fai tu dal portale.
- **La bozza XML non è ancora conforme allo schema ufficiale.** Tre campi (gli importi e il codice
  Natura per le aliquote a zero) vanno ancora sistemati contro lo schema 7.1. **Non caricarla**
  finché il tuo commercialista non l'ha approvata.
- **Il collegamento diretto al registratore è sperimentale e spento.** Esiste nel software per le
  prove tecniche, non è attivabile dalla normale configurazione, e non parla ancora il linguaggio
  dei modelli in commercio.
- **Lo storno non è gestito.** Se un documento è già uscito, il software non lo annulla: serve una
  nota di credito emessa dal registratore.
- **La scheda "Registro"** (storico e diagnostica) non c'è ancora e non viene mostrata.

Se ti serve una di queste cose **adesso**, parla con chi ti assiste prima di impostare il software
sulla fiscalità.

---

## 5. Domande che ci fanno sempre

**Devo pagare la licenza per configurarlo?**
No. L'anagrafica, la scelta dell'uscita e la modalità si compilano anche senza licenza. Serve la
licenza Pro per **emettere** i documenti.

**Cosa succede se la licenza scade?**
I documenti continuano a uscire per **30 giorni** dalla scadenza, con un avviso nella sezione. Poi
si fermano: restano in coda e non si perde nulla. Riprendono quando la licenza torna attiva. La
tolleranza vale per una licenza **scaduta**, non per un locale che non l'ha mai attivata.

**Se il registratore non risponde, perdo l'incasso?**
No. L'ordine si chiude lo stesso, il documento resta in coda e la sala continua a lavorare. Il
documento non si perde: o parte da solo, o lo trovi nella scheda Documenti con la spiegazione.

**Posso escludere un conto dalla fiscalità?**
Sì, ed è la cosa da fare quando ti accorgi di un errore in sala: dalla card in **Ordini Reparti**
c'è il badge fiscale con **Escludi**. Fallo **prima** che il documento parta. Dopo l'emissione non
si esclude più: serve una nota di credito.

**Chi può caricare il file sul portale?**
Chi vuoi: tu, un dipendente, il commercialista, un intermediario. Nella scheda Documenti scrivi il
nome di chi l'ha fatto, così resta tracciato. Non serve che quella persona abbia un accesso al
sito.

**Il file contiene tutti i documenti del giorno?**
Solo quelli emessi con l'uscita **File XML**. Se un giorno cambi canale, la bozza non li contiene.

---

## 6. Se qualcosa non torna

- Un campo rifiutato → il messaggio è accanto al campo e dice cosa correggere.
- Un documento "Da verificare" → **non** premere Riprova: guarda il registratore e riconcilia.
- Un documento "Escluso" per sbaglio → dalla card puoi riattivarlo prima che parta.
- Un errore che non capisci → annota ordine, data e il testo del messaggio, e chiama chi ti
  assiste. Il testo è scritto in italiano proprio perché tu possa riportarlo.
