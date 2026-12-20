# RIVERSPEND — SCROLLCHAT MASTER
## Documento ufficiale di riferimento e controllo delle modifiche

**Scopo:** mantenere una sola base documentale per ogni intervento su ScrollChat, evitando regressioni, copie parallele, demo spacciate per prodotto e dichiarazioni di funzionamento non verificate.

**Repository:** `5lordmaul5-del/RiverSpend`  
**Ramo di riferimento:** `main`  
**Baseline del codice descritta in questa revisione:** commit `46a6ec5117257da6c5ff756ca2f3807f4cf56c5c` (16 dicembre 2026), PR #566.  
**Ultimo aggiornamento del documento:** 16 dicembre 2026.

> Questa Master descrive ciò che risulta dal codice e dalle verifiche registrate. Non certifica automaticamente che ogni funzione sia operativa in produzione. Ogni funzione deve essere classificata secondo le prove effettivamente eseguite.

---

## 1. Regole non negoziabili

1. **Una modifica per volta.** Ogni intervento deve avere uno scopo circoscritto e una sola area funzionale, salvo dipendenze indispensabili dichiarate prima.
2. **Niente demo al posto del prodotto.** Non creare schermate dimostrative o funzioni finte presentandole come complete.
3. **Non dichiarare “funzionante” senza prova.** Distinguere sempre codice presente, test automatici, preview, test manuale end-to-end e produzione.
4. **Non perdere la versione approvata.** Lavorare su branch dedicato; non riscrivere o sostituire la versione stabile senza confronto.
5. **Test prima del merge.** Se i controlli falliscono, correggere la singola modifica o fermarsi. Non integrare codice rosso.
6. **Merge esplicito e tracciabile.** Dopo i controlli, integrare il singolo incremento in `main` tramite PR. Non lasciare il lavoro come demo o ramo dimenticato.
7. **Verifica dopo il merge.** Controllare il deploy di produzione e svolgere i test manuali possibili. Un merge non equivale a un rilascio verificato.
8. **Database protetto.** Non applicare migrazioni, cambiare autenticazione, policy, dati o configurazioni del database principale senza autorizzazione esplicita dell'utente.
9. **Nessun segreto nel codice o nei log.** Non pubblicare token, chiavi private, password o credenziali.
10. **Aggiornare questa Master** dopo ogni modifica effettivamente integrata, riportando commit, PR, test, deploy e limiti ancora aperti.

## 2. Identità e obiettivo

ScrollChat è l'app social dell'ecosistema RiverSpend, distinta da RiverSpendShop e da SpaceSignals. Può condividere con SpaceSignals la sessione/autenticazione prevista dal codice, ma non deve essere confusa con SpaceSignals né trasformata in una sua semplice schermata.

Esperienza prevista: social feed con contenuti multimediali, profili e interazioni, storie, messaggi privati, notifiche e strumenti di sicurezza. Le funzioni elencate nelle sezioni successive sono capacità rilevate nel codice della baseline, non una certificazione che siano tutte attive in produzione.

## 3. Baseline tecnica del codice

File principali controllati nella baseline:

| Percorso | Riferimento |
|---|---|
| `pages/scrollchat.js` | SHA `417ea3b477f675f5708d0f504662ede180c785fe` |
| `pages/api/scrollchat/rivercloud.js` | SHA `003ba3089c1f05dd111f9fa0288294c310722577` |
| `tests/scrollchat-feed.test.js` | SHA `2f97cac96c979446c55a0c03ef7a6323968295ba` |
| `.github/workflows/scrollchat-checks.yml` | SHA `a75d74f847d0a169510d91a8ead880cd9d2cef3a` |
| `public/manifest-scrollchat.json` | SHA `5a229c553a75a725d758a1e3067575e2dc87cb36` |

Questi SHA identificano i file nella baseline descritta; dopo modifiche future dovranno essere aggiornati.

## 4. Funzioni presenti nel codice

La baseline contiene implementazioni o strutture per:

- feed e contenuti multimediali;
- profili, follow, like e commenti;
- storie con durata prevista di 24 ore;
- messaggi privati, modifica e richiamo dei messaggi;
- notifiche;
- segnalazione e blocco utenti;
- preparazione e chiusura di stanze Live;
- pannello RS Spons;
- collegamenti HTTPS esterni per immagini e video e gestione di link YouTube tramite embed privacy-enhanced;
- integrazione di upload video con RiverCloud per file grandi.

