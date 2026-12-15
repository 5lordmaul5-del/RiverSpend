# RiverSSAI — prenotazioni TheFork

## Obiettivo
Consentire a Nova di raccogliere una richiesta in linguaggio naturale, verificare i dati, mostrare un riepilogo e, solo dopo conferma esplicita, inviare la prenotazione tramite TheFork B2B API.

## Stato implementato in questa fase
- Endpoint server-side autenticato: `POST/GET /api/river-ai/actions/thefork`.
- Autorizzazione server-side tramite sessione Supabase e controllo proprietario RiverSpend.
- Token OAuth2 Client Credentials TheFork con cache in memoria e margine di rinnovo.
- Lettura delle date disponibili per un ristorante configurato e numero di persone.
- Creazione prenotazione solo con `action: "book"` e `confirmed: true`.
- Esito dichiarato confermato soltanto se TheFork restituisce `status: "RECORDED"`; gli altri stati restano in attesa/non confermati.
- Nova ha istruzioni per non inventare disponibilità e non dichiarare conferme non verificate.

## Variabili server richieste
- `THEFORK_CLIENT_ID`
- `THEFORK_CLIENT_SECRET`
- `THEFORK_RESTAURANT_UUID`

Non inserire questi valori nel browser, nel repository o nelle chat. TheFork rilascia le credenziali B2B tramite il proprio processo di partnership. Le API B2B non sono un catalogo pubblico aperto: il ristorante deve essere identificato e autorizzato nel perimetro del contratto.

## Limiti non ancora risolti
- Non è ancora attiva una partnership/credenziale TheFork per RiverSpend.
- Non è implementata la ricerca pubblica di ristoranti per nome/città: il connettore usa un UUID configurato. La selezione di un ristorante come BetterSushi deve essere verificata e associata all'UUID ufficiale con autorizzazione.
- L'endpoint di disponibilità restituisce le date disponibili; il flusso conversazionale deve ancora integrare la lettura dei singoli orari e la scelta guidata prima della prenotazione.
- La UI chat non invoca ancora automaticamente questo endpoint come tool: questa PR prepara il connettore server-side e le regole di sicurezza, non il completamento vocale/chat end-to-end.
- Nessuna prenotazione reale è stata inviata o testata.

## Flusso di prodotto richiesto
1. L'utente dice: «Hey River, prenotami un tavolo per tre al BetterSushi di Tortona».
2. Nova chiede data e fascia oraria se mancanti.
3. Il connettore identifica il ristorante autorizzato e legge la disponibilità.
4. Nova presenta le opzioni effettivamente restituite.
5. Nova riepiloga ristorante, data, ora, coperti e dati necessari.
6. Solo dopo un sì esplicito, invia la prenotazione.
7. Nova comunica la conferma solo per `RECORDED`; `REQUESTED` non è una conferma.

## Riferimenti ufficiali
- https://docs.thefork.io/B2B-API/introduction
- https://docs.thefork.io/B2B-API/authentication
- https://docs.thefork.io/B2B-API/API%20specifications/get-v-1-restaurants-id-availabilities
- https://docs.thefork.io/B2B-API/API%20specifications/post-v-1-restaurants-id-reservations
