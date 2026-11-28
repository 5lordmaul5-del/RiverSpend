#!/usr/bin/env bash
# Isolated parser-behavior regression tests; no Docker, secrets, or real .env touched.
set -Eeuo pipefail
fail(){ echo "FAIL: $*" >&2; exit 1; }
pass(){ echo "PASS: $*"; }
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
# Extract the parser block from the startup script, retaining its exact implementation.
STARTUP="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/start-riverssai.sh"
printf 'fail(){ printf "ERRORE: %s\\n" "$*" >&2; exit 1; }\\n' > "$TMP/parser.sh"
awk '/^while IFS= read -r line/{capture=1} capture{print} /^done < \.env$/{exit}' "$STARTUP" >> "$TMP/parser.sh"
[[ -s "$TMP/parser.sh" ]] || fail "parser block extraction failed"
run_case(){
  local fixture="$1" expected="$2"
  if ( . "$TMP/parser.sh" < "$fixture" ) >"$TMP/out" 2>"$TMP/err"; then
    [[ "$expected" == "ok" ]] || fail "expected failure but parser accepted fixture"
  else
    [[ "$expected" != "ok" ]] || fail "parser rejected valid fixture: $(cat "$TMP/err")"
    grep -Fq "ERRORE:" "$TMP/err" || fail "rejection was not produced by parser validation"
  fi
}
cat > "$TMP/valid" <<'EOF'
RIVERDB_PASSWORD=long-test-password
RIVER_AI_ADMIN_TOKEN=abcdefghijklmnopqrstuvwxyz0123456789
RIVER_AI_LOCAL_MODEL="model:tag"
RIVER_AI_MAX_REQUESTS_PER_MINUTE=20
EOF
run_case "$TMP/valid" ok
pass "valid plain and quoted values accepted"
cat > "$TMP/mismatch" <<'EOF'
RIVER_AI_LOCAL_MODEL="broken
EOF
run_case "$TMP/mismatch" fail
pass "mismatched quote rejected"
cat > "$TMP/stray" <<'EOF'
RIVER_AI_LOCAL_MODEL=model"
EOF
run_case "$TMP/stray" fail
pass "stray quote rejected"
cat > "$TMP/unknown" <<'EOF'
UNEXPECTED_KEY=value
EOF
run_case "$TMP/unknown" fail
pass "unknown key rejected"
cat > "$TMP/invalid" <<'EOF'
not-a-key-value-line
EOF
run_case "$TMP/invalid" fail
pass "invalid line rejected"
echo "DOTENV PARSER TESTS PASS"
