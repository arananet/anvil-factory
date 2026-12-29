---
name: infrastructure-rollout
description: Plan reversible infrastructure updates and verify actual service health.
---

Compare rolling and parallel replacement against capacity, state compatibility and recovery time. Identify the last reversible point and pin the previous artifact. Plan expand and contract steps for persistent schema changes.
Validate the plan in isolation. Simulate an unhealthy instance and verify rollback restores the previous revision and a representative transaction. Specify a canary cohort, observation window and error threshold before rollout. Keep live changes behind approval. Exclude credentials from traces.
