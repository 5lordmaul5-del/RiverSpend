# Avvio RiverSSAI su Android / Termux

Guida pratica alla prima accensione locale. Non richiede Vercel, Supabase o credenziali cloud.

## 1. Prerequisiti
- Android e Termux.
- Python 3.11+ e curl.
- Un server inferenza locale: Ollama oppure llama.cpp server (OpenAI-compatible).
- Modello già installato/localmente disponibile. Il launcher **non scarica** modelli.

> Su Android, non presumere che Ollama sia installato o funzionante. Se usi llama.cpp, avvia il server manualmente nella sessione Termux dedicata al modello.

## 2. Avvia il server del modello
- **Ollama**: avvia il server Ollama e verifica che risponda su `http://127.0.0.1:11434/api/tags`, con il modello configurato (default `qwen2.5:3b`).
- **llama.cpp**: avvia `llama-server` con il tuo file GGUF e porta 8080, ad esempio:
  ```bash
  llama-server -m /percorso/al/modello.gguf --host 127.0.0.1 --port 8081
  ```
  Il comando è indicativo: percorso, binario e opzioni dipendono dall'installazione locale.

## 3. Controllo rapido del telefono (facoltativo, read-only)

Prima dell'avvio, puoi eseguire un controllo rapido dei binari, memoria disponibile e endpoint loopback:

```bash
bash infra/river-ai/termux-preflight.sh
```

Il controllo include llama.cpp sulle porte 8080/8081 e l'health RiverSSAI sulla 8765. Non installa nulla e non modifica configurazioni.

## 4. Avvio Nova (comando unico dalla radice)
Nella sessione Termux, entra nella cartella principale del repository RiverSpend (quella che contiene `start-nova.sh`) ed esegui:

```bash
bash start-nova.sh
```

Il launcher principale delega automaticamente al launcher RiverSSAI interno. Non occorre spostarsi in `infra/river-ai`.

Per llama.cpp, se il rilevamento automatico non è sufficiente, prima imposta:
```bash
export RIVERSSAI_MODEL_BACKEND=llama.cpp
export RIVERSSAI_MODEL_URL=http://127.0.0.1:8081
```
Per Ollama:
```bash
export RIVERSSAI_MODEL_BACKEND=ollama
export RIVERSSAI_MODEL_URL=http://127.0.0.1:11434
```

Il launcher genera identità sintetiche temporanee, controlla il server/modello e avvia il runtime locale. Lascia la sessione attiva. CTRL+C interrompe il runtime.

## 5. Diagnostica rapida (Nova Doctor)

Il launcher esegue automaticamente Nova Doctor prima di avviare il runtime, usando le impostazioni normalizzate del modello. Per un controllo separato, nella seconda sessione Termux esegui:

```bash
set -a
source .riverssai-dev.env
set +a
python3 nova-doctor.py
```

Il diagnostico controlla endpoint e health senza inferenze, senza token e senza modificare dati.

## 6. Verifica inferenza e memoria
Con RiverSSAI in esecuzione, apri una seconda sessione Termux, torna alla stessa cartella e lancia:

```bash
set -a
source .riverssai-dev.env
set +a
python3 rc421_live_smoke.py
```

Il test verifica health, risposta AI reale, salvataggio memoria e una seconda inferenza. Non valuta la qualità del richiamo letterale.

## 7. Diagnostica
Nella seconda sessione:

```bash
set -a
source .riverssai-dev.env
set +a
python3 rc419_readiness.py
```

## Limiti e sicurezza
- Runtime esposto solo su loopback.
- Task permessi limitati a operazioni sintetiche.
- Nessuna azione esterna, pagamento, deployment o credenziale cloud.
- CI verde è prova dei test automatizzati, non dell'inferenza sul dispositivo.
- Non condividere né committare `.riverssai-dev.env`.
