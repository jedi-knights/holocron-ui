---
name: holocron-ui
description: Operator's instrument panel for a Holocron broker
colors:
  canvas-slate: "#020617"
  surface-slate: "#0f172a"
  chip-slate: "#1e293b"
  rail-button: "#334155"
  ink-primary: "#f1f5f9"
  ink-body: "#e2e8f0"
  ink-secondary: "#cbd5e1"
  ink-tertiary: "#94a3b8"
  ink-meta: "#64748b"
  ink-null: "#475569"
  ink-sub-null: "#334155"
  signal-sky: "#38bdf8"
  signal-sky-ink: "#7dd3fc"
  signal-sky-tint: "rgba(14,165,233,0.15)"
  live-emerald: "#34d399"
  live-emerald-ink: "#6ee7b7"
  live-emerald-tint: "rgba(16,185,129,0.15)"
  caution-amber: "#fbbf24"
  caution-amber-ink: "#fcd34d"
  caution-amber-tint: "rgba(245,158,11,0.15)"
  caution-amber-mark: "rgba(245,158,11,0.8)"
  fault-red-surface: "rgba(69,10,10,0.3)"
  fault-red-border: "rgba(127,29,29,0.6)"
  fault-red-ink: "#fca5a5"
  fault-red-body: "rgba(254,202,202,0.8)"
typography:
  display:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 400
    lineHeight: 1.4
  headline:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 1.2
    fontVariation: "tabular-nums"
  title:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    letterSpacing: "0.025em"
  body:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    letterSpacing: "0.1em"
  data:
    fontFamily: "ui-monospace, SFMono-Regular, SF Mono, Menlo, Consolas, Liberation Mono, monospace"
    fontSize: "0.875rem"
    fontWeight: 400
    fontVariation: "tabular-nums"
  data-micro:
    fontFamily: "ui-monospace, SFMono-Regular, SF Mono, Menlo, Consolas, Liberation Mono, monospace"
    fontSize: "0.75rem"
    fontWeight: 400
    fontVariation: "tabular-nums"
rounded:
  sm: "4px"
  md: "8px"
  full: "9999px"
spacing:
  xs: "2px"
  sm: "6px"
  md: "12px"
  lg: "16px"
  xl: "24px"
components:
  card:
    backgroundColor: "{colors.surface-slate}"
    rounded: "{rounded.md}"
    padding: "16px"
  card-header:
    backgroundColor: "{colors.surface-slate}"
    textColor: "{colors.ink-primary}"
    typography: "{typography.title}"
    padding: "10px 16px"
  stat-tile:
    backgroundColor: "{colors.surface-slate}"
    rounded: "{rounded.md}"
    padding: "12px 16px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.ink-secondary}"
    rounded: "{rounded.sm}"
    padding: "2px 8px"
  button-ghost-hover:
    backgroundColor: "{colors.chip-slate}"
    textColor: "{colors.ink-secondary}"
  nav-link:
    backgroundColor: "transparent"
    textColor: "{colors.ink-tertiary}"
    rounded: "{rounded.sm}"
    padding: "4px 10px"
  nav-link-active:
    backgroundColor: "{colors.chip-slate}"
    textColor: "{colors.ink-primary}"
  badge-slate:
    backgroundColor: "{colors.chip-slate}"
    textColor: "{colors.ink-secondary}"
    rounded: "{rounded.sm}"
    padding: "2px 6px"
  badge-live:
    backgroundColor: "{colors.live-emerald-tint}"
    textColor: "{colors.live-emerald-ink}"
    rounded: "{rounded.sm}"
    padding: "2px 6px"
  badge-caution:
    backgroundColor: "{colors.caution-amber-tint}"
    textColor: "{colors.caution-amber-ink}"
    rounded: "{rounded.sm}"
    padding: "2px 6px"
  badge-signal:
    backgroundColor: "{colors.signal-sky-tint}"
    textColor: "{colors.signal-sky-ink}"
    rounded: "{rounded.sm}"
    padding: "2px 6px"
