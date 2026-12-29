---
name: backend-reliability
description: Protect service invariants across retries and partial writes.
---

Compare transactional writes with a queued workflow against latency, ordering and recovery requirements. Name the source of truth, idempotency boundary and scope of each unique key.
Race two equivalent requests, simulate timeout after commit and retry from a new client. Assert one durable effect and a stable response. Verify reads with another tenant and an expired credential. Measure tail latency with realistic cardinality and inspect query plans before proposing an index.
