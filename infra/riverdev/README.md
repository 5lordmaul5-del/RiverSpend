# RiverDev — ambiente indipendente di sviluppo

## Scopo

RiverDev separa lo sviluppo e il collaudo di RiverSpend dai deployment Vercel. Il codice resta nel repository GitHub ufficiale, ma le verifiche di applicazione e database vengono eseguite da GitHub Actions e da uno stack Supabase locale usa-e-getta.

## Cosa fa questa prima base

- **GitHub** conserva il codice e la cronologia delle modifiche sul branch dedicato.
- **GitHub Actions** esegue build e test senza richiedere una build Vercel.
- **Supabase locale** ricrea Postgres, Auth, Realtime e Storage in container temporanei.
- **Migrazioni**: il job tenta di applicare da zero tutte le migrazioni presenti in `supabase/migrations`. Una migrazione rotta viene intercettata prima di arrivare al database remoto.
- **Nessun collegamento remoto**: il workflow non esegue login, link, push o reset sul progetto Supabase ospitato.
- **Nessun deploy**: non pubblica su Vercel né modifica il sito.

## Avvio su un computer con Docker

Requisiti: Node.js 20+, Docker compatibile con Docker Compose e risorse adeguate. La documentazione Supabase consiglia almeno 7 GB di RAM per lo stack completo; questa configurazione esclude i servizi non necessari al test iniziale.

Dalla root del repository:

```bash
npx supabase@3.5.0 start -x studio,vector,logflare,imgproxy,postgres-meta,supavisor,edge-runtime
npx supabase@3.5.0 db reset
npx supabase@3.5.0 status
```

Per fermare:

```bash
npx supabase@3.5.0 stop
```

La configurazione usa porte locali. Non esporre lo stack Supabase su Internet e non inserire dati reali o segreti di produzione.

## Limiti dichiarati

Questa è una base di sviluppo e collaudo, non ancora un hosting indipendente di produzione.

- **Vercel** viene escluso dal ciclo di test; il sito pubblico resta dov'è finché non esiste un hosting alternativo collaudato.
- **GitHub** rimane il repository remoto e il runner CI. Per indipendenza anche da GitHub servirà una seconda copia verificata o un Git server autogestito (ad esempio Forgejo), su una macchina sempre disponibile.
- **Supabase locale** è temporaneo e isolato. Non è il database utenti live e non contiene i dati di produzione.
- Per ospitare RiverSpend senza Vercel e senza Supabase gestito servirà una macchina/VPS con backup, TLS, firewall, monitoraggio e manutenzione. Non viene creato né acquistato alcun server in questa fase.

## Percorso di autonomia

1. Rendere verdi le migrazioni e i test nello stack locale.
2. Aggiungere fixture sintetiche e test end-to-end con utenti distinti.
3. Preparare backup/mirror Git indipendente.
4. Preparare RiverCloud staging self-hosted con database e storage isolati.
5. Solo dopo prove di restore, sicurezza e carico valutare la migrazione del traffico reale.

La produzione non viene mai copiata o modificata automaticamente da questo ambiente.
