# RC477 — Dependency Queue

Offline DAG scheduler built on RC476. Plans contain task IDs, allow-listed handler names, payloads, dependency IDs and integer priorities. The scheduler validates unknown dependencies and cycles, then executes ready tasks in priority order. Descendants of failed tasks are marked blocked; independent tasks continue.

```python
from rc477_queue import DependencyQueue
q=DependencyQueue("./queue-state")
q.create_plan([{"id":"first","handler":"echo","payload":"x"},{"id":"second","handler":"echo","payload":"y","depends_on":["first"]}])
q.run_plan()
```

No arbitrary commands, network, credentials or real-world actions. Sequential scheduler only; no parallel execution. Priority is among currently ready tasks. This is a prototype, not a production queue.
