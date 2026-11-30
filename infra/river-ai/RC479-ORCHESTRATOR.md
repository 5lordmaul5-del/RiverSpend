# RC479 — Bounded Orchestrator Planner
Rule-based planner: validates task IDs, handler allow-list, dependencies and cycles; uses completed checkpoint IDs to select ready tasks and deterministic priority ordering. Produces a plan and recommendation only. It does not dispatch or execute jobs. Human review required; no network or credentials.
