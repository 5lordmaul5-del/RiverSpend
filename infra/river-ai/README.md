# RiverSSAI Independent Runtime

Runtime persistente e locale composto da PostgreSQL (RiverDB), Ollama, API RiverSSAI, worker RiverSSAI e worker RiverCommander. I dati del database, i pesi del modello e il ledger Commander vivono in volumi Docker nominati.

## Requisiti

- Linux server o workstation sempre accesa con Docker Engine e Docker Compose plugin.
- Per il modello predefinito `qwen2.5:7b`: indicativamente 16 GB RAM disponibili e spazio disco per immagini e pesi del modello. Hardware meno potente può impostare `RIVER_AI_LOCAL_MODEL=qwen2.5:0.5b` nel file `.env` prima dell'avvio.
- Connessione Internet necessaria solo al primo download delle immagini e del modello.

## Avvio

Dalla root del repository:

```bash
bash infra/river-ai/start.sh
```

Al primo avvio lo script genera `infra/river-ai/.env` con credenziali casuali e permessi restrittivi, poi avvia lo stack. Il servizio Ollama scarica automaticamente il modello configurato nel volume persistente. Non pubblica la porta 11434. L'API è esposta solo su `127.0.0.1:8787`.

**Non condividere il file `.env` e non inserirlo in Git.** Contiene la password DB e il token amministratore.

## Stato e log

```bash
bash infra/river-ai/status.sh
docker compose --env-file infra/river-ai/.env -f infra/river-ai/docker-compose.yml logs -f river-ai river-ai-worker rivercommander-worker
```

`/health` controlla API e database; `/ready` controlla anche che il modello configurato sia presente in Ollama.

## Accodare un task a RiverCommander

Dalla root del repository, sostituire l'ID con un identificatore univoco:

```bash
docker compose --env-file infra/river-ai/.env -f infra/river-ai/docker-compose.yml run --rm --entrypoint node rivercommander-worker scripts/rivercommander-enqueue.mjs '{"id":"task-demo-001","title":"Test RiverSpend","description":"Test del flusso locale","task":"Analizza lo stato del runtime e restituisci un rapporto breve","agentKey":"nova","priority":1}'
```

Il worker Commander preleva il task dal ledger persistente e lo inoltra al worker RiverSSAI; RiverSSAI esegue l'inferenza sul modello Ollama locale e salva lo stato del job in PostgreSQL.

## Arresto e riavvio

```bash
docker compose --env-file infra/river-ai/.env -f infra/river-ai/docker-compose.yml stop
docker compose --env-file infra/river-ai/.env -f infra/river-ai/docker-compose.yml start
```

Non usare `down -v`: cancellerebbe i volumi persistenti (database, modelli e ledger).

## Limiti attuali

- Il runtime è indipendente da ChatGPT, Supabase e Vercel, ma richiede una macchina Docker sempre accesa e accessibile.
- Il bootstrap non pubblica l'API su Internet e non configura un dominio o accesso remoto.
- I dati persistono nei volumi Docker; la perdita del disco host richiede un backup separato, non ancora automatizzato.
- L'avvio e i test CI non equivalgono a un'installazione già eseguita sul server dell'utente.
