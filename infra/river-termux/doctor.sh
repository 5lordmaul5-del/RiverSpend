#!/data/data/com.termux/files/usr/bin/bash
set -u

WORKSPACE="${HOME}/RiverSpendLab"
pass=0
warn=0
fail=0

ok() { printf '[OK]   %s\n' "$1"; pass=$((pass + 1)); }
warning() { printf '[INFO] %s\n' "$1"; warn=$((warn + 1)); }
bad() { printf '[KO]   %s\n' "$1"; fail=$((fail + 1)); }
has() { command -v "$1" >/dev/null 2>&1; }

printf 'RiverTermux Doctor — controlli in sola lettura\n'
printf 'Data: '; date '+%Y-%m-%d %H:%M:%S %Z' 2>/dev/null || printf 'non disponibile\n'

if [[ -n "${PREFIX:-}" && "${PREFIX}" == *com.termux* ]]; then ok "Ambiente Termux rilevato"; else warning "Non sembra Termux: alcune verifiche possono non valere"; fi
for tool in bash git node python ssh tmux jq curl rsync; do
  if has "$tool"; then ok "$tool disponibile"; else warning "$tool non installato"; fi
done

if [[ -d "$WORKSPACE" ]]; then
  ok "Workspace RiverSpendLab presente"
  [[ -w "$WORKSPACE" ]] && ok "Workspace scrivibile" || bad "Workspace non scrivibile"
else
  warning "Workspace non ancora creato"
fi

if [[ -d "$WORKSPACE/RiverSpend/.git" ]]; then
  ok "Clone RiverSpend presente"
  git -C "$WORKSPACE/RiverSpend" status --short --branch 2>/dev/null | sed 's/^/       /' || warning "Impossibile leggere lo stato Git"
else
  warning "Clone RiverSpend non presente nel workspace"
fi

if has df; then df -h "$HOME" 2>/dev/null | tail -n 1 | sed 's/^/Spazio: /'; fi
printf '\nRiepilogo: %s OK, %s informazioni, %s errori.\n' "$pass" "$warn" "$fail"
[[ "$fail" -eq 0 ]]
