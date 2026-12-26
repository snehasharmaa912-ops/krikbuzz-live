# Architecture
Browser → Express (REST + static) and `ws` hub → Postgres. One Node process runs the simulator.
- **Reconnect:** client sends last `seq`; server buffers live messages, replays from Postgres, then flushes the buffer, skipping duplicates.
- **No invented stats:** the LLM only picks a fact name; code computes and writes every number. Commentary receives one ball's data only (prompted, not verified).
- **Locking:** only the over after the current one is accepted; the primary key stops double predictions.
- **At 100,000 fans:** the single process's socket fan-out breaks first, then chat moderation calls and replay queries. Fix: several WebSocket nodes with Redis pub/sub, one separate simulator, cached recent balls.
- On free hosting the demo pauses when nobody is watching, to save database compute.
- On free hosting the demo pauses when nobody is watching, to save database compute.
- On free hosting the demo pauses when nobody is watching, to save database compute.
