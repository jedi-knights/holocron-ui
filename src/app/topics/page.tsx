"use client";

import Link from "next/link";
import { Badge, Card, ErrorNote, Table } from "@/components/ui";
import { useLive } from "@/hooks/useBroker";
import { formatNumber, formatRetention, formatSegmentBytes } from "@/lib/format";
import type { TopicSummary } from "@/lib/types";

export default function TopicsPage() {
  const { data, error, loading } = useLive<TopicSummary[]>(
    "/api/broker/topics",
    { on: ["topic.created", "topic.updated", "topic.deleted"] },
  );

  if (error) return <ErrorNote error={error} />;

  const topics = data ?? [];

  return (
    <Card title={`Topics${data ? ` (${topics.length})` : ""}`}>
      {loading ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : (
        <Table
          head={["Topic", "Partitions", "Retention", "Segment", "Account", ""]}
          empty={topics.length === 0}
        >
          {topics.map((t) => (
            <tr key={t.name} className="hover:bg-slate-900/60">
              <td className="px-3 py-2">
                <Link
                  href={`/topics/${encodeURIComponent(t.name)}`}
                  className="font-mono text-sky-300 hover:underline"
                >
                  {t.name}
                </Link>
              </td>
              <td className="px-3 py-2 tabular-nums">
                {formatNumber(t.partitions)}
              </td>
              <td className="px-3 py-2 text-slate-400">
                {formatRetention(t.retention_ms)}
              </td>
              <td className="px-3 py-2 text-slate-400">
                {formatSegmentBytes(t.segment_bytes)}
              </td>
              <td className="px-3 py-2 font-mono text-xs text-slate-400">
                {t.account || "—"}
              </td>
              <td className="px-3 py-2">
                {t.compacted && <Badge tone="blue">compacted</Badge>}
              </td>
            </tr>
          ))}
        </Table>
      )}
    </Card>
  );
}
