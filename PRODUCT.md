# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary: operators and SREs inspecting a running Holocron broker — someone who already has a terminal open, wants to see what the broker is actually doing right now, and is often diagnosing something. Secondary: developers building producers/consumers against a local broker who use the same surface to answer "is my code producing/consuming what I think it is?". Design decisions tilt toward the operator case; the developer case inherits the same precision.

## Product Purpose

A read-only, real-time dashboard for a Holocron broker's inspection (admin) listener. It surfaces the broker's own truth — topics and partitions, in-partition messages, wire connections and their derived roles, consumer-group membership, committed offsets, and lag — and keeps it current against a live broker. Success is that someone diagnosing a broker reaches the right view in one or two clicks and trusts what they see, including when a capability is missing.

## Positioning

The dashboard mirrors the broker's model — it never invents concepts the broker does not expose. The broker does not track a first-class producer; it tracks connections and derives a `role` of `producer | consumer | mixed | idle` from that connection's counters. The dashboard renders that classification alongside the counters it was derived from, rather than synthesizing a producer registry the broker does not have. Likewise, views degrade by capability (`/health.capabilities`), not by version: a broker without a wire listener serves no `/clients`, and the page says so instead of showing an empty table. "Shows the broker's truth, labeled as the broker labels it" is the claim a neighboring tool could not truthfully make without doing the same work.

## Operating Context

Two usage scenes, same codebase:

- **Local dev** — `pnpm dev` next to `holocrond --admin-allow-anonymous`, dashboard at `http://localhost:3000`, developer iterating on a producer/consumer and watching message flow and lag.
- **Hosted / managed** (planned, not yet built) — a hosted companion to Holocron where authenticated users point the dashboard at their own broker's admin URL. Deployment story beyond local dev is explicitly open; auth model for the hosted case is not yet decided.

The dashboard is read-only in both scenes — no produce, no commit, no admin mutation. Live updates are an SSE event stream treated as an invalidation hint plus a slow REST poll: events make the UI fast, the poll keeps it eventually correct even when the broker drops events (reported via `events_dropped` on `/overview`). One `EventSource` is shared by the whole tab because each subscriber costs the broker a slot.

## Capabilities and Constraints

**Views**

- Overview: topic / partition / connection counts, leader, wire version, capabilities, dropped-event count (`/health`, `/overview`).
- Topics list: partition count, retention, segment size, account, compaction (`/topics`).
- Topic detail: per-partition high watermarks plus a message browser that decodes keys, values, and headers (UTF-8 preferred, hex fallback) and follows the tail (`/topics/{topic}`, `/topics/{topic}/partitions/{p}/records`).
- Clients: one row per wire connection with its broker-derived role and produce / fetch / commit counters (`/clients`).
- Groups: generation, members and assignments, committed offsets, lag (`/groups`, `/groups/{group}`, `/lag`).

**Constraints**

- The browser never talks to the broker directly. Every request goes through a Next.js route handler (`/api/broker/...`, `/api/events`) that forwards server-side, carrying a path allowlist so a crafted URL cannot reach an inspection route the dashboard does not use.
- `HOLOCRON_ADMIN_URL` and `HOLOCRON_ADMIN_TOKEN` are server-only (no `NEXT_PUBLIC_` prefix); the token never reaches the browser bundle.
- Broker DTOs are the source of truth; `src/lib/types.ts` mirrors `broker/internal/inspect/dto.go`. The broker's inspection surface is unstable before v1.0, and when a field moves, `types.ts` is the single place to follow it.
- Client IDs on the wire are self-asserted and unverified; the dashboard renders them as labels, never as identity.
- A view whose capability is absent must state the reason; it must not render an empty table as if the data were simply missing.

**Terminology (must match broker DTOs, unchanged)**

`topic`, `partition`, `high watermark`, `connection` (not "producer"), `role` (`producer | consumer | mixed | idle`, broker-derived), `group`, `generation`, `member`, `assignment`, `committed offset`, `lag`, `capabilities`, `events_dropped`.

**Open product decisions**

- Deployment story for the hosted/managed case: auth, multi-tenancy, how a user supplies a broker URL and token, pricing/licensing. All undecided; design work must not invent claims about them.
- Whether a future write surface (produce, commit reset, admin mutation) ever lands here, or stays in a separate tool. Current product truth: read-only only.

## Brand Commitments

- **Terminology** mirrors the broker's DTOs and README verbatim. No renames, no softening ("connection", not "client"; `role`, not "kind").
- **Voice** matches the current `README.md` register: deliberate, precise, named failure modes over marketing adjectives. Lines like "views degrade by capability, not by version" and "an event is treated as an invalidation hint that triggers a REST refetch" set the tone — UI copy should sound like that, not like a product site.
- **Visual identity**: no inheritance from the parent Holocron project. The dashboard stands alone visually; a visual world will be chosen later in new-work.
- **Name**: `holocron-ui` (the companion dashboard to `holocron`, the parent broker project at `github.com/jedi-knights/holocron`).

## Evidence on Hand

- `README.md` — the canonical description of what the dashboard shows, how it talks to the broker, and the two broker-modeling facts the UI cannot paper over (no first-class producer; capability-based degradation).
- `src/lib/types.ts` — the mirror of the broker's `broker/internal/inspect/dto.go`; the single place UI code consults for the shape of broker data.
- `.env.example` — the full configuration surface (two server-only variables).
- `src/app/**` — the current working implementation of every view listed under Capabilities.
- Vitest suite covering payload decoding, formatting, and the proxy allowlist.

No deployed instance, case study, testimonial, customer list, pricing, licensing, SLA, or benchmark exists yet. Future work must not fabricate any of these.

## Product Principles

1. **Show the broker's truth, labeled as the broker labels it.** Never invent concepts (first-class producers, synthesized identities, derived groupings) the broker does not expose. When the broker is ambiguous (self-asserted client IDs, counter-derived roles), surface the ambiguity next to the value.
2. **Degrade by capability, not by version.** If a capability is absent, say so and say why. An empty table for a missing capability is a bug.
3. **Events are hints; polling is correctness.** The UI stays eventually consistent even when the broker drops events. Do not design flows that assume SSE is lossless or that a single event is authoritative.
4. **The server holds the credential.** The browser learns neither the admin URL nor the token. Every broker call is proxied through a path-allowlisted server route.
5. **Operator-first precision.** Someone diagnosing under pressure outranks visual flourish. Numbers are exact, units are labeled, states are named; nothing animates for its own sake.
