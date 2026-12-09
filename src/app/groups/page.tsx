"use client";

import { useState } from "react";
import { Badge, Card, ErrorNote, Table } from "@/components/ui";
import { useLive } from "@/hooks/useBroker";
import { formatNumber } from "@/lib/format";
import type { GroupDetail, GroupSummary, Health, LagEntry } from "@/lib/types";

export default function GroupsPage() {
  const [selected, setSelected] = useState<string | null>(null);

  const health = useLive<Health>("/api/broker/health", { pollMs: 30_000 });
  const supported =
    health.data === null || health.data.capabilities.includes("groups");

  const groups = useLive<GroupSummary[]>(supported ? "/api/broker/groups" : null, {
    on: ["group.rebalanced"],
  });
  const lag = useLive<LagEntry[]>(supported ? "/api/broker/lag" : null, {
    on: ["topic.activity", "group.rebalanced"],
    pollMs: 5_000,
  });
  const detail = useLive<GroupDetail>(
    selected ? `/api/broker/groups/${encodeURIComponent(selected)}` : null,
    { on: ["group.rebalanced", "topic.activity"], pollMs: 5_000 },
  );

  if (!supported) {
    return (
      <Card title="Consumer groups">
        <p className="text-sm text-slate-400">
          This broker does not advertise the{" "}
          <code className="rounded bg-slate-800 px-1">groups</code>{" "}
          capability, so there is no group coordinator to inspect.
        </p>
      </Card>
    );
  }

  if (groups.error) return <ErrorNote error={groups.error} />;

  const rows = groups.data ?? [];
  // Total lag per group, so the list answers "is anything falling
  // behind" without opening each group.
  const lagByGroup = new Map<string, number>();
  for (const e of lag.data ?? []) {
    lagByGroup.set(e.group, (lagByGroup.get(e.group) ?? 0) + e.lag);
  }

  return (
    <div className="space-y-6">
      <Card title={`Consumer groups${groups.data ? ` (${rows.length})` : ""}`}>
        {groups.loading ? (
          <p className="text-sm text-slate-500">Loading…</p>
        ) : (
          <Table
            head={["Group", "Generation", "Members", "Topics", "Total lag", ""]}
            empty={rows.length === 0}
          >
            {rows.map((g) => {
              const total = lagByGroup.get(g.name) ?? 0;
              return (
                <tr
                  key={g.name}
                  className={
                    g.name === selected ? "bg-slate-800/50" : "hover:bg-slate-900/60"
                  }
                >
                  <td className="px-3 py-2 font-mono">{g.name}</td>
                  <td className="px-3 py-2 tabular-nums text-slate-400">
                    {g.generation}
                  </td>
                  <td className="px-3 py-2 tabular-nums">
                    {formatNumber(g.member_count)}
                  </td>
                  <td className="px-3 py-2 font-mono text-xs text-slate-400">
                    {g.topics.join(", ") || "—"}
                  </td>
                  <td className="px-3 py-2 tabular-nums">
                    {total > 0 ? (
                      <Badge tone="amber">{formatNumber(total)}</Badge>
                    ) : (
                      <span className="text-slate-500">0</span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        setSelected(g.name === selected ? null : g.name)
                      }
                      className="rounded border border-slate-700 px-2 py-0.5 text-xs text-slate-300 hover:bg-slate-800"
                    >
                      {g.name === selected ? "hide" : "inspect"}
                    </button>
                  </td>
                </tr>
              );
            })}
          </Table>
        )}
      </Card>

      {selected && detail.error && <ErrorNote error={detail.error} />}

      {selected && detail.data && (
        <>
          <Card title={`Members — ${detail.data.name}`}>
            <Table
              head={["Member", "Assigned partitions"]}
              empty={detail.data.members.length === 0}
            >
              {detail.data.members.map((m) => (
                <tr key={m.member_id} className="align-top hover:bg-slate-900/60">
                  <td className="px-3 py-2 font-mono text-xs">{m.member_id}</td>
                  <td className="px-3 py-2 font-mono text-xs text-slate-400">
                    {m.partitions.length === 0
                      ? "none"
                      : m.partitions
                          .map((p) => `${p.topic}/${p.partition}`)
                          .join(", ")}
                  </td>
                </tr>
              ))}
            </Table>
          </Card>

          <Card title={`Committed offsets — ${detail.data.name}`}>
            <Table
              head={["Topic", "Partition", "Committed", "High watermark", "Lag"]}
              empty={detail.data.offsets.length === 0}
            >
              {detail.data.offsets.map((o) => (
                <tr
                  key={`${o.topic}/${o.partition}`}
                  className="hover:bg-slate-900/60"
                >
                  <td className="px-3 py-2 font-mono">{o.topic}</td>
                  <td className="px-3 py-2 font-mono tabular-nums">
                    {o.partition}
                  </td>
                  <td className="px-3 py-2 tabular-nums">
                    {formatNumber(o.committed)}
                  </td>
                  <td className="px-3 py-2 tabular-nums text-slate-400">
                    {formatNumber(o.high_water)}
                  </td>
                  <td className="px-3 py-2 tabular-nums">
                    {o.lag > 0 ? (
                      <span className="text-amber-400">
                        {formatNumber(o.lag)}
                      </span>
                    ) : (
                      <span className="text-slate-500">0</span>
                    )}
                  </td>
                </tr>
              ))}
            </Table>
          </Card>
        </>
      )}
    </div>
  );
}
