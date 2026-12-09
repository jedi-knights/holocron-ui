"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { EventKind } from "@/lib/types";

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

function ensureSource() {
  if (source || typeof window === "undefined") return;
  source = new EventSource("/api/events");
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
}

/**
 * True while the event stream is connected.
 *
 * The EventSource is an external store, so it is read as one — that
 * keeps the "already open by the time this hook mounts" case from
 * needing a setState inside an effect.
 */
export function useEventStreamStatus(): boolean {
  return useSyncExternalStore(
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
      const res = await fetch(path, { signal: ctl.signal, cache: "no-store" });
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
