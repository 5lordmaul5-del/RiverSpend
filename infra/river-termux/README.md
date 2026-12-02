# RiverTermux + riverctl — centro di comando Android

RiverTermux prepara un ambiente locale separato su Android. `riverctl` è il direttore operativo locale: legge un registro dei moduli, esegue inventari strutturali e applica una politica esplicita di sicurezza. Non è ancora un orchestratore distribuito né certifica lo stato runtime.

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
./bin/riverctl self-test
```

Tutti i comandi implementati sono informativi e read-only. `repo remotes` mostra soltanto i nomi dei remote, mai gli URL.

## Direzione operativa v0.2

- `modules`: inventario dei componenti registrati in `modules.registry` e presenza delle rispettive cartelle nel clone locale.
- `check`: verifica il clone e il registro, poi stampa l’inventario. È un controllo statico, non un health check dei servizi.
- `policy`: mostra le operazioni consentite e quelle bloccate senza autorizzazione esplicita.
- Il registro è intenzionalmente conservativo: una cartella presente non equivale a un modulo funzionante.

## Cosa non fa ancora

Non è un orchestratore remoto e non esegue build, test applicativi, push, merge o deployment. Non sostituisce RiverCloud né provisiona un server. Queste capacità saranno aggiunte solo con controlli, autorizzazioni e test isolati. Il collaudo sul dispositivo Android reale è ancora necessario.
