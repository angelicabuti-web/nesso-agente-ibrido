# Nesso — progetto finale, agente ibrido

Nesso è il prototipo di una piattaforma fittizia di benessere per studenti universitari. La base attuale comprende React, Node, conversazione di prova, schede informative e diario con calendario e grafico. La conversazione attuale usa la Gemini API. È destinata soltanto a una dimostrazione con situazioni e personaggi inventati; non è un servizio di salute mentale per utenti reali.

**Stato del progetto:** il prototipo è disponibile in questo repository. Comprende il manuale aziendale `knowledge/manuale_nesso.txt`, il CSV sintetico `data/richieste_supporto_nesso.csv` (1.620 righe, di cui 20 duplicati intenzionali), la ricerca RAG e l'analisi pandas nella chat dell'**Area team**. Gemini sceglie uno o entrambi gli strumenti tramite function calling; l'analisi genera un grafico nel messaggio. La ricerca nel manuale, le domande sui ticket e una domanda che usa entrambi gli strumenti sono state verificate in locale. Le registrazioni del diario nel browser restano separate dal CSV dimostrativo.

Scenario aziendale: il team che gestisce Nesso deve rispondere rapidamente a domande su procedure e servizi e analizzare l'andamento delle richieste di supporto senza utilizzare dati di persone reali. L'agente usa una sola chat per interrogare documenti testuali o dati strutturati in base alla domanda. Le altre sezioni mostrano il prodotto che il team gestisce.

Il dataset è stato creato dal [generatore riproducibile](data_agents/genera_dati_demo.py) con la libreria standard Python. Per rigenerarlo dalla radice del progetto: `python -m data_agents.genera_dati_demo`. Comprende date non valide o in formati diversi, valori mancanti, etichette incoerenti, tempi fuori scala e duplicati per verificare la pulizia dei dati. Il manuale descrive campi e regole di analisi. I campus e i ticket sono inventati: non inferire informazioni sulla salute mentale di nessuno da queste righe.

## Avvio su Windows, macOS e Linux

Richiede Node.js 18+, npm e Python 3.9+. Apri il terminale nella **radice del repository clonato** (dove si trova `package.json`). Se le porte 8787 o 8000 sono già occupate, cambia `PORT` e `CHROMA_URL` nel file `.env` o ferma il processo precedente.

1. Installa le dipendenze: `npm install`. Su PowerShell, se la policy locale blocca `npm`, usa `npm.cmd install`.
2. Copia `.env.example` in `.env`, inserisci la tua chiave dopo `GEMINI_API_KEY=` e conserva il file solo sul tuo computer. `PORT`, `CHROMA_URL`, `CHROMA_COLLECTION` e `NESSO_PYTHON` sono configurabili. `.gitignore` esclude `.env`.
3. Prepara Python:
   - Windows PowerShell: `py -m venv .venv` poi `.\.venv\Scripts\python.exe -m pip install chromadb==1.5.9 -r data_agents/requirements.txt`.
   - macOS/Linux: `python3 -m venv .venv` poi `./.venv/bin/python -m pip install chromadb==1.5.9 -r data_agents/requirements.txt`.
4. Avvia ChromaDB, API Node e Vite insieme con `npm run dev:all` (o `npm.cmd run dev:all` su PowerShell). Apri l'indirizzo mostrato da Vite. Ferma tutto con `Ctrl+C`.
5. **Al primo avvio, mentre `dev:all` è attivo**, apri un secondo terminale nella radice e lancia `npm run index:knowledge`. Ripeti l'indicizzazione solo dopo una modifica del manuale o la cancellazione di `chroma_data/`.

Su Windows x64, la CLI Chroma del pacchetto npm può dare “Only ARM64 is supported”: `dev:all` avvia quella dell'ambiente Python. La chiave Gemini rimane sul server; Vite inoltra `/api` alla porta indicata in `.env`. Per le verifiche locali: `npm run build` e `npm test`.

## Architettura

```mermaid
flowchart TD
  A["React e Vite nel browser"] <--> B["API e orchestrazione in server/"]
  B <--> C["Gemini con function calling"]
  B <--> D["RAG: embedding e ChromaDB"]
  B <--> E["Agente dati in data_agents/"]
  E --> F["CSV sintetico in data/"]
```

Il diagramma mostra il percorso delle domande nell'Area team. La conversazione personale usa la stessa API e una generazione progressiva; il diario è salvato soltanto nel browser.

## Esempi della demo

Le immagini sono tratte dalla presentazione del prototipo: [risposta con fonti RAG](docs/risposta-rag.jpg) e [analisi del CSV con grafico](docs/analisi-ticket.jpg). Sono esempi con dati inventati; il risultato di una nuova richiesta può variare in base al modello e alla quota disponibile.

## Ricerca nel manuale con ChromaDB

ChromaDB conserva l'indice in `chroma_data/` (escluso da Git). L'indicizzazione richiede connessione, chiave Gemini e quota per `gemini-embedding-001`. In caso di porta diversa, usa `CHROMA_URL` nel file `.env`, per esempio `http://localhost:8001`; `dev:all` avvia ChromaDB sulla stessa porta. La raccolta si configura con `CHROMA_COLLECTION`.

## Agente dati: analisi del CSV e grafico

Il codice dell'agente si trova in [`data_agents/`](data_agents/). L'Area team in `server/` registra lo strumento `analyze_tickets` e passa la richiesta all'agente; `src/` visualizza il risultato ricevuto. Il dataset dimostrativo resta in [`data/`](data/).

