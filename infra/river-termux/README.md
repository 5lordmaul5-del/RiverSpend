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
./bin/riverctl task claim --worker "RiverCommander"
./bin/riverctl task complete ID --note "Test conclusi"
./bin/riverctl self-test
```

I comandi di inventario sono in sola lettura; i comandi `task` modificano esclusivamente il ledger locale. `repo remotes` mostra soltanto i nomi dei remote, mai gli URL.

## Direzione operativa v0.3

- `modules`: inventario dei componenti registrati in `modules.registry` e presenza delle rispettive cartelle nel clone locale.
- `check`: verifica il clone e il registro, poi stampa l’inventario. È un controllo statico, non un health check dei servizi.
- `policy`: mostra le operazioni consentite e quelle bloccate senza autorizzazione esplicita.
- `task add/list/claim/complete/fail`: gestisce una coda JSON locale in `~/RiverSpendLab/state/tasks.json` e il giornale `events.jsonl`, con scrittura atomica, permessi privati e lock per evitare aggiornamenti simultanei. Il giornale append-only `events.jsonl` registra creazione, assegnazione e chiusura dei task.
- I task sono descrizioni di lavoro, non shell command: Riverctl non esegue testo ricevuto dalla coda. La presa in carico non significa che un modulo abbia già eseguito il lavoro.
- Il registro è intenzionalmente conservativo: una cartella presente non equivale a un modulo funzionante.

## Cosa non fa ancora

Non è ancora un orchestratore remoto e non esegue build, test applicativi, push, merge o deployment. Non sostituisce RiverCloud né provisiona un server. Queste capacità saranno aggiunte solo con controlli, autorizzazioni e test isolati. Il collaudo sul dispositivo Android reale è ancora necessario.
