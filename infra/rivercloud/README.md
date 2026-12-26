# RiverCloud local lab

Questa cartella prepara il perimetro del laboratorio locale. Il PC non deve essere esposto su Internet. Un futuro compose dovrà usare password locali non versionate, bind delle porte su localhost, immagini versionate e volumi persistenti. Non inserire password reali nel repository.

## Prerequisiti
- PC Linux oppure Windows/macOS con Docker Engine/Desktop e Docker Compose.
- Almeno 32 GB RAM consigliati per sviluppare con più container.
- Spazio SSD disponibile e backup separato.
- Nessun account o servizio a pagamento richiesto per il solo laboratorio.

## Sequenza prevista
1. Preparare il file .env locale da un modello .env.example senza segreti.
2. Avviare solo i servizi di sviluppo previsti.
3. Verificare health check e persistenza dei volumi.
4. Eseguire test automatici.
5. Arrestare i container senza cancellare i volumi.
6. Prima di ogni uso pubblico, completare hardening, backup, monitoraggio e revisione sicurezza.

**Stato:** solo istruzioni. Nessun container è stato avviato e nessun endpoint è disponibile.
