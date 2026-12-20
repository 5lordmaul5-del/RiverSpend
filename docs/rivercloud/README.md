# RiverCloud — piattaforma cloud RiverSpend

**Obiettivo:** preparare una piattaforma proprietaria, modulare e multi-tenant per aziende, sviluppatori e applicazioni RiverSpend. Questo blueprint non rappresenta un cloud già operativo né un cluster GPU acquistato.

## Prodotti
- **RiverCloud Core** — identità, organizzazioni, progetti, database, storage, backup, osservabilità e quote.
- **RiverSSAI / Nova** — orchestrazione dei modelli AI, policy, strumenti e memoria autorizzata.
- **RiverCode** — agente di sviluppo in workspace isolati, con modifiche verificabili e approvazione prima di azioni distruttive.
- **RiverAPI** — API gateway, chiavi revocabili, limiti, misurazione e fatturazione.
- **RiverCowork** — agente desktop/workspace per documenti e attività aziendali, con permessi espliciti.

## Principi
1. Sicurezza e affidabilità prima delle prestazioni.
2. Nessun segreto nel repository; usare secret manager o variabili protette.
3. Isolamento tra aziende/tenant e autorizzazione server-side.
4. Codice cliente solo in sandbox isolate, mai sul nodo host.
5. Backup verificati con prove periodiche di ripristino.
6. Misurare costi e consumi per tenant; quote e allarmi.
7. Provider esterni sostituibili.
8. Nessuna funzione dichiarata pronta prima dei test end-to-end.

## Percorso
- **Fase 0 — blueprint:** architettura, minacce, requisiti, distinta hardware e piano economico.
- **Fase 1 — laboratorio PC:** Docker Compose locale, database, cache e storage; nessun servizio pubblico.
- **Fase 2 — cloud pilota:** nodo affidabile, backup off-site, monitoraggio e accesso protetto.
- **Fase 3 — servizi AI:** gateway modelli, quote, RiverCode sandbox e RiverCowork.
- **Fase 4 — cluster GPU:** dopo benchmark, clienti pilota e confronto costi.
- **Fase 5 — multi-nodo:** orchestrazione, alta disponibilità e disaster recovery.

## Documenti
- ARCHITECTURE.md — componenti e flussi.
- HARDWARE-ROADMAP.md — PC iniziale e crescita verso cluster.
- SECURITY.md — requisiti minimi di sicurezza.
- ../../infra/rivercloud/README.md — laboratorio locale.

## Stato
Blueprint iniziale in revisione. Nessun server, account cloud, GPU, dominio, servizio a pagamento o deployment viene creato da questi documenti.
