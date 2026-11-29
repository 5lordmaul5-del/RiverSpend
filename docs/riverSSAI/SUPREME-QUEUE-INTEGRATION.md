# SUPREME queued execution integration

The queue worker now recognizes tasks with payload `supreme: true` and prepares a bounded SUPREME plan, routes specialist roles, retrieves supplied local evidence chunks, and builds the model prompt before calling the injected local model adapter.

Submit through `lib/riverSSAI/supreme-submit.mjs`:

```js
import { enqueueSupremeTask } from "./lib/riverSSAI/supreme-submit.mjs";
const result = await enqueueSupremeTask(pool, {
  brief: "Describe the task here",
  scope: "local-lab",
  chunks: [] // optionally provide source-backed chunks
});
```

This enqueues work only. A configured queue runner and local model endpoint must be running to claim and execute the task. The worker has no tools or external side effects. Evidence chunks are bounded (100 chunks, each text capped at 4,000 chars) before prompt preparation.

## Verification caveat
Tests are authored/expected to be run in the repository runtime; this change has not been runtime-tested here. Do not treat queued status as execution or model readiness.