**Limite importante — Live:** nel codice la preparazione della stanza comunica che la trasmissione video sarà attivata quando sarà collegato il motore Live. La presenza della creazione/chiusura della stanza non dimostra che la trasmissione audio-video Live sia già operativa.

## 5. Media e caricamenti

Limiti e meccanismi rilevati nel codice:

- immagini: limite applicativo indicato di 15 MB;
- video: limite applicativo massimo indicato di 1 GiB (1.073.741.824 byte);
- Supabase Storage: il codice considera 50 MB come soglia oltre la quale instradare i video su RiverCloud;
- caricamenti TUS riprendibili: chunk da 6 MB e logica di retry;
- RiverCloud: endpoint API dedicato, flusso multipart e validazioni lato server;
- link multimediali esterni: sono accettati solo URL HTTPS secondo le validazioni implementate.

La route `pages/api/scrollchat/rivercloud.js` effettua controlli di sessione Supabase tramite `auth.getUser`, verifica input e tipi MIME ammessi, controlla dimensioni/parti, usa chiavi associate al proprietario e valida URL firmati HTTPS. Sono richiesti gli ambienti `NEXT_PUBLIC_SUPABASE_URL`, una chiave Supabase publishable/anon e `RIVERCLOUD_API_URL` / `RIVERCLOUD_API_TOKEN`.

**Non attestato:** il limite di 1 GiB, la ripresa reale dopo interruzione, la compatibilità con ogni dispositivo e l'intero flusso RiverCloud non risultano certificati da un collaudo manuale end-to-end nella documentazione di questa baseline. Non presentarli come collaudati finché non vengono provati.

## 6. Identità e autenticazione

Il codice della baseline prevede la sessione condivisa con SpaceSignals e non prevede un fallback anonimo. La presenza del codice non dimostra che il flusso di accesso sia configurato correttamente nel progetto Supabase di produzione.

Da verificare prima di dichiarare l'accesso pronto:
- sessione persistente tra apertura e riapertura dell'app;
- accesso con link email e ritorno alla route corretta di ScrollChat;
- nessuna richiesta di copiare un codice OTP se il flusso concordato è il magic link;
- template email Supabase corretto e URL di redirect corretto;
- sessione condivisa tra le app come previsto, senza creare utenti anonimi.

Non modificare template, provider o impostazioni Auth del progetto principale senza autorizzazione e verifica.

## 7. Database e migrazioni

Nel repository risultano presenti queste migrazioni ScrollChat:

- `20261204193000_scrollchat_media_feed.sql`
- `20261204200000_scrollchat_stories_24h.sql`
- `20261205200000_scrollchat_community_layer.sql`
- `20261206120000_scrollchat_private_messages.sql`
- `20261206130000_scrollchat_notifications_safety.sql`
- `20261206140000_scrollchat_live_rooms.sql`
- `20261206150000_scrollchat_livekit_lifecycle.sql`
- `20261214103000_scrollchat_external_media_links.sql`
- `20261214203000_scrollchat_private_notification_trigger_functions.sql`
- `20261214220000_scrollchat_video_upload_2gb.sql`
- `20261215191000_scrollchat_message_edit_recall.sql`
- `20261215195500_scrollchat_rivercloud_media_paths.sql`

**Presenza nel repository ≠ applicazione sul database.**

Stato DB noto alla data di questa Master:
- progetto Supabase principale `rkwqmteuxpdgdhgowbpn`: schema `public.rs_chat_*` presente; non risultavano tabelle `public.rs_scrollchat_*`;
- progetto Supabase isolato `ymwmjmzspsdjvulkyuyw`: presenti tabelle V2 `rs_scrollchat_*` e `ss_*`; non risultava lo schema legacy `rs_chat_*`.

La migrazione dello schema ScrollChat sul database principale **non è autorizzata** in questa baseline. Non eseguirla, non cancellare e non modificare dati o policy esistenti senza consenso esplicito. Prima di ogni migrazione occorre confrontare schema, policy, funzioni, trigger e dati, e presentare il piano.

## 8. PWA

Il manifest presente è `public/manifest-scrollchat.json`, con nome “ScrollChat by RiverSpend”, modalità standalone, orientamento portrait e URL di avvio `/scrollchat?source=pwa`. La presenza del manifest non basta a dimostrare installazione PWA corretta su Android/iOS: verificare manifest, icone, service worker, HTTPS e installazione sul dispositivo reale.

