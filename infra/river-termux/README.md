# RiverTermux + riverctl — centro di comando Android

RiverTermux prepara un ambiente locale separato su Android. `riverctl` è il direttore operativo locale: inventaria i moduli e gestisce una coda di lavoro persistente con assegnazione, presa in carico e chiusura. Non esegue comandi arbitrari e non è ancora un orchestratore distribuito.

## Sicurezza

- Nessuna azione parte senza comando esplicito dell'utente.
- Bootstrap richiede conferma, crea `$HOME/RiverSpendLab` e si ferma se la cartella esiste già.
- Non modifica `main`, non fa push, merge, deploy, provisioning cloud o operazioni sui dati reali.
- Non mostra variabili d'ambiente, token o URL remoti Git.
- Non installa Docker: il telefono è un terminale di controllo/sviluppo, non il server di produzione.
- Le cartelle preesistenti, inclusa `~/RiverSpendSite`, restano intatte.

## Installazione su Termux

Apri Termux e incolla:

```sh
pkg install -y git
git clone --branch feat/river-termux-command-center-2026-12-02 https://github.com/5lordmaul5-del/RiverSpend.git "$HOME/river-termux-source"
cd "$HOME/river-termux-source/infra/river-termux"
bash bootstrap.sh
```

Conferma l'installazione quando richiesto. Lo script installa Git, Node.js LTS, Python, OpenSSH, tmux, jq, curl e rsync, poi crea il clone separato. Non avvia server.

## Comandi principali

Dopo l'installazione:

```sh
cd "$HOME/RiverSpendLab"
./bin/riverctl help
./bin/riverctl doctor
./bin/riverctl status
./bin/riverctl repo status
./bin/riverctl repo branch
./bin/riverctl repo log 10
./bin/riverctl repo diff
./bin/riverctl repo remotes
./bin/riverctl modules
./bin/riverctl check
./bin/riverctl policy
./bin/riverctl task add --module market --title "Verificare catalogo" --priority 2
./bin/riverctl task list
./bin/riverctl task events
./bin/riverctl coordinator register --worker "RiverCommander" --module market
./bin/riverctl coordinator claim --worker "RiverCommander" --module market
./bin/riverctl coordinator heartbeat --worker "RiverCommander"
./bin/riverctl coordinator complete ID --worker "RiverCommander" --result "Test conclusi"
./bin/riverctl coordinator status
./bin/riverctl coordinator reap
./bin/riverctl self-test
```

I comandi di inventario sono in sola lettura; i comandi `task` modificano esclusivamente il ledger locale. `repo remotes` mostra soltanto i nomi dei remote, mai gli URL.

## Direzione operativa v0.4

- `modules`: inventario dei componenti registrati in `modules.registry` e presenza delle rispettive cartelle nel clone locale.
- `check`: verifica il clone e il registro, poi stampa l’inventario. È un controllo statico, non un health check dei servizi.
- `policy`: mostra le operazioni consentite e quelle bloccate senza autorizzazione esplicita.
- `task add/list/claim/complete/fail`: gestisce una coda JSON locale in `~/RiverSpendLab/state/tasks.json` e il giornale `events.jsonl`, con scrittura atomica, permessi privati e lock per evitare aggiornamenti simultanei. Il giornale append-only `events.jsonl` registra creazione, assegnazione e chiusura dei task.
- I task sono descrizioni di lavoro, non shell command: Riverctl non esegue testo ricevuto dalla coda. La presa in carico non significa che un modulo abbia già eseguito il lavoro.
- Il registro è intenzionalmente conservativo: una cartella presente non equivale a un modulo funzionante.

## Coordinamento v0.4

- Registro worker per modulo e capacità dichiarate.
- Assegnazione esclusiva per modulo, con lease temporanea.
- Heartbeat che rinnova la lease dei task assegnati al worker.
- Completamento/fallimento consentito solo al worker proprietario e con lease valida.
- Recupero delle lease scadute e massimo tentativi configurabile (default 3 nel comando).
- Stato aggregato di task e worker.
- Ledger e coordinator condividono lo stesso lock locale per evitare scritture concorrenti.
- Il coordinator distribuisce pacchetti di lavoro e ne registra gli esiti; non esegue testo libero né comandi di sistema. Le lease impediscono completamenti tardivi dopo la scadenza. I worker reali RiverCommander/RiverSSAI devono ancora essere collegati tramite adapter verificati.

## Cosa non fa ancora

È un piano di coordinamento locale, non ancora un orchestratore distribuito. Non esegue build o test applicativi e non ci sono ancora adapter runtime collegati a RiverCommander o RiverSSAI. Push, merge e deployment restano esclusi. Non sostituisce RiverCloud né provisiona un server. Queste capacità saranno aggiunte solo con controlli, autorizzazioni e test isolati. Il collaudo sul dispositivo Android reale è ancora necessario.