---

# Design System: holocron-ui

## Overview

**Creative North Star: "The Operator's Instrument Panel"**

holocron-ui is read next to `top`, `tail -f`, and Grafana, by someone who is already at the terminal and wants to know what the broker is doing right now. The interface is a well-lit, information-dense readout: dark canvas, exact numerals, named states, and a hairline border where one surface ends and another begins. It respects the discipline of the console the operator just came from — monospace for everything that is data, uppercase small labels for everything that is not, no decoration that does not carry meaning.

Precision is the aesthetic. A number is tabular; a null is visibly null; a tombstone says so; a non-UTF8 payload wears an `hex` mark; a missing capability renders as "none reported" rather than an empty table pretending the question was answered. The visual system is calm because the subject matter is not.

Flat by default, tonal in depth. The only atmospheric treatment is the sticky nav's `backdrop-blur` on a semi-transparent canvas, which lets content scroll behind as context rather than foreground. Everything else is a stack of near-black surfaces separated by borders.

**Key Characteristics:**
- Dark-only; a light variant would need a second palette for no operator benefit, so it does not exist.
- Monospace carries every value; uppercase tracking carries every label.
- No shadows; depth is tonal plus hairline border.
- The single brand/info accent is Signal Sky; Live Emerald, Caution Amber, and Fault Red are reserved for broker state.
- Empty, absent, and degraded states name the reason — never a bare blank.

## Colors

The palette is a four-step slate scale against four role accents. Slate carries every structural surface; each accent appears only when the broker is in the state that accent names.

### Primary

- **Signal Sky** (`#38bdf8`): the single brand/info accent. Appears on the `-ui` fragment of the wordmark, the "compacted" topic badge, and the `blue` badge tone. Nowhere else.

### Secondary

- **Live Emerald** (`#34d399`): "live" state only — the connected event-stream dot, the `green` badge tone. If SSE is reconnecting, this color is absent from that element.
- **Caution Amber** (`#fbbf24`): warn state only — a dropped-events counter, the `amber` badge tone, and the inline `hex` mark on a non-UTF8 record value.
- **Fault Red** (`#fca5a5` ink on `rgba(69,10,10,0.3)` surface, `rgba(127,29,29,0.6)` border): broker error surfaces only. Never a decorative red.

### Neutral

- **Canvas Slate** (`#020617`, slate-950): the page canvas. Also the nav background at 80% opacity with `backdrop-blur`.
- **Surface Slate** (`#0f172a` at ~40% opacity, slate-900/40): every card, stat tile, and error note shell.
- **Chip Slate** (`#1e293b`, slate-800): inline chips, active nav link background, badge-slate fill, capability pill background, and every hairline border.
- **Rail Button** (`#334155`, slate-700): the border of every ghost button; not used as a fill.
- **Ink** scale from `#f1f5f9` (primary, large readouts) through `#94a3b8` (tertiary, table cells) to `#64748b` (meta, labels and hints) and `#475569` / `#334155` for null and sub-null renderings.

### Named Rules

**The Signal-Sky Rule.** Sky is the one brand/info accent. It identifies holocron-ui as a product (the wordmark) and marks things the broker tells the operator about ("compacted"). It is never used to mean "selected", "live", "ok", or "warn" — those belong to the slate-active, emerald, amber, and red roles respectively.

**The State Reserves Color Rule.** Emerald, amber, and red appear only when the broker is in the state they name. An element that becomes green for decoration (a success tick on a static row, for instance) is a defect, because an operator trained on this surface will read the green as "live stream connected" or "counter healthy" and act on it.

**The Null-is-Rendered Rule.** A `null` key or value is drawn in `ink-null` as the literal word "null"; a tombstone is "null (tombstone)" with the parenthetical a step dimmer. Empty cells masquerading as data are the defect this rule prevents.

## Typography

**Body font:** system sans — `ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`. No custom typeface. The operator's own system font keeps the dashboard flush with the rest of their desktop.