## 9. Test e prove registrate

Per il commit PR #566 (`c45191b9d87c7b6a622c54eb052d25befaa2f797)) risultavano completati con esito positivo:
- Signals Nova local runtime checks;
- ScrollChat focused checks;
- RiverSpaceSignals production release verification.

La PR #566 è stata integrata in `main` con merge commit `46a6ec5117257da6c5ff756ca2f3807f4cf56c5c` il 16 dicembre 2026.

Questi esiti attestano i controlli automatici eseguiti su quel commit; non equivalgono a un collaudo manuale completo di tutte le funzioni. I test nel repository verificano anche contratti e sorgenti SQL, ma non sostituiscono prove reali con account, database, storage, email e dispositivi.

**Stato del rilascio nella verifica registrata:** al momento dell'ultima verifica non era ancora stato trovato un deployment Vercel production associato al merge commit `46a6ec...`; il workflow di verifica release risultava ancora in corso. Pertanto questa Master non dichiara quel commit pubblicato e verificato in produzione. Aggiornare questo stato solo dopo controllo effettivo di Vercel e smoke test.

## 10. Checklist obbligatoria per ogni modifica

### Prima di intervenire
- [ ] Leggere questa Master e il codice attuale su `main`.
- [ ] Verificare che non esistano modifiche concorrenti o una PR aperta sullo stesso componente.
- [ ] Descrivere il singolo problema da correggere e il risultato atteso.
- [ ] Individuare file, API, tabelle, policy e dipendenze coinvolte.
- [ ] Dichiarare se la modifica tocca database, autenticazione, storage o produzione.

### Durante l'intervento
- [ ] Creare un branch dedicato dalla versione corrente di `main`.
- [ ] Modificare solo ciò che serve per il singolo obiettivo.
- [ ] Non introdurre demo, dati finti o pulsanti senza azione reale.
- [ ] Non esporre segreti.
- [ ] Aggiornare o aggiungere test mirati.

### Prima del merge
- [ ] Eseguire i test pertinenti e riportare i risultati reali.
- [ ] Verificare diff e file modificati.
- [ ] Controllare che la PR non contenga modifiche estranee.
- [ ] Fermarsi se i test falliscono o se serve un'autorizzazione database non concessa.

### Dopo il merge
- [ ] Registrare PR, commit e test.
- [ ] Verificare che Vercel abbia creato il deployment di produzione del commit esatto.
- [ ] Verificare lo stato READY e la destinazione production.
- [ ] Eseguire smoke test reali sulle funzioni toccate.
- [ ] Aggiornare questa Master con esiti e limiti residui.

## 11. Criteri minimi di accettazione

Una funzione può essere dichiarata **presente nel codice** quando il codice relativo è stato ispezionato.

Può essere dichiarata **testata automaticamente** solo se i test pertinenti sono terminati con esito positivo sul commit indicato.

Può essere dichiarata **disponibile in preview** solo dopo aver verificato la preview specifica.

Può essere dichiarata **rilasciata in produzione** solo dopo aver verificato il deployment production del commit esatto.

Può essere dichiarata **funzionante end-to-end** solo dopo una prova reale del flusso completo, includendo i servizi esterni necessari e l'interfaccia utente.

Se una prova non è stata eseguita, scrivere chiaramente **NON VERIFICATO**.

## 12. Registro modifiche

| Data | Riferimento | Modifica | Verifica / stato |
|---|---|---|---|
| 16-12-2026 | PR #566, merge `46a6ec5` | Hardening API RiverCloud, link media esterni e test mirati | Controlli automatici pre-merge positivi; deploy production e collaudo end-to-end da verificare |
| 16-12-2026 | Questo documento | Creazione Master di riferimento | Solo documentazione; non modifica il codice dell'app |

---

**Regola finale:** prima di qualsiasi modifica a ScrollChat, consultare questa Master e confrontarla con lo stato effettivo di `main`. In caso di conflitto tra il documento e il codice più recente, non indovinare: verificare il repository, aggiornare la Master e solo dopo procedere.


## 13. Progresso salvato — redesign feed mobile (16-12-2026)

**Stato: IN REVISIONE, NON ANCORA IN PRODUZIONE.**

