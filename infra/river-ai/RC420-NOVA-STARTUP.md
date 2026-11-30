# RC420 — Avvio semplice di Nova (RiverSSAI)

Prerequisiti: Python 3.11+ e Ollama installati, con un modello locale già scaricato.

Da questa cartella, esegui:

```bash
bash start-nova.sh
```

Il launcher:
- crea il bundle di identità locale sintetico se non esiste;
- avvia Ollama, se installato ma non già in ascolto;
- controlla che il modello configurato sia già presente;
- avvia RiverSSAI sul loopback.

Default: modello `qwen2.5:3b`, Ollama `127.0.0.1:11434`, runtime RiverSSAI `127.0.0.1:8765`.

Non installa software, non scarica modelli, non modifica credenziali esterne, non avvia servizi pubblici e non esegue comandi generati dall'AI. Se manca il modello, si ferma e indica il requisito.

Per interrompere il runtime: CTRL+C.
