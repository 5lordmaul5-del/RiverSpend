# RiverSpend Self-Hosted Core — RiverCloud + RiverSSAI + RiverCommander

This unified local stack reuses **one RiverDB PostgreSQL instance** and adds RiverGit (Forgejo) and RiverCloud object storage (MinIO) alongside the existing RiverSSAI API, Ollama inference, and RiverCommander worker. It avoids starting a second PostgreSQL server for the cloud layer.

## Local services

- RiverDB PostgreSQL: private Docker network; persistent named volume.
- RiverSSAI API: `http://127.0.0.1:8787` (owner-token protected `/v1` API).
- Ollama: private; no host port published; model download uses its separate outbound network.
- RiverCommander worker: private; persists its ledger in a named volume.
- RiverGit Forgejo: `http://127.0.0.1:3001` and SSH `127.0.0.1:2222`; uses its own `forgejo` database inside RiverDB.
- RiverCloud MinIO: S3 API `http://127.0.0.1:9000`, console `http://127.0.0.1:9001`.

All published ports bind to loopback only. These endpoints are accessible from the same PC, not from the public Internet. Forgejo and MinIO credentials are generated/stored in the private `infra/river-ai/.env`; never commit that file. PostgreSQL init scripts run only when the database volume is first created. On an existing volume, the `forgejo` database must be created with a deliberate, backed-up migration before starting Forgejo; do not delete the volume to force initialization.


Runtime persistente locale: RiverDB, Ollama, API/worker RiverSSAI, RiverCommander, RiverGit e RiverCloud. Database, repository Forgejo, oggetti MinIO, modelli e ledger vivono in volumi Docker nominati.

## Requisiti e avvio

- Linux server/workstation sempre accesa con Docker Engine e Docker Compose plugin.
- `age` per backup cifrati; `cron` per la pianificazione automatica.
- Per il modello predefinito `qwen2.5:7b`: indicativamente 16 GB RAM disponibili e spazio disco per immagini e pesi. Su hardware limitato imposta `RIVER_AI_LOCAL_MODEL=qwen2.5:0.5b` in `.env`.
- Internet serve al primo download delle immagini e del modello.

Dalla root del repository:

```bash
bash infra/river-ai/start.sh
bash infra/river-ai/status.sh
```

Al primo avvio viene creato `infra/river-ai/.env` con credenziali casuali. Non condividerlo e non inserirlo in Git. L'API è pubblicata solo su `127.0.0.1:8787`; RiverGit usa `127.0.0.1:3001`/`2222`, MinIO `127.0.0.1:9000`/`9001`; Ollama non espone porte sull'host.

## RiverSSAI Rescue Network (local-first)

RiverSSAI always attempts its own Ollama model first. Only if local inference fails does the rescue router try configured providers in the order set by `RIVER_AI_RESCUE_ORDER`. The current adapters include Groq, Anthropic Messages API, OpenAI, Gemini's OpenAI-compatible endpoint, and a configurable OpenAI-compatible endpoint for hosted Meta models.

External providers are **disabled by default**, even if keys and model names are present. `RIVER_AI_RESCUE_ENABLED=false` is the default. Only set it to `true` after explicitly choosing to permit external API calls and possible charges. Empty API keys/model names also mean that provider is skipped; no credentials are generated, requested, or stored by the application. Add keys only to the private `.env` file (never commit it). Provider calls require Internet access, use bounded timeouts, and may incur charges under the provider's own account. Set spending limits at each provider before enabling it. Model/provider changes do not replace RiverSSAI memory, agent registry, or RiverCommander.

Example configuration (fill only providers you actually have enabled):

```dotenv
RIVER_AI_RESCUE_ENABLED=false
RIVER_AI_RESCUE_ORDER=groq,anthropic,openai,gemini,meta
RIVER_AI_GROQ_API_KEY=
RIVER_AI_GROQ_MODEL=
RIVER_AI_ANTHROPIC_API_KEY=
RIVER_AI_ANTHROPIC_MODEL=
RIVER_AI_OPENAI_API_KEY=
RIVER_AI_OPENAI_MODEL=
RIVER_AI_GEMINI_API_KEY=
RIVER_AI_GEMINI_MODEL=
RIVER_AI_META_API_KEY=
RIVER_AI_META_MODEL=
RIVER_AI_META_URL=
```

