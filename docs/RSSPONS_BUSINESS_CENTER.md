# RSSpons Business Center — modello commerciale e funzionale

Stato: specifica di progetto; prezzi e funzioni in valutazione. Nessun pagamento reale autorizzato.

## 1. Obiettivo

RSSpons è il servizio pubblicitario centralizzato dell'ecosistema RiverSpend. Il Business Center è la dashboard self-service per inserzionisti privati, aziende, professionisti, negozi, associazioni e agenzie. RSPC contiene la console amministrativa riservata a RiverSpend. RiverSpendPay è il livello centrale di pagamento, fatturazione e riconciliazione; le app non integrano direttamente un PSP.

## 2. Decisioni approvate per la progettazione

- Modello commerciale: abbonamenti e campagne singole.
- Distribuzione: singola applicazione oppure pacchetto multi-app / intero ecosistema.
- Prezzi mensili proposti: Bronzo €4,90; Argento €9,90; Oro €19,90.
- Campagna singola: da €3,00.
- Abbonamento annuale: sconto da definire.
- Pacchetto multi-app: sconto da definire.
- Prezzo geografico: entrambe le modalità, preventivo automatico e budget scelto dall'inserzionista con copertura stimata.
- Durata campagna singola: libera, con date/ora di inizio e fine e durata massima/minima da definire.
- Budget: giornaliero.
- Lingua: adattamento automatico in base al Paese/lingua disponibile, con fallback alla creatività originale quando non esiste una traduzione approvata.
- Pagamenti reali: NON autorizzati. Restare in modalità progettazione/sandbox fino a nuova approvazione esplicita.

## 3. Applicazioni e inventario

La selezione delle destinazioni deve supportare:
- RiverSpendShop
- ScrollChat
- SpaceSignals
- RiverSSAI
- RiverSpendTV
- RSStreaming
- RiverSpendBox
- RiverSpend Park
- RSStudioLiveISSA
- altre app RiverSpend abilitate in futuro
- opzione "Tutto l'ecosistema" che seleziona tutte e solo le app effettivamente abilitate.

Ogni app espone placement registrati e approvati (feed, banner, video, scheda prodotto, ecc.). Non mostrare opzioni non disponibili. SpaceSignals: nessuna inserzione durante chat, chiamate o videochiamate. RiverSSAI: annunci separati dalle risposte AI, mai presentati come raccomandazioni neutrali.

## 4. Copertura geografica

Livelli selezionabili:
1. Provinciale (una o più province/aree locali)
2. Regionale (una o più regioni)
3. Nazionale
4. Europea (Paesi selezionati o copertura europea)
5. Internazionale (Paesi selezionati)
6. Mondiale (tutti i Paesi tecnicamente e legalmente servibili)

Per inserzionisti esteri, registrazione e gestione multilingua; scelta esplicita dei Paesi target. La disponibilità geografica deve essere verificata contro restrizioni, sanzioni, eleggibilità del PSP, lingue e inventory. "Mondiale" non promette distribuzione nei Paesi non servibili.

## 5. Motore prezzi e preventivo

Il motore deve supportare entrambe le modalità:
- Preventivo automatico: il sistema calcola il prezzo in base a piano, placement, app, copertura, durata, impressioni stimate e servizi extra.
- Budget dell'inserzionista: l'utente imposta il budget giornaliero e il sistema mostra copertura/impressioni stimate e disponibilità prima della conferma.

Formula concettuale, non ancora tariffario operativo:
prezzo = base piano + costo placement + costo copertura + app aggiuntive + extra - sconti applicabili.

Non fissare moltiplicatori geografici o CPM/CPC inventati. Prezzi, valuta, IVA/tasse applicabili, costi PSP, sconti, limiti minimi/massimi e regole di arrotondamento devono essere configurabili e approvati da RSPC. Mostrare sempre un riepilogo completo prima dell'ordine. Evitare doppio addebito: budget giornaliero è un tetto di spesa, non un rinnovo automatico implicito.

