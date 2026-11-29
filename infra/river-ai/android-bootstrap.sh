#!/usr/bin/env bash
# RiverSSAI Android/Termux bootstrap: prepare a one-command development host.
# This is a prerequisite installer only; it does not claim to launch the Docker core.
set -Eeuo pipefail
fail(){ printf '\nERRORE: %s\n' "$*" >&2; exit 1; }
command -v pkg >/dev/null 2>&1 || fail "Questo script è destinato a Termux Android."
printf 'Preparazione ambiente Termux RiverSSAI...\n'
pkg update -y
pkg upgrade -y
pkg install -y git nodejs python clang cmake make pkg-config openssl curl
printf '\n--- Diagnostica ---\n'
printf 'Android/Termux: '; uname -a
printf 'Node: '; node --version
printf 'Git: '; git --version
printf 'RAM (info disponibile):\n'; grep -E 'MemTotal|MemAvailable' /proc/meminfo || true
printf '\n--- Verifica package llama.cpp ---\n'
if pkg show llama-cpp >/dev/null 2>&1; then
  printf 'llama-cpp disponibile nei repository Termux; installazione:\n'
  pkg install -y llama-cpp
else
  printf 'llama-cpp non risulta disponibile dal repository configurato. Non installo sorgenti o binari non verificati.\n'
fi
printf '\nAMBIENTE PREPARATO. Questo passaggio non avvia RiverSSAI: il runtime Android dedicato deve ancora essere completato e testato.\n'