| File in `data_agents/` | Responsabilità |
| --- | --- |
| [`tool.js`](data_agents/tool.js) | Definisce lo strumento e prepara i dati da restituire al modello e alla chat. |
| [`client.js`](data_agents/client.js), [`worker.py`](data_agents/worker.py) | Gestiscono il processo Python e lo scambio di richieste e risultati JSON. |
| [`analysis.py`](data_agents/analysis.py), [`charts.py`](data_agents/charts.py) | Puliscono e aggregano il CSV, riusano i risultati e generano il grafico. |

La funzione `analyze_tickets` invia parametri controllati a un processo Python persistente: pandas legge il CSV, rimuove i 20 duplicati, interpreta date ISO e italiane, normalizza alcune etichette ed esclude date impossibili e tempi negativi/fuori scala secondo `[DOC-08]`. I dati puliti e i risultati sono riusati in memoria finché il CSV non cambia. Matplotlib produce un grafico PNG, visualizzato sotto la risposta con periodo, metrica, righe valide e dettagli sulla pulizia. Il codice del modello non viene eseguito come Python o SQL. Il grafico non usa alcun dato del diario personale.

Prova nell'Area team: **«Quali aree del prodotto generano più ticket?»** e **«Qual è il tempo medio di prima risposta per mese?»**. Per una domanda mista, prova **«Qual è la regola per le risposte entro 48 ore e qual è il tempo medio di prima risposta per mese?»**. Il modello può chiamare sia RAG sia il modulo dati, citando le sezioni del manuale e mostrando il grafico. Per una verifica senza Gemini, dalla radice del progetto:

```powershell
'{"metric":"count","dimension":"area"}' | .\.venv\Scripts\python.exe -X utf8 -m data_agents.worker
```

Questo comando stampa JSON e un'immagine codificata in base64: è normale che l'output sia lungo.

Apri **Area team** dal pulsante in alto nella home. La cronologia del team è separata dalla conversazione personale e resta nella stessa scheda dopo un ricaricamento grazie a `sessionStorage`. Gemini sceglie `search_manual`, `analyze_tickets` o entrambe, può ripetere una ricerca fino a tre cicli e le chiamate indipendenti partono in parallelo. Le citazioni `[DOC-XX]` sono cliccabili e aprono la sezione consultata; il grafico contiene risultati calcolati. Per il manuale: “Quali dati del diario restano nel browser?”.

Su macOS/Linux, per la verifica diretta del CSV usa `echo '{"metric":"count","dimension":"area"}' | ./.venv/bin/python -X utf8 -m data_agents.worker`. Per verificare le funzioni e gli errori senza Gemini: `npm test`. Dopo aver preparato `.venv`, esegui `npm run test:data` per provare il collegamento Node → Python con il CSV reale della demo, sempre senza chiave API.

L'indicizzazione richiede la chiave Gemini in `.env`, una connessione e una quota disponibile per `gemini-embedding-001`. Se l'account non dispone della quota, lo script mostra l'errore e potremo adattare il metodo di embedding. Documentazione: [ChromaDB locale](https://docs.trychroma.com/docs/cli/run), [client JavaScript](https://docs.trychroma.com/reference/typescript/client), [Gemini embedding](https://ai.google.dev/api/embeddings).

## Limiti della demo

- Il piano gratuito di Gemini può utilizzare input e output per migliorare i prodotti Google. Usa **solo frasi inventate**, anche nelle prove del professore. La disponibilità e le quote del piano gratuito dipendono dal progetto e dal modello in Google AI Studio.
- La chat personale resta nella memoria della pagina e scompare al ricaricamento. La chat del team resta nella sessione della scheda e si perde quando la scheda o la sessione del browser termina; i grafici possono occupare spazio nello storage. I messaggi della chat vengono comunque inviati a Google per generare risposte; l'azzeramento della pagina non cancella dati gestiti dal fornitore.
- Le registrazioni del diario sono salvate nel browser del dispositivo e restano dopo il ricaricamento. Non vengono inviate alla chat IA. Si possono eliminare singolarmente o tutte dall'interfaccia. Il salvataggio locale non è cifrato né adatto a informazioni personali reali, soprattutto su un dispositivo condiviso. Cancellare i dati del browser può rimuovere il diario.
- La chat segue istruzioni sul tono e sui limiti, e l'API applica i propri filtri, ma non è un sistema clinico o un rilevatore affidabile di situazioni di emergenza. Il percorso **Ho bisogno di aiuto da una persona** è sempre raggiungibile dalla chat e dal fondo delle pagine: indica il 112 per le emergenze in Italia, Telefono Amico Italia per l'ascolto non urgente, il 1522 per violenza e stalking, e il medico di base o il Centro di Salute Mentale territoriale per un confronto professionale. Le fonti sono cliccabili. I numeri valgono solo per chi si trova in Italia. Non rileva automaticamente le crisi, non mette in contatto con psicologi e non fornisce assistenza. Verificare i riferimenti prima di un eventuale uso pubblico. Non utilizzare il prototipo per diagnosi, terapie o crisi reali.
- Le schede informative espongono 19 voci, ciascuna organizzata in mente, corpo, cervello e quando cercare un confronto, con fonti consultabili e termini spiegati. Richiedono una revisione professionale prima di un uso reale.

## Colori

- Blu `#1F6FA6`: conversazione.
- Viola `#74658F`: sezione informativa.
- Verde `#648D82`: diario e calendario.
- Bianco freddo `#F2F6F8`, blu inchiostro `#18384C`, perla `#DDE4E6`.
