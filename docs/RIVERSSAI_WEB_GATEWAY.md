# RiverSSAI web gateway

## Scopo

La pagina `/river-ai` può inoltrare le richieste al RiverSSAI Independent Core invece del provider Groq legacy. Il browser parla solo con le API Next.js; l'URL del runtime e il token amministratore restano esclusivamente lato server.

## Variabili server

Configurare nell'ambiente Preview Vercel (mai con prefisso `NEXT_PUBLIC_`):

- `RIVER_AI_BACKEND=standalone`
- `RIVER_AI_STANDALONE_URL=https://<endpoint-privato-o-tunnel-autenticato>`
- `RIVER_AI_ADMIN_TOKEN=<lo-stesso-token-del-runtime, almeno-32-caratteri>`

Il runtime deve ascoltare sull'endpoint raggiungibile da Vercel e mantenere il controllo Bearer token su `POST /v1/chat`. Non esporre PostgreSQL o Ollama su Internet.

## Verifica

Dopo la configurazione, accedere a `/river-ai` con l'account proprietario. La pagina chiama `GET /api/river-ai/ready`, che verifica sessione, autorizzazione proprietario e stato `GET /ready` del runtime. La chat passa da `POST /api/river-ai/chat` a `POST /v1/chat`.

Se il runtime non è raggiungibile, la pagina mostra lo stato non pronto e l'invio in modalità standalone restituisce un errore esplicito; non deve dichiarare Nova operativa.

## Limite infrastrutturale importante

Un runtime avviato su Termux con indirizzo `127.0.0.1` è raggiungibile soltanto dal dispositivo Android stesso. Una funzione serverless Vercel non può chiamare il localhost del telefono. Per il collaudo web reale serve quindi un endpoint raggiungibile in modo sicuro dalla Preview: rete privata supportata dall'hosting oppure tunnel autenticato e limitato. Non usare un tunnel pubblico senza autenticazione, non aprire le porte di PostgreSQL/Ollama e non inserire il token nel browser.

## Stato della persistenza

Il runtime salva le coppie domanda/risposta nella tabella delle memorie RiverSSAI. Questo non equivale ancora a una cronologia conversazioni con thread, titoli, rinomina, fissaggio, eliminazione o sincronizzazione multi-dispositivo. La pagina esistente conserva inoltre una copia locale in `localStorage`. La persistenza delle conversazioni per thread è un lavoro separato e resta da implementare e collaudare.

## Confini di rilascio

Questa modifica è isolata su un branch/Preview. Non modifica `main`, non esegue merge e non effettua deploy in produzione.
