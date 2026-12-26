# RiverSSAI worker — modelli propri

Runtime indipendente di RiverSSAI su modello locale (Ollama), senza limiti di
quota di provider esterni. Il core su Vercel lo chiama tramite il gateway
standalone gia presente nel codice.

## Avvio sul server

1. Installa Ollama sul server e scarica il modello: `ollama pull qwen2.5:7b-instruct`
2. Avvia il worker con token admin e modello scelti:

```bash
RIVER_AI_ADMIN_TOKEN='<token lungo casuale, mai in chat o nel repo>' \
RIVER_AI_LOCAL_MODEL='qwen2.5:7b-instruct' \
node server.mjs
```

## Collegamento dal core Vercel (progetto river-spend)

Variabili d'ambiente:

- `RIVER_AI_BACKEND=standalone`
- `RIVER_AI_STANDALONE_URL=https://<dominio-o-tunnel-del-worker>`
- `RIVER_AI_ADMIN_TOKEN=<stesso token del worker>`

Senza queste variabili il core continua a usare Groq: il passaggio e
reversibile in qualsiasi momento rimuovendo `RIVER_AI_BACKEND`.

## Note operative

- Il worker va esposto solo via HTTPS (reverse proxy o tunnel) e accetta
  richieste solo con il token admin.
- Modello 7B su CPU: risposte in decine di secondi. Su GPU: pochi secondi.
  Per la Squadra grande usare un modello piccolo per gli specialisti
  (`RIVER_AI_LOCAL_MODEL_SMALL`) e quello principale per la sintesi Nova.
- Nessun dato utente viene salvato dal worker; la memoria resta nel core.
