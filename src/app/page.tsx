"use client";

import { Card, ErrorNote, Stat } from "@/components/ui";
import { useLive } from "@/hooks/useBroker";
import { formatNumber } from "@/lib/format";
import type { Health, Overview } from "@/lib/types";

export default function OverviewPage() {
  const overview = useLive<Overview>("/api/broker/overview");
  const health = useLive<Health>("/api/broker/health", {
    on: ["topic.created", "topic.deleted"],
    pollMs: 30_000,
  });

  if (overview.error) return <ErrorNote error={overview.error} />;

  const o = overview.data;
  const h = health.data;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Topics" value={o ? formatNumber(o.topic_count) : "—"} />
        <Stat
          label="Partitions"
          value={o ? formatNumber(o.partition_count) : "—"}
        />
        <Stat
          label="Connections"
          value={o ? formatNumber(o.open_connections) : "—"}
          hint="wire only — MQTT listeners excluded"
        />
        <Stat
          label="Events dropped"
          value={o ? formatNumber(o.events_dropped) : "—"}
          tone={o && o.events_dropped > 0 ? "warn" : "normal"}
          hint={
            o && o.events_dropped > 0
              ? "live stream has gaps; views reconcile by polling"
              : "live stream complete"
          }
        />
      </div>

      <Card title="Broker">
        {h ? (
          <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
            <Row label="Status" value={h.status} />
            <Row label="Node ID" value={h.node_id || "—"} />
            <Row label="Leader" value={h.is_leader ? "yes" : "no"} />
            <Row label="Wire version" value={`v${h.wire_version}`} />
            <Row
              label="Wire listener"
              value={o?.wire_listener ? "listening" : "none"}
            />
            <Row
              label="Event subscribers"
              value={o ? formatNumber(o.events_subscribers) : "—"}
            />
            <div className="sm:col-span-2">
              <dt className="text-xs uppercase tracking-wider text-slate-500">
                Capabilities
              </dt>
              <dd className="mt-1.5 flex flex-wrap gap-1.5">
                {h.capabilities.length === 0 ? (
                  <span className="text-slate-500">none reported</span>
                ) : (
                  h.capabilities.map((c) => (
                    <code
                      key={c}
                      className="rounded bg-slate-800 px-1.5 py-0.5 text-xs text-slate-300"
                    >
                      {c}
                    </code>
                  ))
                )}
              </dd>
            </div>
          </dl>
        ) : (
          <p className="text-sm text-slate-500">
            {health.error ?? "Loading…"}
          </p>
        )}
      </Card>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wider text-slate-500">
        {label}
      </dt>
      <dd className="mt-0.5 font-mono text-slate-200">{value}</dd>
    </div>
  );
}
