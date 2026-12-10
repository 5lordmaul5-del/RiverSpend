#!/usr/bin/env bash
set -euo pipefail
: "${PGHOST:=localhost}" "${PGPORT:=5432}" "${PGDATABASE:=rivercore}" "${PGUSER:=rivercore}" "${PGPASSWORD:=rivercore-test}"
export PGPASSWORD
node infra/river-ai/tests/provider-routing.mjs
TOKEN="river-ai-e2e-test-token-012345678901234567890"
MODEL="test-model"
API_PID="" WORKER_PID="" MOCK_PID=""
cleanup(){ for pid in "$WORKER_PID" "$API_PID" "$MOCK_PID"; do if [[ -n "$pid" ]]; then kill "$pid" 2>/dev/null || true; fi; done; }
trap cleanup EXIT
psql -q -v ON_ERROR_STOP=1 -f infra/river-ai/schema.sql
psql -q -v ON_ERROR_STOP=1 -f infra/river-ai/worker-queue.sql
RIVER_AI_LOCAL_MODEL="$MODEL" node infra/river-ai/tests/mock-model.mjs &
MOCK_PID=$!
DATABASE_URL="postgres://$PGUSER:$PGPASSWORD@$PGHOST:$PGPORT/$PGDATABASE" RIVER_AI_ADMIN_TOKEN="$TOKEN" RIVER_AI_LOCAL_URL="http://127.0.0.1:11434/v1/chat/completions" RIVER_AI_LOCAL_MODEL="$MODEL" PORT=8787 node server/river-ai-standalone.mjs &
API_PID=$!
DATABASE_URL="postgres://$PGUSER:$PGPASSWORD@$PGHOST:$PGPORT/$PGDATABASE" RIVER_AI_LOCAL_URL="http://127.0.0.1:11434/v1/chat/completions" RIVER_AI_LOCAL_MODEL="$MODEL" RIVER_AI_WORKER_POLL_MS=500 node server/river-ai-worker.mjs &
WORKER_PID=$!
for i in {1..40}; do if curl -fsS http://127.0.0.1:8787/health >/dev/null && curl -fsS http://127.0.0.1:11434/api/tags >/dev/null; then break; fi; sleep 1; done
curl -fsS http://127.0.0.1:8787/ready >/dev/null
# Create a custom River Mini, list it, use its personality in chat, and queue work.
created="$(curl -fsS -X POST http://127.0.0.1:8787/v1/agents -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{"key":"river_mini_test","name":"River Mini Test","role":"Assistente collaudo","sector":"Qualità","prompt":"Sei River Mini Test, assistente collaudo. Rispondi in italiano e verifica ogni risultato con attenzione."}')"
node -e 'const a=JSON.parse(process.argv[1]).agent; if(a.key!=="river_mini_test" || a.kind!=="custom") process.exit(1); console.log("Custom River Mini creation: PASS")' "$created"
listed="$(curl -fsS http://127.0.0.1:8787/v1/agents -H "Authorization: Bearer $TOKEN")"
node -e 'const x=JSON.parse(process.argv[1]); if(!x.agents.some(a=>a.key==="river_mini_test" && a.kind==="custom")) process.exit(1); console.log("Custom River Mini registry: PASS")' "$listed"
chat="$(curl -fsS -X POST http://127.0.0.1:8787/v1/chat -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{"agent":"river_mini_test","messages":[{"role":"user","content":"TEST_RIVER_MINI_PERSONALITY"}]}')"
node -e 'const x=JSON.parse(process.argv[1]); const run=x.providerRuns?.[0]; if(x.agent!=="river_mini_test" || !x.answer?.includes("TEST_RIVER_MINI_PERSONALITY") || x.provider!=="ollama" || x.model!=="test-model" || x.providerRuns?.length!==1 || run?.provider!=="ollama" || run?.model!=="test-model" || run?.fallback!==false) { console.error(x); process.exit(1); } console.log("Custom River Mini chat + actual provider trace: PASS")' "$chat"
team_chat="$(curl -fsS -X POST http://127.0.0.1:8787/v1/chat -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{"agent":"team","teamSize":2,"messages":[{"role":"user","content":"TEST_RIVERSSAI_TEAM_PROVIDER_TRACE verifica test bug API"}]}')"
node -e 'const x=JSON.parse(process.argv[1]); const runs=x.providerRuns||[]; const expected=x.teamSize+1; if(x.agent!=="team" || x.teamSize!==2 || runs.length!==expected || x.agentsUsed?.length!==expected || x.provider!=="ollama" || x.model!=="test-model" || runs.some(r=>r.provider!=="ollama" || r.model!=="test-model" || r.fallback!==false) || runs.at(-1)?.specialist!=="nova-synthesis") { console.error(x); process.exit(1); } console.log("Nova team + specialist/synthesis provider trace: PASS")' "$team_chat"
response="$(curl -fsS -X POST http://127.0.0.1:8787/v1/jobs -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{"agentKey":"river_mini_test","task":"TEST_RIVER_MINI_WORKER"}')"
job_id="$(node -e 'const x=JSON.parse(process.argv[1]); console.log(x.job.id)' "$response")"
for i in {1..60}; do status="$(curl -fsS http://127.0.0.1:8787/v1/jobs/$job_id -H "Authorization: Bearer $TOKEN" | node -e 'let x="";process.stdin.on("data",d=>x+=d).on("end",()=>console.log(JSON.parse(x).job.status))')"; if [[ "$status" == "succeeded" ]]; then break; fi; sleep 1; done
final="$(curl -fsS http://127.0.0.1:8787/v1/jobs/$job_id -H "Authorization: Bearer $TOKEN")"
node -e 'const j=JSON.parse(process.argv[1]).job; if(j.status!=="succeeded" || j.result?.agentKey!=="river_mini_test" || !j.result?.answer?.includes("TEST_RIVER_MINI_WORKER")) { console.error(j); process.exit(1); } console.log("Custom River Mini worker: PASS")' "$final"
response="$(curl -fsS -X POST http://127.0.0.1:8787/v1/jobs -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{"agentKey":"nova","task":"TEST_E2E_RIVERSSAI"}')"
job_id="$(node -e 'const x=JSON.parse(process.argv[1]); console.log(x.job.id)' "$response")"
for i in {1..60}; do status="$(curl -fsS http://127.0.0.1:8787/v1/jobs/$job_id -H "Authorization: Bearer $TOKEN" | node -e 'let x="";process.stdin.on("data",d=>x+=d).on("end",()=>console.log(JSON.parse(x).job.status))')"; if [[ "$status" == "succeeded" ]]; then break; fi; sleep 1; done
final="$(curl -fsS http://127.0.0.1:8787/v1/jobs/$job_id -H "Authorization: Bearer $TOKEN")"
node -e 'const j=JSON.parse(process.argv[1]).job; if(j.status!=="succeeded" || !j.result?.answer?.includes("TEST_E2E_RIVERSSAI")) { console.error(j); process.exit(1); } console.log("API -> queue -> worker -> mock model -> persisted result: PASS")' "$final"