**Data font:** `ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace`. Every number, identifier, URL, key, value, header, and offset ships in this family with `tabular-nums` applied. This is not decoration — it is how the dashboard says "this is a value, not prose."

**Character:** the pairing reads like the terminal the operator just came from: narrow sans for scanning structure, mono for comparing values at a glance. No italics, no decorative weights, no uppercase in headlines.

### Hierarchy

- **Headline** (`600`, `1.5rem / 24px`, tabular): a single Stat tile's value, the biggest number on a page. Only numbers earn this size.
- **Display** (`400`, `1.125rem / 18px`): the topic name on topic-detail; the one scenic string per route. Rendered in mono (`font-mono`) because topic names are identifiers.
- **Title** (`600`, `0.875rem / 14px`, `tracking-wide`): every card header. Sentence case, no decoration.
- **Body** (`400`, `0.875rem / 14px`): table body copy, prose in cards, hint lines.
- **Label** (`500`, `0.75rem / 12px`, `UPPERCASE`, `tracking-wider`): the caption above a Stat value, table head cells, and the `UPPERCASE` capability key in the Overview's capability list. Labels never carry data — they only name a readout.
- **Data** (`400`, `0.875rem / 14px`, mono, tabular): every value cell in a table, every row in a definition list.
- **Data-micro** (`400`, `0.75rem / 12px`, mono, tabular): offsets, timestamps, key previews, header strings — data too granular for the primary size.

### Named Rules

**The Data-in-Mono Rule.** Anywhere a value is rendered — number, identifier, URL, base64 preview, offset, timestamp, capability key — it is set in the Data or Data-micro role with `tabular-nums`. A number in sans is a label about the number, not the number itself.

**The Label-in-Caps Rule.** Every label that *introduces* a value is uppercase with `0.1em` letter-spacing, set in `ink-meta`. This is what makes the Overview, Stat, and Row components read as a readout rather than a form.

## Layout

A single centered column at `max-width: 72rem` (1152px) with `px-6 py-6` (24px/24px) outer padding. The main shell does not get wider at large breakpoints; dense data earns the columns.

Vertical rhythm between sections is `space-y-6` (24px). Grids inside a section use `gap-4` (16px). The Overview's stat row is `grid-cols-1 sm:grid-cols-2 lg:grid-cols-4` — one tile stacks on phone, two on tablet, four on desktop. No four-column collapse at intermediate widths; the page is not optimized for narrow operator windows.

Cards nest shallowly: a top-level `<Card>` holds either a `<Table>` or a definition list, never another `<Card>`. Depth beyond two levels reads as a form, which is the wrong register for this tool.

The nav is sticky-adjacent (semi-transparent with `backdrop-blur` on a 1px bottom border), the single atmospheric element in the system.

## Elevation & Depth

Flat by default. There are no `box-shadow` values anywhere in the system. Depth is conveyed by two means only:

1. **Tonal layering.** Canvas (`canvas-slate`) → card surface (`surface-slate` at 40% opacity) → inline chip (`chip-slate`) → ghost-button border (`rail-button`). Each step is roughly one slate stop lighter than the one below it.
2. **Hairline border.** A `1px` border in `chip-slate` separates every stacked surface from the one behind it. Table rows are divided by a `chip-slate at 70% opacity` rule rather than alternating-row color.

### Named Rules

**The Flat-by-Default Rule.** Surfaces carry no `box-shadow`. Depth is tonal + border only. If a surface needs to feel "above" its context, it gets a one-tone fill difference and a border; it does not get a shadow.

**The One Atmospheric Touch Rule.** The sticky nav is the system's only atmospheric element: `bg-slate-950/80` with `backdrop-blur`. Content scrolling behind it reads as context, not foreground. Nothing else in the system uses opacity + blur for depth; adding a second such element is a defect because it dilutes the first.

## Shapes

The form language is two radii:

- **`rounded-md` (8px)** on every meaningful container: Card, Stat tile, ErrorNote. Soft enough to feel considered, geometric enough to read as a readout.
- **`rounded-sm` (4px)** on every small interactive element: ghost button, nav link, badge, inline `<code>`. Interactions are smaller than containers, and that visual cascade (bigger surface → smaller control) is how the eye finds the interactive bits.

