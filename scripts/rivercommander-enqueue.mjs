import { enqueueTask } from "../lib/riverFactory/worker.mjs";

const ledgerPath = process.env.RIVER_WORKER_LEDGER || "/var/lib/rivercommander/ledger.jsonl";
const raw = process.argv[2];
if (!raw) {
  process.stderr.write('Usage: node scripts/rivercommander-enqueue.mjs \'{"id":"task-1","title":"Task title","task":"Task for RiverSSAI","agentKey":"nova"}\'\n');
  process.exitCode = 2;
} else {
  try {
    const task = JSON.parse(raw);
    const result = await enqueueTask(ledgerPath, task);
    process.stdout.write(JSON.stringify(result) + "\n");
    if (!["queued", "already_queued", "already_processed"].includes(result.status)) process.exitCode = 1;
  } catch (error) {
    process.stderr.write((error?.message || String(error)) + "\n");
    process.exitCode = 1;
  }
}
