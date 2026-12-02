# RiverSSAI Independent Runtime

Runtime persistente locale composto da RiverDB (PostgreSQL), Ollama, API e worker RiverSSAI e worker RiverCommander. Database, modelli e ledger vivono in volumi Docker nominati.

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

Al primo avvio viene creato `infra/river-ai/.env` con credenziali casuali. Non condividerlo e non inserirlo in Git. L'API è pubblicata solo su `127.0.0.1:8787`; Ollama non espone porte sull'host.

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
