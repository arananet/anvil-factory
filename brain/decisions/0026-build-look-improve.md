# 0026, Build, look, improve

Adopted 2027-01-01.

## Context

The same model made a good game when it could work for as long as it needed, opening and correcting its own work many times. Inside the line it made a poor one. The line gave the builder a limit of turns, told it to keep the change small, never told it to look before the end and gave it no way to do so. The factory limited the model instead of guiding it.

## Decision

- It holds for every order: new products and changes to existing ones, games, sites, programs, services.
- One builder dispatch is several sessions. Each later session receives the packet and the tree, not the memory of how it was made. It looks at the product, compares it with the order and improves it. They end when one changes nothing, or at `efficiency.builder_passes` (4 in new projects, one session when it is not set), or when time or tokens run out.
- A session that fails or is cut off is undone. What is delivered is always the end of a finished one.
- `anvil look` lets the builder see and measure a product with a page. Without a page the packet tells it to use the product as its user would.
- `max_runtime_turns` no longer applies to the builder. Time and tokens do.
- The packet says what to achieve and how to check it, never how to solve it. No reference is needed.
- A journey can carry a `query` that fixes the seed and the pace of a product with chance or long waits. It never forces an outcome.

## Limits

- The passes are the builder's own eyes, not a verdict. The checks, the replay and the panel judge as before.
- `anvil look` opens pages only. Programs with their own window or terminal depend on the builder's own captures.
- The Copilot runtime works in one session.
- More sessions cost more tokens. `max_run_tokens` stays the owner's limit.
