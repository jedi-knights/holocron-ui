# holocron-ui

A read-only, real-time dashboard for a running [Holocron](https://github.com/jedi-knights/holocron) broker. It shows topics and their partitions, the messages in any partition, the connections producing and consuming, and consumer-group membership and lag — all updating live.

<p align="center">
  <a href="#screenshots">Screenshots</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#docker">Docker</a> ·
  <a href="#configuration">Configuration</a> ·
  <a href="#what-it-shows">What it shows</a> ·
  <a href="#how-it-talks-to-the-broker">How it talks to the broker</a> ·
  <a href="#development">Development</a>
</p>

## Screenshots

**Overview** — topic and partition counts, open connections, dropped-event counter, the broker's own status and advertised capabilities. The emerald "live" pill in the top-right confirms the SSE stream is connected; it would read "polled only" instead if the broker didn't advertise the `events` capability.

![Overview page: stat tiles for topics, partitions, connections, events dropped; Broker card with status, leader, wire version, listener, event subscribers, and capability chips](docs/screenshots/overview.png)

**Topic detail** — per-partition high watermarks and a tail-following message browser that decodes keys and values from base64, falls back to hex for non-UTF-8 payloads, and offers paging back into the log. The caption `offsets N–M of H` always states exactly which window you're reading against the current high watermark.

![Topic detail page for __holocron_schemas: four stat tiles, a partitions table showing partition 0 at high watermark 63, and the Messages — partition 0 table with offset, timestamp, key, value, size, and headers columns](docs/screenshots/topic-detail.png)

**Record detail** — click any row to expand a drill-down panel directly below it. Values parse as JSON and recursively unwrap nested JSON strings (the Schema Registry's canonical shape, where the record value is `{"schema": "{\"type\":\"record\",…}"}`, becomes a readable tree with no surviving `\"` escapes). Non-JSON stays raw, binary payloads keep their amber `hex` marker, and tombstones state what they are.

![Record detail panel below the clicked row: meta grid with offset, timestamp, key, size; VALUE header with a "parsed as JSON" hint; the raw record pretty-printed with 2-space indent and the nested schema field unwrapped into a proper object](docs/screenshots/record-detail.png)

## Quick start

Start a broker with its inspection listener enabled:

```bash
holocrond --data-dir /tmp/holocron --admin-listen 127.0.0.1:9094 --admin-allow-anonymous
```

Then run the dashboard:

```bash
cp .env.example .env.local
pnpm install
pnpm dev
```

Open http://localhost:3000.

## Docker

`docker compose` brings up the whole system — a broker and this dashboard — in
one command:

```bash
docker compose up --build
```

Then open <http://localhost:3000>. The broker's wire port is published on
`:9092` and its inspection API on `:9094`, so `holocronctl` and the examples on
your host talk to the same broker the dashboard is reading:

```bash
holocronctl topic create --addr 127.0.0.1:9092 --topic orders --partitions 3
holocronctl produce --addr 127.0.0.1:9092 --topic orders --key k1 --value hello
```

Neither project publishes an image yet, so the broker is built from its own
repository. To build it from a sibling checkout instead:

```bash
HOLOCRON_CONTEXT=../holocron docker compose up --build
```

The broker repository carries the mirror of this file: it builds the broker
from source and pulls this dashboard from GitHub, with profiles for the schema
registry and a 3-node cluster. Use whichever repo you are actually editing —
they are the same stack seen from either end.

This stack runs the inspection API with `--admin-allow-anonymous`, which serves
message payloads to anyone who can reach the port. It is scoped to local
development; do not carry that flag into anything reachable from outside a
private network.

## Configuration

| Variable | Default | Meaning |
|---|---|---|
| `HOLOCRON_ADMIN_URL` | `http://127.0.0.1:9094` | Base URL of the broker's admin/inspection listener. |
| `HOLOCRON_ADMIN_TOKEN` | *(empty)* | Bearer token for that listener. Leave empty when the broker runs with `--admin-allow-anonymous`. |

Both are **server-only**. Neither is prefixed `NEXT_PUBLIC_`, so the token never reaches the browser bundle.

## What it shows

| View | Source |
|---|---|
| **Overview** — topic and partition counts, open connections, leader, wire version, capabilities, and dropped-event count | `/health`, `/overview` |
| **Topics** — partition count, retention, segment size, account, compaction | `/topics` |
| **Topic detail** — per-partition high watermarks, plus a message browser that decodes keys, values, and headers (falling back to hex for non-UTF-8 payloads) and follows the tail | `/topics/{topic}`, `/topics/{topic}/partitions/{p}/records` |
| **Clients** — one row per wire connection, with its broker-derived role and produce/fetch/commit counters | `/clients` |
| **Groups** — generation, members and their partition assignments, committed offsets, and lag | `/groups`, `/groups/{group}`, `/lag` |

Two things worth knowing about how the broker models the world, because the UI cannot paper over them:

- **There is no first-class producer.** The broker tracks *connections*, not roles. `/clients` returns a `role` of `producer`, `consumer`, `mixed`, or `idle`, derived by the broker from that connection's produce and fetch counters — nothing more. The dashboard renders that classification rather than inventing its own, and shows the counters next to it so you can see what it was based on. Client IDs are self-asserted and unverified; treat them as labels, not identity.
- **Views degrade by capability, not by version.** `/health` returns a `capabilities` array, and a broker gains or loses entries in it depending on how it was started. An embedded broker with no wire listener serves no `/clients`, so that page says so rather than showing an empty table.

## How it talks to the broker

The browser never talks to the broker directly. Every request goes to a Next.js route handler (`/api/broker/...`, `/api/events`) which forwards it server-side.

This is deliberate, for three reasons:

1. The broker's own `--admin-cors-origin` documentation says production dashboards should proxy server-side instead, and it rejects `*` as an origin.
2. Proxying keeps `HOLOCRON_ADMIN_TOKEN` on the server. A browser-side fetch would need the credential in the bundle.
3. The proxy carries a path allowlist, so a crafted URL cannot reach an inspection route the dashboard does not use.

**Live updates are events plus a poll, not events alone.** The broker's SSE stream is lossy by design — it drops events rather than block on a slow subscriber, and reports how many via `events_dropped` on `/overview`. So an event is treated as an invalidation hint that triggers a REST refetch, and every view also refetches on a slow interval. Events make the UI fast; the poll makes it eventually correct. One `EventSource` is shared by the whole tab, because each subscriber costs the broker a slot.

## Development

```bash
pnpm dev        # dev server
pnpm build      # production build
pnpm test       # vitest (pure logic: payload decoding, formatting, the proxy allowlist)
pnpm lint       # eslint
pnpm typecheck  # tsc --noEmit
```

Browse the dev server at `http://localhost:3100`, not `http://127.0.0.1:3100` — Next blocks cross-origin access to its own dev resources, so the `127.0.0.1` spelling serves un-hydrated HTML that silently never fetches anything.

`src/lib/types.ts` mirrors the broker's `broker/internal/inspect/dto.go`. The broker's inspection surface is unstable before v1.0 — when a field moves, that file is the single place to follow it.

## License

MIT — see [LICENSE](LICENSE).
