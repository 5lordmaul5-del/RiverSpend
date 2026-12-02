#!/data/data/com.termux/files/usr/bin/bash
set -u
WORKSPACE="${HOME}/RiverSpendLab"
printf 'RiverTermux — stato locale\n'
printf 'Workspace: %s\n' "$WORKSPACE"
printf 'Termux: %s\n' "${PREFIX:+rilevato}"
for cmd in git node python; do
  if command -v "$cmd" >/dev/null 2>&1; then
    printf '%s: %s\n' "$cmd" "$("$cmd" --version 2>&1 | head -n 1)"
  else
    printf '%s: non installato\n' "$cmd"
  fi
done
if [[ -d "$WORKSPACE/RiverSpend/.git" ]]; then
  printf 'Repository: presente\n'
  git -C "$WORKSPACE/RiverSpend" status --short --branch 2>/dev/null || true
else
  printf 'Repository: assente\n'
fi
printf 'Nota: nessuna variabile ambiente o URL remoto viene mostrata.\n'