## 6. Durata, budget e delivery

- Campagna singola: durata libera, con inizio/fine e regole di validazione configurabili.
- Budget giornaliero obbligatorio per campagne a budget; cap giornaliero e cap totale opzionale per prevenire spesa oltre il limite.
- Se il budget giornaliero viene esaurito, sospendere temporaneamente la delivery fino al giorno successivo o alla modifica approvata del budget.
- Sottoutilizzo del budget non deve essere presentato come spesa; rendicontare spesa effettiva.
- Prevedere pacing, pause, ripresa, scadenza, approvazione e rifiuto.
- Le stime non sono garanzie di impressioni, clic o conversioni.
- Non attivare rinnovi senza consenso esplicito; rendere chiara cancellazione e data di rinnovo.

## 7. Business Center inserzionista

Funzioni:
- Profilo inserzionista (privato/azienda/professionista/associazione/agenzia), dati e verifica appropriata.
- Creazione campagna guidata.
- Selezione app/placement e territorio.
- Caricamento immagini, banner, testo e video; anteprima per dispositivo/placement.
- Selezione lingua automatica e revisione della traduzione.
- Obiettivo campagna: notorietà, visite, vendite/conversioni, visualizzazioni/ascolti.
- Preventivo, budget giornaliero, durata, riepilogo e conferma.
- Bozze, campagne attive/in revisione/in pausa/terminate/rifiutate.
- Pagamenti, documenti fiscali, ricevute/fatture e storico, in base alla configurazione legale e contabile.
- Report esportabili e notifiche di approvazione, spesa, budget quasi esaurito e scadenza.

## 8. Reportistica inserzionista

Mostrare:
- impressioni valide, copertura utenti unici, clic, CTR;
- spesa effettiva, budget giornaliero, costo per mille impressioni e costo per clic ove applicabili;
- conversioni solo quando il tracciamento e l'attribuzione sono configurati e dichiarati;
- risultati per app, placement, giorno, territorio e lingua;
- fasce d'età aggregate solo quando i dati sono raccolti legittimamente, sufficientemente affidabili e non riferibili a piccoli gruppi.

I report non devono esporre identità o dati personali degli utenti. Applicare soglie minime ai segmenti e sopprimere breakdown troppo piccoli. Non usare dati sensibili o profilazione di minori. Rispettare GDPR, ePrivacy, DSA e le regole pubblicitarie applicabili.

## 9. Traduzione automatica

- Rilevare lingua e Paesi target.
- Tradurre testo pubblicitario in una lingua supportata.
- Consentire anteprima e approvazione della traduzione da parte dell'inserzionista o revisore.
- Non alterare marchi, prezzi, condizioni, disclaimer o claim regolamentati.
- Se la traduzione non è disponibile o non approvata, usare la creatività originale o non distribuire in quel mercato.
- La lingua dell'annuncio non deve essere inferita in modo invasivo dai dati personali del destinatario.

## 10. RSPC — console amministrativa

Dashboard aggregata e drill-down:
- inserzionisti, campagne e stati;
- incassi lordi, rimborsi, contestazioni, costi PSP, imposte e ricavi netti;
- entrate per app, placement, territorio, piano e periodo;
- budget venduti, spesa erogata e credito residuo;
- inventario, disponibilità e saturazione;
- approvazione, rifiuto, sospensione e riattivazione;
- listini, moltiplicatori, sconti, valute e limiti configurabili;
- report e audit log.

Separare sempre incasso, ricavo contabilizzato, costo, rimborso, imposta e saldo/credito pubblicitario. Non trattare il budget non speso come ricavo guadagnato. Tutti gli importi devono essere riconciliati con RiverSpendPay.

## 11. Stati campagna

draft → submitted → under_review → approved → scheduled → active → paused → completed.
Stati alternativi: rejected, cancelled, budget_exhausted, payment_pending, payment_failed.
Le transizioni devono essere registrate con autore, data, motivo e audit log.

