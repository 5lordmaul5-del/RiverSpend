# Nova RiverSSAI locale per RiverSignals

Questa prima integrazione sostituisce il provider AI esterno usato dall'assistente Signals con inferenza locale Ollama. Espone soltanto Nova per scrittura, traduzione, sintesi e orientamento nelle funzioni di Signals.

## Confini di sicurezza

- Il runtime accetta richieste solo con un bearer token server-to-server di almeno 32 caratteri.
- Il token non deve mai essere inserito nel browser o in variabili pubbliche.
- Il runtime non legge la memoria RiverSSAI del proprietario, profili, conversazioni o allegati.
- La cronologia ricevuta vale per la singola richiesta e non viene salvata dal runtime.
- Il runtime non esegue azioni, pagamenti, invii di messaggi o operazioni amministrative.
- Il servizio deve restare su loopback o su una rete Docker privata.
- Se Ollama non è disponibile, la richiesta fallisce in modo esplicito. Non esiste fallback a Groq, OpenAI o ChatGPT.

## Avvio locale

Prerequisiti: Node.js 22 o superiore e Ollama installato e avviato.

    ollama pull qwen2.5:7b
    export RIVER_SSAI_SIGNALS_TOKEN="$(openssl rand -hex 32)"
    export RIVER_SSAI_LOCAL_MODEL="qwen2.5:7b"
    export RIVER_SSAI_LOCAL_URL="http://127.0.0.1:11434/v1/chat/completions"
    node server/river-ssai-signals.mjs

Verifica del servizio:

    curl http://127.0.0.1:8788/health
    curl http://127.0.0.1:8788/ready

## Collegamento del gateway Next.js

Configurare esclusivamente lato server:

- RIVER_SSAI_SIGNALS_URL=http://127.0.0.1:8788 quando gateway e runtime condividono la stessa macchina.
- RIVER_SSAI_SIGNALS_TOKEN con lo stesso token generato per il servizio.
- NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY restano necessari per verificare la sessione utente nell'attuale versione di Signals.

Se gateway e runtime sono in container separati, usare il nome DNS del servizio sulla rete Docker privata, non localhost. Non pubblicare la porta 8788 su Internet.

## Limiti della prima fase

Questa integrazione rende locale il motore AI di Nova, ma non elimina ancora la dipendenza di Signals da Supabase per account, messaggi, realtime e allegati. L'autenticazione utente sarà migrata a RiverCloud in una fase separata e con test di migrazione.

Il runtime deve essere avviato e collaudato sulla macchina che ospiterà Signals prima di dichiarare Nova operativa per gli utenti. La build dell'app da sola non dimostra che Ollama sia attivo o raggiungibile.
