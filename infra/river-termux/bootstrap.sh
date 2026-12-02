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
  fail "La cartella $WORKSPACE esiste già. Nessun file è stato sovrascritto."
fi

cat <<'NOTICE'
RiverTermux prepara un ambiente locale separato.
Non effettua deployment, non avvia servizi, non modifica main,
non cambia credenziali e non tocca le cartelle RiverSpend esistenti.
NOTICE

read -r -p "Vuoi installare gli strumenti Termux e creare ~/RiverSpendLab? [s/N] " answer
[[ "$answer" == "s" || "$answer" == "S" ]] || { info "Operazione annullata."; exit 0; }

pkg update
pkg install -y git nodejs-lts python openssh tmux jq curl rsync

mkdir -p "$WORKSPACE/bin" "$WORKSPACE/logs" "$WORKSPACE/backups"
chmod 700 "$WORKSPACE" "$WORKSPACE/logs" "$WORKSPACE/backups"

git clone --filter=blob:none --branch feat/river-termux-command-center-2026-12-02 "$REPO_URL" "$REPO_DIR"

install -m 700 "$SCRIPT_DIR/riverctl" "$WORKSPACE/bin/riverctl"
install -m 600 "$SCRIPT_DIR/modules.registry" "$WORKSPACE/bin/modules.registry"
install -m 600 "$SCRIPT_DIR/task-ledger.py" "$WORKSPACE/bin/task-ledger.py"
install -m 600 "$SCRIPT_DIR/coordinator.py" "$WORKSPACE/bin/coordinator.py"
install -m 700 "$SCRIPT_DIR/doctor.sh" "$WORKSPACE/bin/river-doctor"
install -m 700 "$SCRIPT_DIR/status.sh" "$WORKSPACE/bin/river-status"

cat > "$WORKSPACE/README.txt" <<'GUIDE'
RiverSpendLab — workspace locale Termux
Comando centrale:
  ./bin/riverctl help
  ./bin/riverctl doctor
  ./bin/riverctl status
  ./bin/riverctl repo status
  ./bin/riverctl repo log
  ./bin/riverctl coordinator status
  ./bin/riverctl task list
Comandi legacy:
  ./bin/river-doctor
  ./bin/river-status
Repository:
  ./RiverSpend
Nota: riverctl mantiene una coda task locale. Non esegue deploy, merge o push.
GUIDE
chmod 600 "$WORKSPACE/README.txt"

info "RiverTermux e riverctl installati."
info "Esegui: $WORKSPACE/bin/riverctl help"
info "Nessun server è stato avviato."
