# Avvio laboratorio RiverCloud (quando avrai il PC)

Questa procedura è per il laboratorio locale. Non pubblica RiverCloud su Internet.

## Prerequisiti
Installa Docker Desktop (Windows/macOS) oppure Docker Engine + Docker Compose (Linux). Il PC deve avere virtualizzazione attiva. Per il primo test bastano CPU e RAM; i modelli AI locali/GPU saranno aggiunti separatamente dopo aver verificato l'hardware.

## Preparazione
1. Apri la cartella del repository RiverSpend.
2. Entra in `infra/rivercloud`.
3. Copia `.env.example` in un file chiamato `.env`.
4. Sostituisci le due password di esempio con password casuali lunghe e diverse. Non inviarle in chat e non caricarle su GitHub.
5. Avvia il laboratorio dalla cartella `infra/rivercloud` con `docker compose --env-file .env -f compose.yml up -d --build`.
6. Controlla lo stato con `docker compose --env-file .env -f compose.yml ps`.
7. Da browser sullo stesso PC apri `http://127.0.0.1:8780/health` e poi `http://127.0.0.1:8780/ready`.

## Cosa deve risultare
- `/health`: il processo RiverCloud Core risponde.
- `/ready`: controlla la raggiungibilità TCP di PostgreSQL, Redis e MinIO. È un controllo preliminare, non un test completo di autenticazione, salvataggio file o backup.

Per fermare senza cancellare i dati: `docker compose --env-file .env -f compose.yml down`.

**Non eseguire `down -v`: elimina i volumi e i dati locali.**

## Limiti
Questa prima base non offre ancora account aziendali, login, API pubbliche, upload, billing, pannello o inferenza AI. Non aprire porte sul router e non usare il laboratorio per dati reali di clienti.