## 12. Sicurezza e conformità

- Pagamenti e rimborsi solo tramite RiverSpendPay e PSP idoneo; nessuna custodia o trasmissione di fondi da parte di RiverSpend senza struttura e autorizzazioni adeguate.
- RLS e autorizzazioni server-side: inserzionista vede solo i propri dati; amministratori RSPC hanno ruoli separati.
- Webhook verificati, idempotenza, audit trail e riconciliazione.
- Moderazione di creatività, URL, contenuti vietati e dichiarazioni ingannevoli.
- Disclosure "Pubblicità"/"Sponsorizzato" chiara.
- Frequency cap e controlli anti-frode su impressioni e clic.
- Controlli per sanzioni, restrizioni territoriali e disponibilità del provider prima di accettare campagne internazionali.
- Nessuna attivazione di pagamenti live senza approvazione esplicita del proprietario, revisione legale/fiscale e collaudo sandbox.

## 13. Metriche di qualità e test

Testare: calcolo preventivo; selezione singola/multi-app; copertura geografica; budget giornaliero e pacing; fuso orario; campagne con durata libera; esaurimento budget; pause/ripresa; traduzioni e fallback; accesso multi-tenant; soppressione di segmenti demografici piccoli; webhook duplicati; rimborsi; riconciliazione e report.
Distinguere test automatici, test su dispositivi reali e verifica produzione. Non dichiarare una funzione completata senza evidenza di test.

## 14. Stato del codice esistente

La pagina attuale `pages/rs-spons/campagna.js` contiene una demo locale basata su localStorage, pacchetti storici Rosso/Blu/Giallo e durate predefinite. Non è il Business Center definitivo e non deve essere trattata come sistema live. Questa specifica registra le nuove decisioni; la sostituzione/integrazione UI, API e database richiede un successivo intervento tecnico separato, con test e mantenendo i pagamenti reali disabilitati.


## 15. RiverSpendShop — fasce banner sponsorizzate rosse, blu e verdi

RiverSpendShop deve avere un inventario RSSpons dedicato ai banner sponsorizzati nelle tre fasce orizzontali già previste nel progetto:
- **Fascia rossa** — placement pubblicitario acquistabile con tariffa propria.
- **Fascia blu** — placement pubblicitario acquistabile con tariffa propria.
- **Fascia verde** — placement pubblicitario acquistabile con tariffa propria.

Ogni fascia è un placement distinto, selezionabile nel Business Center anche senza acquistare pubblicità su altre app. L'inserzionista deve poter scegliere una o più fasce; il preventivo mostra separatamente il costo di ciascuna fascia e il totale. Se seleziona più fasce, il motore può applicare uno sconto multi-placement solo quando configurato e approvato in RSPC.

**Prezzi:** le tariffe specifiche della fascia rossa, blu e verde sono da definire e approvare. Non assegnare automaticamente a queste fasce i prezzi Bronzo/Argento/Oro né inventare importi. RSPC deve permettere di impostare per ciascuna fascia il prezzo, la durata/periodo, il budget giornaliero, la copertura geografica, le disponibilità e gli eventuali limiti di impressioni. Il prezzo finale può variare in base a territorio, durata, budget, app e combinazione di fasce.

Il Business Center deve mostrare anteprima della posizione del banner, calendario/disponibilità, costo stimato, copertura prevista e condizioni prima della conferma. La dashboard dell'inserzionista deve riportare separatamente impressioni, utenti raggiunti, clic, CTR e spesa per fascia rossa, blu e verde. RSPC deve mostrare vendite, ricavi, saturazione e rendimento di ciascuna fascia.

Le tre fasce devono essere conteggiate come inventory/placement distinti nel motore prezzi e nella reportistica. La loro presenza su RiverSpendShop non sostituisce gli altri placement RSSpons (feed, video, schede prodotto e spazi delle altre app).
