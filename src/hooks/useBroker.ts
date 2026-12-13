"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { EventKind, Health } from "@/lib/types";

// basePath is mirrored into NEXT_PUBLIC_BASE_PATH in next.config.ts so
// it lands in the client bundle. Next.js prefixes Link and asset URLs
// but not raw fetch() / EventSource targets, so every network call the
// UI makes from the browser prepends this explicitly.
const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/**
 * Subscribes to the broker's event stream, shared by every consumer on
 * the page.
 *
 * One EventSource per tab, not per hook: each subscriber costs the
 * broker a slot and raises the odds it drops events for everyone
 * (see events_dropped on /overview).
 */
type Listener = (kind: EventKind) => void;

let source: EventSource | null = null;
let connected = false;
const listeners = new Set<Listener>();
const connectionListeners = new Set<() => void>();

/*
 * Capability store, shared by every consumer on the page.
 *
 * The broker's /health reports which inspection features it serves. The
 * "events" capability is the one this hook gates on: when it is absent,
 * /api/v1/events is not a route at all and opening an EventSource would
 * loop against a 404 forever, lighting the Nav indicator with a
 * permanent "reconnecting" that reads as a transient blip but is
 * actually permanent. The dashboard still reconciles against REST on a
 * slow poll, so "no events" is a working mode — the UI just has to say
 * so instead of lying about the transport.
 *
 * Polled slowly, not on an event: the capabilities set is a boot-time
 * property of the broker, and the one event that could change it is
 * the one we may not be subscribed to yet.
 */
const CAPABILITIES_POLL_MS = 30_000;
let capabilities: ReadonlySet<string> | null = null;
let capabilitiesTimer: number | null = null;
let capabilitiesInFlight: AbortController | null = null;
const capabilityListeners = new Set<() => void>();

async function loadCapabilities(): Promise<void> {
  capabilitiesInFlight?.abort();
  const ctl = new AbortController();
  capabilitiesInFlight = ctl;
  try {
    const res = await fetch(`${BASE_PATH}/api/broker/health`, {
      signal: ctl.signal,
      cache: "no-store",
    });
    if (!res.ok || ctl.signal.aborted) return;
    const body = (await res.json()) as Health;
    const next = new Set(body.capabilities);
    // Identity comparison on the serialized form so unchanged capability
    // sets do not notify (and do not tear down a healthy EventSource).
    const prev = capabilities;
    if (
      prev &&
      prev.size === next.size &&
      [...next].every((c) => prev.has(c))
    ) {
      return;
    }
    capabilities = next;
    capabilityListeners.forEach((notify) => notify());
    syncSource();
  } catch {
    // Ignore: the next poll tick retries. Leaving `capabilities` as it
    // was keeps the UI on its last-known truth rather than flapping to
    // "unsupported" on a transient fetch error.
  }
}

function ensureCapabilities() {
  if (typeof window === "undefined") return;
  if (capabilitiesTimer !== null) return;
  void loadCapabilities();
  capabilitiesTimer = window.setInterval(
    () => void loadCapabilities(),
    CAPABILITIES_POLL_MS,
  );
}

const KINDS: EventKind[] = [
  "topic.created",
  "topic.updated",
  "topic.deleted",
  "topic.activity",
  "client.activity",
  "group.rebalanced",
];

function setConnected(next: boolean) {
  if (connected === next) return;
  connected = next;
  connectionListeners.forEach((notify) => notify());
}

/**
 * Open or close the EventSource to match the current capability state.
 *
 * Called from both the capability refresh (so a broker that drops the
 * "events" capability tears down a running stream) and from the live
 * subscriber hook (so the first subscriber on a page that mounts
 * before capabilities resolve catches up once they do).
 */
function syncSource() {
  if (typeof window === "undefined") return;
  const hasEvents = capabilities !== null && capabilities.has("events");
  if (hasEvents && !source) {
    source = new EventSource(`${BASE_PATH}/api/events`);
    source.onopen = () => setConnected(true);
    source.onerror = () => setConnected(false);
    // The proxy answers 200 even when the broker's own stream is down, so
    // that EventSource keeps retrying. It says so with this event —
    // without it the indicator would read "live" off a connection that
    // carries nothing.
    source.addEventListener("upstream.down", () => setConnected(false));
    for (const kind of KINDS) {
      source.addEventListener(kind, () => {
        listeners.forEach((l) => l(kind));
      });
    }
  } else if (!hasEvents && source) {
    source.close();
    source = null;
    setConnected(false);
  }
}

