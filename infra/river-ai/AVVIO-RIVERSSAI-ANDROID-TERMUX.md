# Avvio RiverSSAI su Android / Termux

Guida alla prima accensione locale. Non richiede Vercel, Supabase o credenziali cloud.

## Prerequisiti
- Android con Termux.
- Python 3.11+.
- Ollama (o backend compatibile) già installato e avviato, con endpoint locale raggiungibile.
- Modello locale già presente. Default: `qwen2.5:3b`. Il launcher non scarica modelli.

## Avvio
1. In Termux, raggiungere la cartella `infra/river-ai` del repository.
2. Eseguire:
   ```bash
   bash start-nova.sh
   ```
3. Il launcher genera identità sintetiche temporanee, controlla backend e modello, quindi avvia RiverSSAI in loopback.
4. Lasciare attiva la sessione. Interrompere con CTRL+C.

## Smoke test in una seconda sessione Termux
Con il runtime attivo, aprire un'altra sessione Termux, raggiungere la stessa cartella e lanciare:
```bash
set -a
source .riverssai-dev.env
set +a
python3 rc421_live_smoke.py
```
Controlla health, risposta del modello, salvataggio memoria e seconda inferenza dopo il salvataggio. Non pretende che il modello riproduca una stringa esatta.

## Diagnostica
```bash
set -a
source .riverssai-dev.env
set +a
python3 rc419_readiness.py
```

## Limiti e sicurezza
- Runtime solo loopback.
- Task consentiti limitati a operazioni sintetiche.
- Nessuna azione esterna, pagamento, deployment o credential cloud.
- CI verde significa test automatizzati superati; l'inferenza reale su Android è provata solo eseguendo lo smoke test sul dispositivo.
- Non condividere né committare `.riverssai-dev.env`.