A single `rounded-full` appears once: the 2×2px live-indicator dot in the nav. No other circles.

No borders are decorative. Every border is a boundary between two surfaces, drawn in `chip-slate` (1px) or `rail-button` (1px, buttons only). No gradient borders, no corner cuts, no clipping masks, no illustrations, no mascots.

## Components

### Buttons

Ghost only. The system has no "primary" solid button because the tool does not ask the operator to commit anything; every button either filters a view or pages through records.

- **Shape:** `rounded-sm` (4px).
- **Ghost / Secondary:** `bg-transparent`, `border 1px rail-button`, `text ink-secondary`, padding `2px 8px`, label in `0.75rem / 12px` sans.
- **Hover:** `bg-chip-slate` fill; border and text unchanged.
- **Disabled:** `opacity: 0.4`, no cursor change (not actionable anyway).
- **Active tab / nav link:** `bg-chip-slate` fill with `ink-primary` text — the only time a "button" earns a fill.

### Chips

- **Default (badge-slate):** `bg-chip-slate`, `text ink-secondary`, `rounded-sm`, padding `2px 6px`, label `0.75rem / 12px` weight 500.
- **Live (badge-live):** `bg live-emerald-tint`, `text live-emerald-ink`.
- **Caution (badge-caution):** `bg caution-amber-tint`, `text caution-amber-ink`.
- **Signal (badge-signal):** `bg signal-sky-tint`, `text signal-sky-ink`. Reserved for broker-asserted facts about a resource (`compacted`).
- **Capability pill:** inline `<code>`, `bg chip-slate`, `text ink-secondary`, `rounded-sm`, padding `2px 6px`. Carries a capability string verbatim from `/health`.

### Cards

- **Shape:** `rounded-md` (8px).
- **Background:** `surface-slate` at 40% opacity against canvas-slate.
- **Border:** 1px `chip-slate` on every edge.
- **Header:** padding `10px 16px`, title in the Title role, optional `actions` slot right-aligned, 1px `chip-slate` bottom border.
- **Body:** padding `16px`.
- **Shadow:** none. The Flat-by-Default Rule holds.

### Stat Tile

The signature component. Renders one named count or state value at a glance.

- **Shape:** `rounded-md` (8px), 1px `chip-slate` border, `surface-slate` at 40% fill.
- **Padding:** `12px 16px`.
- **Label:** Label role, `ink-meta`.
- **Value:** Headline role, `ink-primary` default, `caution-amber` when `tone="warn"`.
- **Hint (optional):** Body-size, `ink-meta`, one line under the value, used to explain *why* the value is what it is.

### Tables

- **Shape:** no outer border or background — the Card around the Table provides both.
- **Head:** uppercase Label role in `ink-meta`, 1px bottom border in `chip-slate`.
- **Body rows:** no alternating fill. Divider is `chip-slate` at 70% opacity. Hover is `bg-slate-900 at 60%` — a very slight warm-up, no outline.
- **Selected / viewed row:** `bg-chip-slate at 50% opacity` (the Partition "viewing" state).
- **Empty state:** a single centered `ink-meta` line reading "Nothing here yet." Never a blank table.

### Error Note

- **Shape:** `rounded-md`, 1px `fault-red-border`, `fault-red-surface` fill, `16px` padding.
- **Heading:** "Broker unreachable" (503) or "Request failed" (other). Weight 500, `fault-red-ink`.
- **Detail:** mono micro, `fault-red-body`, `break-all` for long URLs.
- **Hint (only when unreachable):** one paragraph in `fault-red-body` at 70% carrying the exact `holocrond` invocation the operator needs, with the command typeset as inline `<code>` on a dark fill. The hint names the fix, never just the symptom.

### Navigation

