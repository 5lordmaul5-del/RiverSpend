# Ultron — configurazione dei provider AI

RiverControl espone una sola interfaccia per Gemini, Claude, OpenAI, Groq e Qwen tramite Vercel AI Gateway. Il browser invia solo l'identificativo del provider; chiavi e modelli sono risolti esclusivamente lato server.

## Variabili server richieste

Configurare nel progetto Vercel (Preview prima di Production):

- `AI_GATEWAY_API_KEY`: chiave AI Gateway del team.
- `ULTRON_MODEL_GEMINI`: ID completo `provider/model` Gemini presente nel catalogo Gateway.
- `ULTRON_MODEL_CLAUDE`: ID completo per Claude.
- `ULTRON_MODEL_OPENAI`: ID completo per OpenAI.
- `ULTRON_MODEL_GROQ`: ID completo per Groq.
- `ULTRON_MODEL_QWEN`: ID completo per Qwen.

Gli ID devono essere copiati dal catalogo aggiornato `https://ai-gateway.vercel.sh/v1/models`; non usare nomi ipotizzati. Non inserire mai chiavi in Git, nel browser, nelle tabelle applicative o in chat.

## Verifica e limiti attuali

- `POST /api/ultron-chat` richiede un JWT Supabase valido e verifica l'utente sul server.
- Le chiamate passano da `https://ai-gateway.vercel.sh/v1/chat/completions`.
- Se manca la chiave o il modello di un provider, l'interfaccia lo segnala senza esporre segreti.
- Questa prima integrazione abilita chat diretta con il modello scelto e conserva il contesto recente nella sessione UI.
- Non abilita ancora confronto parallelo tra più modelli, accesso autonomo ai repository, modifiche al codice, strumenti, esecuzione o deploy. Questi richiedono un executor separato con permessi, anteprima, test e approvazione del proprietario.

## Attivazione sicura

Aggiungere le variabili in Vercel **Preview** e verificare una richiesta di test prima di configurare Production. Non disattivare la protezione JWT e non copiare segreti in file sorgente.
