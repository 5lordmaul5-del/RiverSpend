#!/usr/bin/env sh
set -eu

if [ "$(id -u)" -ne 0 ]; then
  echo "Run as root (sudo)." >&2
  exit 1
fi

cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is required for safe OIDC configuration validation; install it manually before continuing." >&2
  exit 1
fi
if [ ! -f .env ]; then
  cp .env.example .env
  chmod 600 .env
  echo "Created private .env. Edit the OIDC and secret values, then rerun bootstrap."
  exit 0
fi

if ! command -v docker >/dev/null 2>&1; then
  echo "Docker is not installed. Install Docker Engine manually from the official documentation; this script will not execute a remote installer." >&2
  exit 1
fi

if ! docker compose version >/dev/null 2>&1; then
  echo "Docker Compose plugin is missing. Install it from the official documentation." >&2
  exit 1
fi

node ./oidc-config.mjs .env
docker compose --env-file .env config >/dev/null
docker info >/dev/null
docker compose --env-file .env up -d
docker compose ps
