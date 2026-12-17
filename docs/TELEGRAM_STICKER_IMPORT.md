# Configurazione import sticker Telegram

L'importazione dei pacchetti pubblici usa Telegram Bot API dal server Next.js. Il token del bot non deve mai essere inserito nel browser, nel codice o in chat.

## Configurazione richiesta

1. Crea un bot con **@BotFather** su Telegram e copia il token.
2. Nel progetto Vercel collegato a RiverSpend, apri **Settings → Environment Variables**.
3. Aggiungi `TELEGRAM_BOT_TOKEN` con il token come valore, per gli ambienti Preview e Production.
4. Salva e crea un nuovo deployment dopo che la modifica sarà approvata e unita.

Non inviare il token a ChatGPT e non inserirlo in file del repository.

## Comportamento attuale

- Accetta link `https://t.me/addstickers/NOME` e `https://t.me/addemoji/NOME`.
- Recupera il set tramite `getStickerSet` sul server.
- Importa al momento solo sticker statici WebP/PNG/JPEG.
- Esclude sticker animati TGS e video WEBM.
- I file vengono serviti tramite endpoint proxy server, senza esporre il token al client.
- Ogni file è limitato a 2 MB; il pannello locale conserva al massimo 60 elementi.
- La raccolta usa il browser/dispositivo corrente; la sincronizzazione account/cloud non è inclusa.

## Collaudo prima del rilascio

1. Configurare il token in Vercel Preview.
2. Distribuire una Preview della PR.
3. Provare un pacchetto pubblico statico e verificare anteprima, aggiunta, riapertura e rimozione.
4. Verificare che senza token l'API risponda con 503 e non esponga informazioni riservate.
5. Solo dopo i test, approvare e unire la PR.
