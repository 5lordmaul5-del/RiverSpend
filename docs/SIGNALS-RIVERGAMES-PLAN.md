# RiverGames — specifica tecnica per RiverSpaceSignals

## Obiettivo
Integrare giochi dentro una conversazione RiverSpaceSignals. La chat resta utilizzabile durante la partita; il gioco può essere ridotto in una scheda compatta e ripreso senza perdere lo stato.

## Esperienza utente
1. Dalla chat si apre **🎮 Giochiamo?**.
2. Si sceglie un gioco e il tipo di avversario: contatto, matchmaking casuale oppure River AI.
3. Per un contatto viene inviato un invito nella conversazione. Il destinatario può accettare o rifiutare.
4. Con l'accettazione si crea una sessione associata alla conversazione. Entrambi vedono il tavolo nella chat.
5. **Riduci / Standby** nasconde il tavolo ma mantiene la sessione. Un indicatore mostra il cui turno è e permette di riaprire la partita.
6. La sessione si ripristina dopo refresh, cambio schermata o riconnessione. Le partite a turni non scadono finché i partecipanti non le chiudono; le partite arcade possono avere timeout configurabile.
7. Ogni partecipante può abbandonare, chiedere la rivincita o invitare altri giocatori se il gioco supporta più partecipanti.

## Catalogo e priorità

### Fase 1 — giochi a turni, facili da verificare
- Tris
- Dama
- Scacchi
- Forza 4
- Battaglia navale
- Memory
- Domino

### Fase 2 — carte e tavoli
- Scala Quaranta
- Poker sociale
- Altri giochi di carte e giochi di parole/quiz

Poker e giochi di carte partono esclusivamente in modalità sociale: gettoni virtuali senza valore monetario, senza acquisto, prelievo, premi convertibili o puntate in denaro. Qualunque modalità con denaro o premi di valore richiederebbe una valutazione legale e autorizzazioni specifiche prima di essere considerata.

### Fase 3 — arcade e cooperativa
- Space Invaders Duo: due giocatori sullo stesso obiettivo.
- Space Invaders Squad: squadra con più partecipanti.
- Modalità competitiva uno contro uno e classifiche solo dopo controlli anti-abuso e anti-cheat.

## Avversari e matchmaking
- **Contatto:** invito diretto nella chat.
- **Casuale:** coda volontaria, con preferenza per gioco, lingua e modalità; nessun abbinamento automatico senza consenso.
- **River AI:** avversario per giochi compatibili. Il motore di gioco convalida sempre le mosse; l'AI suggerisce o sceglie mosse ma non può modificare direttamente lo stato senza validazione.
- Per giochi cooperativi, l'AI può occupare un posto libero se la modalità lo prevede.

## Architettura dati proposta
Tabelle additive, separate dai messaggi ordinari:
- `rs_signals_game_sessions`: id, game_key, conversation_id, status (invited/active/paused/completed/cancelled), mode (friend/random/ai), created_by, current_turn_user_id, state_version, game_state JSONB, created_at, updated_at, expires_at.
- `rs_signals_game_players`: session_id, user_id, seat, player_type (user/ai), status, joined_at, left_at.
- `rs_signals_game_events`: id, session_id, actor_user_id, event_type, payload JSONB, state_version, created_at. Registro append-only per mosse, inviti, pause e risultati.
- `rs_signals_game_queue`: user_id, game_key, mode, preferences JSONB, queued_at; accesso e rimozione esclusivamente tramite funzioni server-side.

## Sicurezza e correttezza
- RLS su tutte le tabelle: solo i partecipanti possono leggere una sessione; le mosse sono accettate solo da un partecipante autorizzato e nel proprio turno.
- Le mosse vengono validate sul server contro le regole del gioco e la versione dello stato (concorrenza/anti-duplicazione).
- Non fidarsi dello stato inviato dal browser. Salvare evento e nuovo stato in un'unica transazione RPC.
- Matchmaking casuale tramite RPC/server, mai tramite lettura libera della coda.
- Rate limit per inviti e mosse; blocco/segnalazione e uscita immediata dal matchmaking.
- Le partite sono indipendenti dalla cifratura ENIGMA della chat: non inserire lo stato completo della partita nei messaggi cifrati o nei messaggi ordinari. L'invito può essere notificato in chat, mentre la sessione usa autorizzazioni proprie.
- Nessun accesso a denaro reale, carte di pagamento o RiverMoney nella prima versione.

## Standby e continuità
La UI mantiene un pannello partita espandibile sopra o sotto la conversazione. Ridurre il pannello non mette automaticamente in pausa il gioco: nei giochi a turni il turno resta disponibile; negli arcade la pausa viene coordinata con tutti i giocatori. Le sessioni vengono ricaricate dal server al ritorno nella chat.

## Strategia di rilascio
1. Definire schema, RPC atomiche e policy RLS; testare con utenti fittizi/locali.
2. Implementare lobby, invito, accetta/rifiuta, standby e ripristino.
3. Consegnare Tris e Forza 4 come primi giochi end-to-end; poi Dama e Scacchi con motori di regole verificati.
4. Aggiungere matchmaking casuale dopo test anti-abuso.
5. Aggiungere River AI per ogni gioco dopo la validazione delle mosse.
6. Aggiungere giochi di carte e arcade cooperativi in rilasci separati.

## Criteri di completamento
- Due account distinti possono invitarsi, accettare e giocare in tempo reale.
- Entrambi vedono la stessa sequenza di mosse; mosse fuori turno o illegali vengono rifiutate.
- Standby, refresh e riconnessione non perdono la partita.
- Un utente non partecipante non può leggere né modificare la sessione.
- Matchmaking casuale è opt-in e non espone dati personali.
- Test automatici coprono turni, mosse illegali, concorrenza, disconnessione, abbandono e ripristino.
- Nessuna migrazione viene applicata al database reale senza autorizzazione esplicita.