- PR aperta: [#579 — Refresh ScrollChat feed with Reels-first Instagram-style layout](https://github.com/5lordmaul5-del/RiverSpend/pull/579).
- Branch: `feat/scrollchat-instagram-feed-header`.
- Ultimo commit noto al momento della registrazione: `e5074098726184e6f90d28401e6d58aacb9707f2` (il commit può avanzare se vengono salvati ulteriori aggiornamenti nella stessa PR).
- File applicativi modificati: `pages/scrollchat.js`.
- Test aggiornati: `tests/scrollchat-feed.test.js`.
- Nessuna migrazione o modifica a database, autenticazione, account o storage.

### Risultato grafico richiesto e implementato nel branch

- Barra superiore compatta in stile social: pulsante crea (+), selettore “Per te” e notifiche.
- Navigazione superiore dei contenuti: Post, Reel e Seguiti.
- Fascia orizzontale di cerchi per storie/Reel e creazione della propria storia.
- Rimossi dalle intestazioni dei contenuti nome visualizzato, handle e data; i media e i controlli di interazione restano in primo piano.
- Filtri distinti per contenuti video/Reel, post non video e profili seguiti.

### Verifiche al momento del salvataggio

- PR #579 aperta e mergeable.
- I workflow “ScrollChat focused checks” e “RiverSpaceSignals production release verification” risultavano ancora IN CORSO nell'ultima lettura.
- Deployment Vercel preview creato in stato QUEUED: `dpl_6F7yVtZZcH2vYHQKHUJi5HgfHfeL`.
- URL preview previsto: https://spacesignals-v2-a6ta7qtr7-mauryle75-8055s-projects.vercel.app
- Nessun merge eseguito; nessuna pubblicazione production dichiarata; prova su telefono ancora NON ESEGUITA.

### Prossimo passo obbligatorio

Riprendere dalla PR #579, controllare il completamento dei test e lo stato della preview. Non duplicare il redesign e non dichiararlo completato finché non è verificato sul telefono. Dopo approvazione e merge, registrare il commit integrato, il deployment production esatto e il risultato del collaudo manuale.

| Data | Riferimento | Modifica | Verifica / stato |
|---|---|---|---|
| 16-12-2026 | PR #579, branch `feat/scrollchat-instagram-feed-header` | Nuova testata social, rail storie/Reel, filtri Post/Reel/Seguiti e rimozione intestazioni nominative dei post | PR aperta; test in corso; preview in coda; NON in produzione e NON collaudata su telefono |


## 14. Nuove specifiche richieste — profilo e impostazioni social (16-12-2026)

L'utente ha fornito schermate di riferimento di Instagram e ha richiesto di portare in ScrollChat anche queste aree. Le immagini sono riferimenti UX, non autorizzano a copiare marchi o contenuti proprietari di Meta: realizzare un'esperienza RiverSpend originale con funzioni equivalenti.

### A. Profilo personale
- Intestazione con avatar, nome pubblico/handle e menu account.
- Contatori reali: post, follower, seguiti (non numeri dimostrativi).
- Biografia e categoria/descrizione creator facoltativa.
- Azioni: modifica profilo, condividi profilo, contatta (solo se il canale è configurato).
- Dashboard personale con metriche reali e intervallo temporale esplicito.
- Storie in evidenza: creazione, modifica, rimozione e apertura.
- Schede contenuti: griglia Post, Reel, repost/condivisioni, contenuti in cui il profilo è taggato.
- Griglia che apre il contenuto corrispondente; conteggi e contenuti devono provenire da DB.

### B. Impostazioni e attività
- Account: sicurezza, dettagli profilo e sessione; collegamenti account solo se implementati.
- Attività: salvati, archivio, attività/interazioni e notifiche.
- Privacy: profilo pubblico/privato, blocchi, restrizioni e gestione storie/live/posizione.
- Interazioni: messaggi e risposte alle storie, tag e menzioni, commenti, condivisione/riutilizzo, parole nascoste, limiti alle interazioni, segui/invita.
- Preferenze feed: preferiti, account silenziati, preferenze contenuti, visualizzazione conteggi Mi piace/condivisioni.
- Dispositivo e contenuti: autorizzazioni, archiviazione/download, accessibilità, lingua/traduzioni, utilizzo dati e qualità media, autorizzazioni app/siti.
- Supporto: aiuto, privacy, stato account e informazioni.
- Le voci devono essere classificate: implementata, da implementare, non applicabile. Non mostrare opzioni attive se la funzione non esiste.

### C. Regole di implementazione
1. Le voci di menu non devono essere decorative: ogni selezione apre una schermata o un controllo funzionante.
2. Non inventare metriche, follower, preferiti, notifiche, archivio o statistiche.
3. Per nuove funzioni persistenti, prima ispezionare schema e policy; nessuna migrazione o modifica Auth senza autorizzazione esplicita.
4. Rispettare le policy RLS e i confini tra utenti.
5. Le impostazioni del dispositivo (permessi, notifiche OS, download) devono distinguere chiaramente ciò che controlla il browser/app da ciò che controlla Android/iOS.
6. Implementare una sezione per volta, con test mirati, senza interrompere il lavoro della PR #579.
7. Il profilo attuale in `pages/scrollchat.js` contiene solo modifica di nome pubblico, handle, bio e pannello RS Spons: non è ancora il profilo social completo. Le schermate di impostazioni richieste non risultano ancora implementate come centro impostazioni completo.

### D. Ordine di lavoro proposto
1. Completare e verificare la PR #579 (testata/feed mobile) senza sovrapporre altre modifiche.
2. Profilo social: layout, contatori reali, griglia e schede; verificare i campi disponibili nel database prima di aggiungere contatori o avatar.
3. Storie in evidenza e strumenti profilo.
4. Centro “Impostazioni e attività”, iniziando da preferenze e privacy che possono essere realmente applicate alle funzioni esistenti.
5. Attività, salvati, archivio e dashboard solo dopo aver verificato i dati e i relativi flussi.
6. Restanti preferenze e strumenti, senza voci finte.

| Data | Riferimento | Modifica | Verifica / stato |
|---|---|---|---|
| 16-12-2026 | Screenshot UX forniti dall'utente | Requisiti profilo completo e centro impostazioni social | Specifiche salvate; implementazione da iniziare dopo chiusura controllata della PR #579 |


## 15. Specifiche richieste — centro notifiche e preferenze (16-12-2026)

L'utente ha fornito ulteriori schermate della pagina Notifiche di Instagram e richiede che ScrollChat disponga di una voce e di controlli equivalenti per ogni categoria utile. Le schermate sono un riferimento di completezza e organizzazione: creare un sistema originale RiverSpend, non collegamenti o voci Meta copiate.

### A. Controlli generali
- Modalità Non disturbare: pianificazione oraria e pausa notifiche, se supportate.
- Pausa temporanea delle notifiche push.
- Filtro “solo messaggi”.
- Filtro “solo dai profili che segui”.

### B. Notifiche relative ai propri contenuti
- Mi piace e reazioni.
- Commenti e risposte.
- Traguardi e insight (solo quando esistono metriche reali).
- Remix, riutilizzo e collaborazioni (solo se tali funzioni sono implementate).
- Stato del contenuto e moderazione.
- Post generati con AI (solo se l'origine AI è realmente registrata e rilevabile).

### C. Interazioni con l'utente
- Nuovi messaggi.
- Richieste di messaggi e promemoria.
- Chiamate (solo quando la funzione chiamate esiste).
- Tag e menzioni.
- Condivisione posizione (solo con funzione posizione e consenso esplicito).
- Nuovi follower e richieste.
- Inviti ai canali e messaggi dei canali (solo se i canali esistono).

### D. Aggiornamenti e suggerimenti
- Contenuti che potrebbero interessare.
- Profili suggeriti.
- Novità e funzioni RiverSpend.
- Storie/istantanee degli amici.
- Notifiche dai profili seguiti.

### E. RiverSpend commerce ed ecosistema
- Raccolte fondi, se attivate.
- Shopping e inserzioni/RS Spons.
- Ordini e pagamenti.
- Abbonamenti.
- Strumenti per creator e professionisti.
- In futuro: notifiche da altre app RiverSpend solo tramite integrazioni esplicite e attivate dall'utente.

### F. Regole tecniche e di sicurezza
1. Ogni toggle deve salvare una preferenza persistente per l'utente e deve influire davvero sull'invio o sulla visualizzazione della notifica.
2. Preferenze push, notifiche in-app ed email devono essere distinte: disattivare una modalità non deve essere presentato come disattivazione delle altre.
3. Il sistema deve rispettare permessi Android/iOS/browser; una preferenza interna non può concedere o aggirare i permessi di sistema.
4. “Non disturbare” e “pausa” devono prevedere durata o orario chiaro, stato visibile e riattivazione.
5. Filtri “solo messaggi” e “solo seguiti” devono filtrare gli eventi corretti lato server o al momento della consegna, non soltanto cambiare l'aspetto del toggle.
6. Nessun evento finto, conteggio inventato o categoria attiva se il relativo evento non esiste.
7. Le voci non applicabili vanno nascoste o mostrate come “in arrivo/non disponibile”, mai come controlli funzionanti.
8. Prima di aggiungere tabelle o colonne, ispezionare schema, trigger, policy RLS e pipeline push esistente. Nessuna migrazione o modifica a servizi/chiavi senza autorizzazione esplicita.
9. Verificare che un utente possa leggere e modificare esclusivamente le proprie preferenze.
10. Testare ogni categoria con un evento reale e controllare sia notifiche in-app sia push dove configurate.

### G. Stato attuale e piano
Il codice di ScrollChat contiene una tabella notifiche e una pipeline di notifiche push precedentemente introdotta, ma le schermate di preferenze granulari sopra elencate NON sono ancora state verificate come implementate. Non dichiarare che esistono finché non vengono ispezionati schema e codice corrente.

Ordine: terminare prima la PR #579 (redesign feed) con test e preview; poi esaminare la pipeline notifiche già esistente e costruire un centro notifiche/preferenze collegato a quella, senza duplicare tabelle o trigger.

| Data | Riferimento | Modifica | Verifica / stato |
|---|---|---|---|
| 16-12-2026 | Screenshot notifiche forniti dall'utente | Requisiti granulari per preferenze push, messaggi, interazioni, suggerimenti ed ecosistema RiverSpend | Specifiche salvate; da implementare e verificare dopo la PR #579 |


## 16. Specifiche richieste — creazione e caricamento media stile social (16-12-2026)

L'utente ha fornito un video di riferimento del feed Instagram e ha chiesto di adottare un flusso di inserimento di foto e video analogo per semplicità e completezza. Il video è stato visionato: mostra un feed mobile con rail Storie in alto, contenuti fotografici multipli in carosello, video verticali/Reel e controlli di interazione integrati.

### Flusso di creazione richiesto

1. Pulsante centrale/alto **+ Crea** apre una scelta chiara: Post, Reel/Video, Storia.
2. Apertura del selettore multimediale nativo del telefono con schede/filtri Foto e Video e accesso agli album, nei limiti supportati da Android/iOS/browser.
3. Post fotografico: selezione multipla fino al limite applicativo di 20 immagini, anteprima in carosello, aggiunta/rimozione e riordino delle immagini.
4. Editor prima della pubblicazione: ritaglio/formato (originale, quadrato, verticale), rotazione e anteprima. Filtri/ritocchi solo se realmente implementati; evitare pulsanti finti.
5. Reel/video: selezione video, anteprima verticale 9:16, controlli di riproduzione, scelta copertina, ritaglio inizio/fine e testo/didascalia. Audio e strumenti avanzati solo se implementati con licenze e pipeline reali.
6. Schermata finale di condivisione: didascalia, menzioni/tag, hashtag, eventuale posizione con consenso, testo alternativo/accessibilità e pubblico/privacy quando configurati.
7. Pubblicazione con indicatore di avanzamento, possibilità di annullare prima del completamento, gestione errori e retry sicuro; evitare doppie pubblicazioni.
8. Dopo la pubblicazione, aprire/aggiornare il contenuto nel feed e mostrare un esito reale.

### Requisiti video e affidabilità
- Mantenere il percorso video RiverCloud già presente per file grandi e verificare upload reale, progressione, ripresa/interruzione, URL di riproduzione e compatibilità mobile.
- Distinguere un video post da un Reel nel modello dati e nella UI solo se il database e il feed supportano davvero tale distinzione; non etichettare automaticamente ogni video come Reel senza regola chiara.
- Supportare orientamento verticale, orizzontale e quadrato senza deformare il contenuto.
- Verificare limiti di formato, durata e dimensione; mostrare all'utente i limiti effettivi prima dell'upload.
- Non introdurre conversione/transcodifica o editing lato server se non esistono infrastruttura e risorse adeguate.
- Testare almeno un upload foto multiplo e un video da Android reale, con account autenticato, feed aggiornato e playback effettivo.

### Stato e vincoli
Il codice attuale contiene selezione multipla fino a 20 foto, preview e upload video con percorso RiverCloud, ma non è ancora stato dimostrato un flusso di creazione/editing completo come quello di riferimento né un collaudo end-to-end su telefono. Queste capacità non vanno dichiarate complete finché non verificate.

### Ordine di lavoro
1. Chiudere e verificare PR #579 (feed e intestazione).
2. Ispezionare il composer attuale e il selettore file su Android/iOS; progettare il flusso a passaggi senza perdere upload già funzionanti.
3. Implementare prima il selettore e la schermata di anteprima per foto/video, poi editing e condivisione.
4. Collaudare upload foto multiplo e video separatamente, prima su preview e poi in produzione.
5. Aggiornare la Master con ogni commit, test, deploy e prova reale.

| Data | Riferimento | Modifica | Verifica / stato |
|---|---|---|---|
| 16-12-2026 | Video di riferimento caricato dall'utente | Requisiti composer media stile Instagram: scelta Post/Reel/Storia, selezione media, anteprima/editor e condivisione | Specifiche salvate; da implementare dopo PR #579; upload end-to-end su telefono NON VERIFICATO |


## 17. Specifiche richieste — chat privata con media e navigazione gestuale (16-12-2026)

L'utente ha fornito una schermata di messaggistica Instagram e richiede:
- possibilità di chattare direttamente con gli altri utenti ScrollChat;
- possibilità di inviare e ricevere foto e video in chat;
- navigazione orizzontale tramite gesto swipe destra/sinistra per scorrere gallerie di foto e video condivisi;
- interfaccia mobile con conversazione, messaggi, anteprime multimediali e barra di composizione semplice.

### Esperienza chat prevista
1. Elenco conversazioni e avvio chat da un profilo utente, con ricerca/individuazione utenti.
2. Conversazione privata tra due utenti autenticati, con messaggi testuali, data/ora e stato di invio/lettura solo se effettivamente supportato.
3. Invio di foto e video dalla galleria o dalla fotocamera, con anteprima prima dell'invio, progresso upload, retry e gestione errori.
4. Visualizzazione di foto e video ricevuti con player compatibile mobile e caricamento progressivo.
5. Swipe orizzontale su caroselli di media condivisi, senza interferire con lo scroll verticale della conversazione; eventuale viewer a schermo intero con navigazione precedente/successiva.
6. Azioni di sicurezza: blocca, segnala e controlli privacy coerenti con le funzioni esistenti.
7. Le conversazioni e gli allegati devono restare disponibili al destinatario secondo le regole di conservazione e cancellazione dichiarate.

### Stato tecnico da verificare
Il codice di base contiene già implementazione per messaggi privati nella tabella `rs_scrollchat_messages`, inclusi caricamento/invio e test relativi a modifica/richiamo messaggi. Questo non certifica che la chat sia completa nell'interfaccia mobile, che la ricerca utenti e l'avvio conversazione siano rifiniti, né che foto/video in DM e swipe gallery siano implementati e collaudati. Verificare codice e schema correnti prima di aggiungere nuove tabelle o storage.

### Regole e test
- Non creare chat finte o interlocutori demo.
- RLS deve garantire che solo i partecipanti autorizzati possano leggere e scrivere nella conversazione.
- Non esporre allegati privati tramite URL pubblici; usare URL firmati o policy private coerenti.
- Verificare due account reali: invio e ricezione testo, foto, video, apertura conversazione dopo riavvio e permessi.
- Testare swipe orizzontale su Android e assicurarsi che non blocchi lo scroll verticale.
- Nessuna modifica DB/Auth/Storage senza prima ispezionare schema e policy e ottenere autorizzazione esplicita se serve una modifica.

### Sequenza
Dopo aver chiuso la PR #579 e il flusso di creazione media, ispezionare l'implementazione DM già esistente; completare prima la chat testo tra due account, poi allegati foto/video, poi swipe/viewer e collaudo mobile. Aggiornare la Master con commit e prove reali.

| Data | Riferimento | Modifica | Verifica / stato |
|---|---|---|---|
| 16-12-2026 | Screenshot chat fornito dall'utente | Requisiti DM, invio foto/video, viewer e swipe orizzontale | Specifiche salvate; chat base presente nel codice ma DM media/swipe e test su due account NON VERIFICATI |
