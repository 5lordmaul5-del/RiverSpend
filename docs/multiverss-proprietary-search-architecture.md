# RiverSSearch — architettura del motore di ricerca proprietario RiverSpend

## Obiettivo

Realizzare un motore di ricerca web sviluppato e controllato da RiverSpend. RiverSSearch deve interrogare il proprio indice e non inoltrare le ricerche a DuckDuckGo, Google, Bing o altri motori come fonte dei risultati.

Questa architettura è un piano tecnico: non dichiara che il crawler, l'indice o il servizio siano già operativi.

## Proprietà e dipendenze

RiverSpend mantiene il controllo sul codice originale sviluppato per il progetto, sul marchio RiverSSearch, sulle regole di crawling, sullo schema dell'indice, sul ranking, sull'interfaccia e sui dati raccolti legittimamente.

Il progetto può utilizzare componenti open source solo dopo averne verificato licenza e obblighi. L'uso di librerie open source non trasferisce a RiverSpend la proprietà esclusiva di quelle librerie. Hosting, rete e hardware possono inizialmente essere forniti da infrastrutture esterne: questo non deve trasformare un motore di ricerca esterno nel fornitore dei risultati.

Non copiare contenuti protetti in modo illecito. Rispettare robots.txt, termini dei siti, diritti d'autore, privacy, richieste di rimozione e limiti di frequenza. Conservare metadati e brevi estratti quando appropriato, con link alla fonte.

## Componenti

1. **RiverCrawler** — scopre URL da seed pubblici e link, applica allow/deny rules, robots.txt, limiti per dominio, timeout e identificazione del crawler. Scarica solo pagine pubbliche consentite.
2. **RiverFetch** — recupera le pagine in modo controllato, con protezioni SSRF, blocco di IP privati/loopback/link-local, limiti di dimensione e tipo MIME, redirect verificati e difese contro contenuti malevoli.
3. **RiverParser** — estrae titolo, URL canonico, lingua, testo principale, data disponibile, metadati e link; elimina script, navigazione ripetitiva e duplicati.
4. **RiverIndex** — memorizza documenti normalizzati e crea un indice invertito. Il primo prototipo può usare PostgreSQL full-text search; la scelta di un motore dedicato sarà valutata con misure reali.
5. **RiverRank** — ordina i risultati con pertinenza testuale, qualità tecnica, freschezza, lingua e segnali anti-spam documentati. Nessun posizionamento a pagamento nella ricerca organica.
6. **RiverSearch** — API proprietaria per query, filtri, paginazione, suggerimenti e risultati.
7. **RiverSSearch** — interfaccia RiverSpend per Web e, in fasi successive, immagini, video e notizie. Queste categorie saranno mostrate solo quando esiste una raccolta e un indice specifico verificato.
8. **NOVA** — può interpretare la domanda e sintetizzare risultati recuperati dal nostro indice, citando le pagine consultate. NOVA non sostituisce il motore né inventa risultati.

## Flusso

Seed URL → RiverCrawler → RiverFetch → RiverParser → deduplicazione → RiverIndex → RiverRank → RiverSearch API → RiverSSearch.

Il crawler deve operare in coda, separatamente dalle richieste degli utenti. Una ricerca non deve avviare download arbitrari in tempo reale.

## Prima versione realistica (MVP)

- Un insieme iniziale limitato e dichiarato di siti pubblici e consentiti.
- Crawler con coda persistente, limiti per host e pianificazione del ricrawl.
- Estrazione di titolo, URL canonico, testo, lingua e data quando presente.
- Deduplicazione tramite URL canonico e hash del contenuto.
- Indice PostgreSQL full-text.
- Endpoint di ricerca con query parametrizzate, paginazione e rate limiting.
- Pagina RiverSSearch che mostra chiaramente che i risultati provengono dall'indice RiverSpend e quanti documenti sono indicizzati.
- Pannello tecnico per stato crawler, errori, URL in coda, pagine indicizzate e ultimo aggiornamento.

## Sicurezza e protezione

- Protezione SSRF: rifiutare localhost, reti private, link-local, indirizzi riservati e destinazioni che cambiano dopo la risoluzione DNS.
- Solo HTTP/HTTPS; bloccare schemi non web.
- Timeout, massimo byte scaricati, massimo redirect e limiti per dominio.
- robots.txt e identificazione trasparente del crawler.
- Rate limit, backoff, retry limitati e circuit breaker.
- Nessuna esecuzione di JavaScript o file scaricati.
- Sanitizzazione dei contenuti mostrati e protezione da XSS.
- Nessuna scansione di aree private, login, paywall o dati personali.
- Log operativi senza conservare query personali non necessarie.

## Fasi e criteri di accettazione

### Fase A — fondazione
Definire schema documenti, coda, configurazione, policy di crawling e test di sicurezza. Nessun collegamento alla ricerca esterna.

### Fase B — crawler reale
Crawl controllato di un piccolo elenco di siti autorizzati. Accettazione: robots.txt rispettato, limiti per host verificati, SSRF testato, URL e contenuti estratti correttamente.

### Fase C — indice e API
Indicizzazione e ricerca locale. Accettazione: una pagina indicizzata può essere ritrovata con query pertinenti; paginazione e rate limiting funzionano; risultati riportano URL e data di scansione.

### Fase D — RiverSSearch proprietario
Collegare la UI alla sola API RiverSearch. Se l'indice non contiene risultati, dichiararlo: non sostituire silenziosamente i risultati con un motore esterno.

### Fase E — crescita
Aumentare gradualmente domini, frequenza di aggiornamento, capacità di storage e calcolo dopo misurazioni di costo, qualità e carico.

## Vincoli di rilascio

- Nessun deploy in produzione o modifica distruttiva dei dati senza approvazione.
- Nessun servizio a pagamento, acquisto di server o attivazione di abbonamenti senza approvazione esplicita.
- Non dichiarare il motore operativo finché crawler, indice e ricerche reali non sono stati collaudati.
- La prima versione proprietaria sarà limitata: non verrà presentata come indicizzazione completa di Internet.
