# RiverSSAI Android (Termux) — preparazione controllata

Questa procedura prepara Android/Termux con un unico script. **Non è ancora un runtime completo** e non avvia il core Docker: PostgreSQL, Ollama e l'API standalone attuale non sono portati automaticamente su Android.

## Avvio
Da Termux, nella directory del repository:
```bash
bash infra/river-ai/android-bootstrap.sh
```

Lo script installa i pacchetti standard disponibili in Termux (Git, Node.js, Python, toolchain, OpenSSL, curl) e tenta di installare `llama-cpp` soltanto se il repository Termux configurato lo dichiara disponibile.

## Vincoli e prossimi passi
- Android non è un host Docker Desktop/Engine standard.
- Non scaricare modelli grandi senza controllare RAM, spazio libero e compatibilità CPU.
- Questo script non crea token, non avvia server esposti, non modifica repository Git, non tocca dati RiverSpend.
- Il porting runtime deve sostituire/isolarsi da PostgreSQL (SQLite o altro backend testato) e integrare un runtime inferenza compatibile; i test su Android devono essere eseguiti sul dispositivo prima di dichiarare il porting completato.
- Non usare Termux da fonti obsolete: preferire F-Droid o la distribuzione GitHub ufficiale.

