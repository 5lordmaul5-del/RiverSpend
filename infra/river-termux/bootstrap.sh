#!/data/data/com.termux/files/usr/bin/bash
set -Eeuo pipefail

readonly WORKSPACE="${HOME}/RiverSpendLab"
readonly REPO_URL="https://github.com/5lordmaul5-del/RiverSpend.git"
readonly REPO_DIR="${WORKSPACE}/RiverSpend"
readonly SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"

fail() { printf 'ERRORE: %s\n' "$*" >&2; exit 1; }
info() { printf '[RiverTermux] %s\n' "$*"; }

[[ -n "${PREFIX:-}" && "${PREFIX}" == *com.termux* ]] || fail "Questo script deve essere eseguito dentro Termux su Android."
command -v pkg >/dev/null 2>&1 || fail "Comando pkg non disponibile."
[[ -n "${HOME:-}" && "${HOME}" != "/" ]] || fail "HOME non valida."

if [[ -e "$WORKSPACE" ]]; then
  fail "La cartella $WORKSPACE esiste già. Nessun file è stato sovrascritto. Controllala manualmente."
fi

cat <<'NOTICE'
RiverTermux prepara un ambiente locale separato.
Non effettua deployment, non avvia servizi, non modifica main,
non cambia credenziali e non tocca le cartelle RiverSpend esistenti.
NOTICE

read -r -p "Vuoi installare gli strumenti Termux e creare ~/RiverSpendLab? [s/N] " answer
[[ "$answer" == "s" || "$answer" == "S" ]] || { info "Operazione annullata."; exit 0; }

info "Aggiornamento indice pacchetti..."
pkg update

info "Installazione strumenti locali..."
pkg install -y git nodejs-lts python openssh tmux jq curl rsync

mkdir -p "$WORKSPACE/bin" "$WORKSPACE/logs" "$WORKSPACE/backups"
chmod 700 "$WORKSPACE" "$WORKSPACE/logs" "$WORKSPACE/backups"

info "Clonazione repository in una cartella nuova..."
git clone --filter=blob:none "$REPO_URL" "$REPO_DIR"

install -m 700 "$SCRIPT_DIR/doctor.sh" "$WORKSPACE/bin/river-doctor"
install -m 700 "$SCRIPT_DIR/status.sh" "$WORKSPACE/bin/river-status"

cat > "$WORKSPACE/README.txt" <<'GUIDE'
RiverSpendLab — workspace locale Termux
Comandi:
  ./bin/river-doctor   controlli read-only dell'ambiente
  ./bin/river-status   stato locale sintetico
Repository:
  ./RiverSpend
Nota: nessun comando esegue deploy o modifica dati di produzione.
GUIDE
chmod 600 "$WORKSPACE/README.txt"

info "Installazione locale completata."
info "Workspace: $WORKSPACE"
info "Esegui: $WORKSPACE/bin/river-doctor"
info "Nessun server è stato avviato."
