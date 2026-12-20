# RiverCloud — architettura di riferimento

## Vista logica
Clienti / App RiverSpend / Sviluppatori
→ DNS + TLS + WAF
→ API Gateway / Identity
→ Tenant & Policy Control
→ RiverAPI | RiverCowork | RiverCode
→ RiverSSAI / Nova e Model Router
→ Provider esterni | GPU pool futuro | modelli locali
→ Jobs / Queue / Workers
→ PostgreSQL | Redis | Object Storage
→ Metriche / Log / Tracing / Audit
→ Backup + Disaster Recovery

## Componenti
- **Edge:** DNS, TLS, WAF/rate limiting e protezione DDoS.
- **Identity:** login, MFA amministratori, sessioni, RBAC e organizzazioni.
- **Control plane:** provisioning, quote, piani, billing records, audit e configurazione.
- **Data plane:** API, job, file, modelli e workspace isolati.
- **RiverSSAI:** routing per modello e attività, timeout, retry limitati, fallback espliciti, policy e misurazione.
- **RiverCode:** repository autorizzati, workspace effimeri, test e pull request; approvazione umana per merge, deploy e cancellazioni.
- **RiverCowork:** file e connettori autorizzati; conferma prima di inviare, pubblicare o modificare dati esterni.
- **RiverAPI:** chiavi per progetto, rotazione/revoca, rate limit, budget, log e versionamento.
- **Storage:** database per metadati, object storage per file, Redis per cache/queue effimere.
- **Observability:** metriche, log strutturati, tracing, allarmi e dashboard costi/capacità.

## Confini di fiducia
1. Il client non decide tenant, ruolo, prezzo o quota.
2. Ogni richiesta è autorizzata sul server e legata a tenant e progetto.
3. Job AI e strumenti usano credenziali minime e a scadenza breve.
4. Codice non attendibile in sandbox isolate senza accesso a Docker socket, host filesystem o rete interna.
5. Chiavi provider fuori dal codice e mai restituite al client.
6. Azioni amministrative e agentiche registrate in audit log.

## Decisioni da rinviare
- Kubernetes non è obbligatorio per il laboratorio: introdurlo quando multi-nodo e scheduling lo giustificano.
- Non costruire un modello fondazionale da zero nella prima fase: usare provider intercambiabili e modelli open-weight quando conviene.
- Non acquistare GPU prima di misurare richieste, token, concorrenza, latenza e costo per workload.
- Separare storage, compute e database per poterli scalare e sostituire.

## SLO
Per ogni servizio definire disponibilità, latenza p50/p95/p99, errori, RPO/RTO, retention log, budget e supporto. Non pubblicizzare SLA prima delle misurazioni.
