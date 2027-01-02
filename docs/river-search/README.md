# RiveR — motore di ricerca RiverSpend

## Obiettivo
RiveR è il motore di ricerca web proprietario dell'ecosistema RiverSpend. Deve permettere di cercare pagine e contenuti pubblici del Web, non soltanto prodotti RiverSpendShop. Non deve essere presentato come equivalente a Google finché copertura, qualità e velocità non sono state misurate.

## Principi
- Nome del prodotto: **RiveR**.
- Interfaccia e risultati in italiano come lingua iniziale; predisposizione multilingue.
- Interfaccia RiverSpend originale, leggera e utilizzabile da telefono.
- Nessuna modifica alla homepage RiverSpendShop o ai suoi CSS durante la realizzazione di RiveR.
- Rispetto di robots.txt, limiti di scansione, diritti d'autore e richieste di rimozione.
- Niente raccolta di dati personali non necessari; niente tracciamento pubblicitario nascosto.
- Risultati chiaramente distinti da annunci sponsorizzati. Gli annunci non devono alterare il ranking organico.

## Architettura prevista
1. **RiveR Search UI** — casella di ricerca, suggerimenti, filtri, risultati, anteprime e paginazione.
2. **RiveR API** — endpoint server-side per query, normalizzazione, sicurezza, rate limiting e risposta uniforme.
3. **RiveR Indexer/Crawler** — scansione rispettosa del Web, pianificazione delle visite, deduplicazione e aggiornamento degli URL.
4. **RiveR Index** — indice testuale e metadati (titolo, URL canonico, estratto, lingua, data di scansione); iniziare con PostgreSQL full-text e valutare un motore dedicato quando i volumi lo richiedono.
5. **Ranking** — pertinenza testuale, qualità e affidabilità della fonte, freschezza, lingua e deduplicazione; criteri verificabili.
6. **Amministrazione** — stato crawler, errori, domini esclusi, richieste di rimozione e statistiche aggregate.

## Piano di rilascio a fasi
- **Fase 0 — Fondamenta:** definire API, schema dati, sicurezza, policy crawler e test.
- **Fase 1 — MVP:** ricerca su un indice iniziale controllato, risultati reali, paginazione e interfaccia mobile.
- **Fase 2 — Copertura Web:** crawler incrementale, sitemap, discovery dei link e gestione delle esclusioni.
- **Fase 3 — Qualità:** ranking, lingue, freschezza, antispam e misurazione dei risultati.
- **Fase 4 — Funzioni avanzate:** ricerca immagini/video/news solo con fonti e diritti adeguati, ricerca locale e integrazione RiverSpend.

## Criteri di accettazione iniziali
- Una query restituisce risultati reali provenienti dall'indice, non risultati finti o statici.
- Ogni risultato mostra titolo, dominio, URL e breve estratto.
- URL pericolosi o non validi non vengono aperti automaticamente.
- Test automatici per API, parsing, deduplicazione e ranking.
- Test su telefono e verifica produzione prima di dichiarare la funzione pronta.

## Limiti da dichiarare
Un indice Web globale paragonabile a Google richiede infrastruttura, capacità di scansione, storage, elaborazione e manutenzione considerevoli. L'MVP deve quindi partire con copertura limitata e crescere misurando risultati e costi. Non usare il nome o il marchio Google nell'interfaccia di RiveR.
