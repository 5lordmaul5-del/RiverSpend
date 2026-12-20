# RiverAPI — specifica iniziale

## Scopo
RiverAPI espone API versionate per applicazioni RiverSpend e clienti aziendali. Il gateway deve autenticare ogni richiesta, autorizzare il progetto, applicare quote e registrare il consumo senza esporre segreti.

## Ciclo delle chiavi
1. Un utente con ruolo autorizzato crea una chiave per un progetto.
2. Il server mostra il token completo una sola volta.
3. Il database conserva solo prefisso di ricerca e hash SHA-256 del token.
4. Ad ogni richiesta il server cerca per prefisso e verifica l'hash con confronto constant-time.
5. Il server controlla tenant, progetto, scope, scadenza, revoca e stato dell'organizzazione.
6. La chiave viene revocata immediatamente quando richiesto; non si modifica il token esistente.

Il modulo `server/rivercloud-api-keys.mjs` fornisce già creazione, estrazione prefisso e verifica locale. Non è ancora un endpoint HTTP e non sostituisce la verifica database e autorizzazioni.

## Regole API
- Token in header `Authorization: Bearer ...`; mai in URL, query string o log.
- TLS obbligatorio per ogni ambiente remoto.
- Chiavi separate per progetto e ambiente; scope minimi.
- Rate limit per tenant, progetto e chiave.
- Budget massimo e soglie di allarme; comportamento fail-closed in caso di stato quota sconosciuto.
- Idempotency key per operazioni che creano risorse o avviano job.
- Correlation ID e audit log senza segreti né payload sensibili.
- Versionamento sotto `/v1`; errori JSON stabili e documentati.

## Quote e contabilizzazione
Registrare almeno richieste, token input/output, byte archiviati, byte trasferiti e millisecondi di calcolo. Distinguere misurazione tecnica e fatturazione: il ledger d'uso non deve essere trattato come documento fiscale. Definire unità, arrotondamenti, valuta, retention e regole di rettifica prima di fatturare.

## Endpoint previsti (non ancora implementati)
- `POST /v1/projects/:projectId/keys` — crea una chiave.
- `GET /v1/projects/:projectId/keys` — elenco metadati, token mascherati.
- `DELETE /v1/projects/:projectId/keys/:keyId` — revoca.
- `GET /v1/usage` — consumi filtrati per intervallo e progetto.
- `GET /v1/projects` — progetti accessibili all'utente autenticato.

## Criteri prima del pilota
Testare isolamento tenant, revoca, scadenza, scope, rate limit, replay/idempotenza, audit, rotazione, perdita database, backup e ripristino. Nessuna chiave di produzione deve essere creata o mostrata in log.