function ensureSource() {
  ensureCapabilities();
  syncSource();
}

/**
 * Current state of the broker's event stream, with capability gating.
 *
 *  - `unsupported`: the broker does not advertise the `events`
 *    capability on /health, so there is no stream to open. Views still
 *    reconcile against the slow REST poll — the dashboard is correct,
 *    just not pushed.
 *  - `live`: EventSource is open and has not reported an error.
 *  - `reconnecting`: stream is advertised but not currently connected,
 *    or has not yet opened on first mount.
 */
export type EventStreamStatus = "unsupported" | "live" | "reconnecting";

export function useEventStreamStatus(): EventStreamStatus {
  const caps = useSyncExternalStore(
    (notify) => {
      ensureCapabilities();
      capabilityListeners.add(notify);
      return () => {
        capabilityListeners.delete(notify);
      };
    },
    () => capabilities,
    () => null,
  );
  const live = useSyncExternalStore(
    (notify) => {
      ensureSource();
      connectionListeners.add(notify);
      return () => {
        connectionListeners.delete(notify);
      };
    },
    () => connected,
    () => false,
  );
  // Caps not yet loaded: hold on "reconnecting" rather than flashing
  // "unsupported" — the capability may well be present and the fetch
  // is in flight.
  if (caps === null) return "reconnecting";
  if (!caps.has("events")) return "unsupported";
  return live ? "live" : "reconnecting";
}

export interface LiveResult<T> {
  data: T | null;
  error: string | null;
  /** True only for the first load, so refreshes do not blank the view. */
  loading: boolean;
  refresh: () => void;
}

interface Snapshot<T> {
  path: string;
  data: T | null;
  error: string | null;
}

/**
 * Fetches `path` from the proxy and keeps it current.
 *
 * Refetches when a relevant event arrives, and also on a slow interval.
 * The interval is not redundant: the broker drops events rather than
 * block on a slow subscriber, so an event-only view would silently
 * drift from reality after a single drop. Events make it fast; the poll
 * makes it eventually correct.
 */
export function useLive<T>(
  path: string | null,
  opts: { on?: EventKind[]; pollMs?: number } = {},
): LiveResult<T> {
  const { on = KINDS, pollMs = 10_000 } = opts;
  const [snap, setSnap] = useState<Snapshot<T> | null>(null);

  const inFlight = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    if (!path) return;
    inFlight.current?.abort();
    const ctl = new AbortController();
    inFlight.current = ctl;
    try {
      const res = await fetch(`${BASE_PATH}${path}`, { signal: ctl.signal, cache: "no-store" });
      const body = await res.json();
      if (ctl.signal.aborted) return;
      if (!res.ok) {
        setSnap({ path, data: null, error: body?.error ?? `${res.status} ${res.statusText}` });
      } else {
        setSnap({ path, data: body as T, error: null });
      }
    } catch (err) {
      if (!ctl.signal.aborted) {
        setSnap({ path, data: null, error: (err as Error).message });
      }
    }
  }, [path]);

  // The trigger set is compared by content, not identity, so a caller
  // passing an inline array does not re-subscribe on every render.
  const onKey = on.join(",");

  useEffect(() => {
    if (!path) return;
    ensureSource();

    // eslint-disable-next-line react-hooks/set-state-in-effect -- load() is async: it sets state in a promise continuation, not synchronously, which is the "subscribe to an external system" case the rule permits. The rule cannot see through the await.
    void load();

    const kinds = onKey.split(",") as EventKind[];
    const listener: Listener = (kind) => {
      if (kinds.includes(kind)) void load();
    };
    listeners.add(listener);
    const timer = window.setInterval(() => void load(), pollMs);
    return () => {
      listeners.delete(listener);
      window.clearInterval(timer);
      inFlight.current?.abort();
    };
  }, [path, pollMs, onKey, load]);

  // Derived, not stored: while `path` has changed but its first
  // response has not landed, the data in hand belongs to the previous
  // path and must not be shown as this one's.
  const fresh = snap !== null && snap.path === path;
  return {
    data: fresh ? snap.data : null,
    error: fresh ? snap.error : null,
    loading: path !== null && !fresh,
    refresh: load,
  };
}