The `meta` adapter requires an explicit `RIVER_AI_META_URL`, model ID and API key for an OpenAI-compatible endpoint. No Meta endpoint is assumed or contacted by default. This is a hosted API, not a local copy of Meta model weights. If all providers fail, RiverSSAI returns a controlled error and the worker records the job failure for its existing retry policy. This is not an Internet-independent failover: external providers cannot help during a complete network outage. Local Ollama remains the offline path.

## Backup cifrato

Installa age (Ubuntu/Debian: `sudo apt-get install age`), poi crea una coppia di chiavi:

```bash
bash infra/river-ai/backup-keygen.sh
```

Per impostazione predefinita le chiavi sono in `~/.config/riverspend/backup-keys/`. Copia subito `identity.txt` (chiave privata) su due supporti offline separati e custodiscila: senza quella chiave i backup non sono recuperabili. La chiave pubblica `recipient.txt` resta sul server.

Esegui un backup manuale:

```bash
bash infra/river-ai/backup.sh
```

Ogni archivio `.tar.gz.age` è cifrato con age e contiene:
- dump consistente di RiverDB (PostgreSQL custom format);
- snapshot coerente del ledger JSONL di RiverCommander;
- copia cifrata della configurazione runtime `.env` (password e token inclusi);
- inventario dei modelli Ollama e manifest;
- checksum interni, più SHA-256 esterno.

Lo script verifica automaticamente decrittazione e checksum prima di dichiarare il backup riuscito. I backup sono conservati in `infra/river-ai/backups/` con permessi restrittivi; la retention predefinita elimina gli archivi oltre 30 giorni. Cambiala con `RIVER_BACKUP_RETENTION_DAYS`. I pesi del modello non vengono copiati: sono ricostruibili riscaricando il modello indicato nell'inventario.

### Pianificazione giornaliera

Dopo aver creato la coppia di chiavi, copiato la chiave privata offline e verificato le copie (la chiave pubblica deve restare sul server):

```bash
bash infra/river-ai/backup-schedule.sh
```

Installa un job cron idempotente alle 03:15 (ora locale) e registra il log in `infra/river-ai/backups/backup.log`. Per rimuoverlo:

```bash
bash infra/river-ai/backup-schedule.sh --remove
```

Il server deve essere acceso, Docker attivo e il servizio cron in esecuzione. Controlla periodicamente che nuovi archivi vengano creati e copia i backup fuori dal server: una copia sullo stesso disco non protegge da guasto o furto.

## Ripristino verificato

Conserva anche la chiave privata su un supporto offline. Per ripristinare:

```bash
RIVER_BACKUP_KEY_DIR="$HOME/.config/riverspend/backup-keys" \
  bash infra/river-ai/restore.sh infra/river-ai/backups/river-backup-DATA.tar.gz.age
``

Lo script controlla SHA-256, autenticità age, struttura e checksum interni prima di toccare i dati. Poi richiede di digitare `RESTORE` (oppure, per un'esecuzione automatizzata consapevole, `RIVER_BACKUP_CONFIRM=RESTORE`). Il ripristino sostituisce i dati correnti di RiverDB e il ledger Commander. La configurazione inclusa nel backup viene estratta in `infra/river-ai/.env.recovered` con permessi 600, senza sovrascrivere il file `.env` attivo. Valuta la configurazione recuperata prima di un ripristino su una macchina nuova.

Al termine API e worker vengono riavviati e lo script attende le verifiche `/health` e `/ready`. Se la macchina è stata sostituita, avvia prima lo stack con Docker e il file `.env` corretto; quindi ripristina il backup. Il modello Ollama viene riscaricato se non è presente.

**Non usare `docker compose down -v`: cancella i volumi persistenti.** Il backup è indipendente dai volumi ma la chiave privata deve essere custodita separatamente.

## Accodare un task a RiverCommander

```bash
docker compose --env-file infra/river-ai/.env -f infra/river-ai/docker-compose.yml run --rm --entrypoint node rivercommander-worker scripts/rivercommander-enqueue.mjs '{"id":"task-demo-001","title":"Test RiverSpend","description":"Test del flusso locale","task":"Analizza lo stato del runtime e restituisci un rapporto breve","agentKey":"nova","priority":1}'
```

## Limiti

- Runtime indipendente da ChatGPT, Supabase e Vercel, ma richiede una macchina Docker sempre accesa.
- Il bootstrap non pubblica l'API su Internet e non configura dominio o accesso remoto.
- La pianificazione cron non è installata automaticamente: va attivata con lo script indicato.
- I pesi Ollama sono ricostruibili, non inclusi negli archivi per evitare backup di diversi GB.