- **Shell:** full-width header, 1px bottom border in `chip-slate`, `bg-slate-950/80` with `backdrop-blur`. The One Atmospheric Touch.
- **Brand:** text wordmark, `holocron` in `ink-primary` + `-ui` in `signal-sky`. No logomark.
- **Links:** nav-link role — ghost at rest (`ink-tertiary`), `ink-body` on hover, `bg-chip-slate` + `ink-primary` when active. The active check is prefix-matched.
- **Live indicator:** right-aligned, three states driven by the broker's `/health.capabilities` — the Capability-Not-Version Rule applied to the transport itself:
  - **`events` capability present + connected:** 2×2px `rounded-full` `live-emerald` dot + the word "live" in `ink-meta` micro.
  - **`events` capability present + disconnected:** the same dot in `ink-null` + "reconnecting" in `ink-meta` micro. Transient by meaning: the stream is advertised and the UI is trying to reach it.
  - **`events` capability absent:** no dot, text "polled only" in `ink-meta` micro, with a `title` attribute explaining that the broker does not advertise the events capability and views refresh via REST poll. This is the fix for the broker-model fact that `/api/v1/events` is not a route at all when the stream is unconfigured — a persistent "reconnecting" against a permanently-404 route would read as a transient blip and send the operator chasing a transport problem that does not exist.

### Signature pattern — the Message Browser

The one route-specific component worth documenting. Renders broker records as a scrollable table with the following invariants:

- **Decoded preview.** Keys and values arrive base64; the UI decodes to UTF-8 where possible and shows the string. Non-UTF8 payloads render as hex with a leading amber `hex` mark (`caution-amber-mark`) so the reader sees the fallback at a glance.
- **Null discrimination.** A null value renders as the literal word "null" in `ink-null`. A tombstone renders as "null (tombstone)" with the parenthetical a step dimmer. Empty cells for either are a defect.
- **Offset provenance.** Every row's offset renders in Data-micro mono. The caption above the table names the exact offset range in view and the current high watermark, so the reader never guesses what they are looking at.
- **Tail following.** A "jump to tail" ghost button becomes a disabled "following tail" label when the window is at the high watermark; the two states share one slot.

## Do's and Don'ts

### Do:

- **Do** render every number and every identifier in the Data or Data-micro role with `tabular-nums`. Sans for prose, mono for values. (The Data-in-Mono Rule.)
- **Do** set every label that introduces a value in the Label role (uppercase, `0.1em` tracking, `ink-meta`). (The Label-in-Caps Rule.)
- **Do** name empty, absent, and degraded states. "Nothing here yet." for empty tables; "none reported" for empty capabilities; a sentence explaining *which* capability is missing when a view degrades.
- **Do** reserve Live Emerald, Caution Amber, and Fault Red for the broker state they name. (The State Reserves Color Rule.)
- **Do** draw depth with a tone step plus a 1px `chip-slate` border. (The Flat-by-Default Rule.)
- **Do** surface a fix inline next to any ErrorNote whose cause has one — the "unreachable" hint carries the actual `holocrond` invocation.

### Don't:

- **Don't** add a light theme. The dashboard is dark-only by explicit decision; a second palette costs a maintenance burden for no operator benefit. (`color-scheme: dark` is set on `:root`.)
- **Don't** add `box-shadow` to any surface. Depth is tonal + border only.
- **Don't** introduce a second atmospheric element (opacity + blur). The nav holds that slot alone.
- **Don't** use Signal Sky to mean "selected", "live", "ok", or "warn". It is the brand/info accent; nothing more. (The Signal-Sky Rule.)
- **Don't** use emerald / amber / red decoratively. If an element becomes green without the broker being live, an operator trained on this surface will read it as live and act on it.
- **Don't** render a null, tombstone, or missing-capability value as a blank cell. State what the broker reports; if the broker reports nothing, state that too. (The Null-is-Rendered Rule.)
- **Don't** nest Cards inside Cards. A Card holds a Table or a definition list, not another Card.
- **Don't** replace the system sans or mono stacks with a web font. The operator's own system font is the correct choice; a web font introduces a loading state the dashboard does not have time for.
