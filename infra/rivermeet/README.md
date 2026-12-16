# RiverMeet — motore proprietario indipendente

## Obiettivo

RiverMeet è il servizio di comunicazione in tempo reale di RiverSpend. Deve poter gestire chiamate audio/video di gruppo senza LiveKit Cloud, SDK LiveKit, token LiveKit o server LiveKit.

Il progetto mantiene WebRTC come standard interoperabile. Il media server sarà un SFU RiverMeet sviluppato e gestito da RiverSpend, usando componenti di protocollo open source (prima scelta da valutare: Pion WebRTC). Questo evita di confondere “software open source ospitato da noi” con “motore proprietario”: il piano è possedere il codice applicativo SFU, il signaling, il controllo stanze, la sicurezza e l'infrastruttura; le librerie di protocollo restano dipendenze dichiarate e sostituibili.

## Stato iniziale verificato

- SpaceSignals monta `components/SignalsGroupMeeting.js`.
- Il browser carica LiveKit Client da CDN.
- `pages/api/signals/group-meeting-token.js` firma JWT con `LIVEKIT_API_KEY` e `LIVEKIT_API_SECRET`.
- Il client si connette a `LIVEKIT_URL` / `NEXT_PUBLIC_LIVEKIT_URL`.
- La membership del gruppo è verificata dal backend prima di emettere il token.
- Moderazione e controllo tracce sono già separati in endpoint server.
- Non è stato trovato un deployment di un media server RiverMeet proprietario. Quindi oggi la videoconferenza multipla dipende da LiveKit.

## Architettura target

1. **RiverMeet Signaling (Go)** — autenticazione derivata dalla sessione SpaceSignals, creazione/join/leave stanze, presenza, negoziazione SDP/ICE, eventi di partecipante e moderazione. Nessuna chiave admin nel browser.
2. **RiverMeet SFU (Go)** — inoltro selettivo delle tracce audio/video ai partecipanti, gestione publisher/subscriber, simulcast quando supportato, feedback congestion control e riconnessione. Nessun servizio LiveKit.
3. **RiverMeet ICE** — STUN/TURN sotto controllo RiverSpend; TURN/TLS su 443 per reti restrittive. Credenziali TURN temporanee, mai segreti statici nel client.
4. **RiverMeet Gateway/API** — autorizza l'accesso a una stanza controllando membership attiva e ruolo; produce credenziali RiverMeet brevi e limitate a stanza/identità.
5. **RiverMeet Operations** — metriche, health/readiness, limiti partecipanti, rate limit, log minimizzati, allarmi e procedure di backup/configurazione.

## Contratto API previsto

- `POST /v1/rooms/{conversationId}/join` — verifica sessione e membership, restituisce roomId, identity e credenziali temporanee RiverMeet.
- `POST /v1/rooms/{conversationId}/leave` — chiude la sessione del partecipante.
- `GET /v1/rooms/{conversationId}/events` — presenza/eventi tramite WebSocket (endpoint WebSocket dedicato nella realizzazione).
- `POST /v1/rooms/{conversationId}/moderation` — mute/remove, solo owner/admin verificati.
- `GET /health` e `GET /ready` — stato processo e dipendenze.

Il trasporto di signaling definitivo sarà WebSocket con messaggi versionati; SDP/ICE e media non devono passare da Supabase Realtime.

## Piano di sostituzione senza interruzione

1. **Fondazione** — definire protocollo, threat model, configurazione, metriche e test automatici.
2. **SFU locale** — implementare un prototipo Go eseguibile solo su loopback, senza endpoint pubblico e senza credenziali di produzione.
3. **Test automatici** — due publisher e più subscriber; join/leave; mute; perdita e ripristino rete; autorizzazioni; isolamento tra stanze.
4. **Ambiente staging** — server dedicato, TLS, TURN, firewall, quote e monitoraggio. Nessuna spesa o provisioning senza approvazione.
5. **Adattatore SpaceSignals** — sostituire il client LiveKit con client WebRTC RiverMeet mantenendo UI, inviti e ruoli.
6. **Collaudo multi-dispositivo** — 2, 3, 5 e 10 dispositivi; misurare latenza, CPU, banda, qualità e riconnessioni.
7. **Rimozione LiveKit** — eliminare CDN, JWT LiveKit, env LIVEKIT_* e endpoint LiveKit solo dopo esito positivo e approvazione del rilascio.

## Requisiti non negoziabili

- Nessun merge/deploy automatico.
- Nessun server acquistato o servizio a pagamento senza approvazione.
- Nessuna falsa dichiarazione di test reale: CI non equivale a test multi-telefono.
- Isolamento rigoroso delle stanze e verifica server-side di ogni azione.
- Audio/video e condivisione schermo con gestione esplicita dei permessi.
- TURN e credenziali temporanee per reti mobili/NAT.
- Nessun segreto API nel client.
- Supporto browser mobile da verificare: in particolare condivisione schermo su Android/iOS non è garantita da tutti i browser.

## Criterio di completamento

RiverMeet sarà indipendente solo quando SpaceSignals non importa LiveKit, non carica il suo SDK, non chiama endpoint LiveKit, e chiamate multiutente superano i test di carico e il collaudo reale su dispositivi attraverso il server RiverMeet.
