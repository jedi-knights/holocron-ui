"use client";

import { Badge, Card, ErrorNote, Table } from "@/components/ui";
import { useLive } from "@/hooks/useBroker";
import { formatNumber, timeAgo } from "@/lib/format";
import type { ClientInfo, ClientRole, Health } from "@/lib/types";

const ROLE_TONE: Record<ClientRole, "slate" | "green" | "blue" | "amber"> = {
  idle: "slate",
  producer: "green",
  consumer: "blue",
  mixed: "amber",
};

export default function ClientsPage() {
  const health = useLive<Health>("/api/broker/health", { pollMs: 30_000 });
  const supported =
    health.data === null || health.data.capabilities.includes("clients");

  const clients = useLive<ClientInfo[]>(supported ? "/api/broker/clients" : null, {
    on: ["client.activity"],
    pollMs: 5_000,
  });

  if (!supported) {
    return (
      <Card title="Clients">
        <p className="text-sm text-slate-400">
          This broker does not advertise the{" "}
          <code className="rounded bg-slate-800 px-1">clients</code>{" "}
          capability — it has no wire listener, so there are no
          connections to list. An embedded broker is the usual case.
        </p>
      </Card>
    );
  }

  if (clients.error) return <ErrorNote error={clients.error} />;

  const rows = clients.data ?? [];

  return (
    <Card title={`Connections${clients.data ? ` (${rows.length})` : ""}`}>
      <p className="mb-3 text-xs text-slate-500">
        The broker tracks connections, not roles: each
        &ldquo;role&rdquo; below is the broker&apos;s own classification
        from that connection&apos;s produce and fetch counters. Client
        IDs are self-asserted and unverified.
      </p>
      {clients.loading ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : (
        <Table
          head={[
            "Conn",
            "Client ID",
            "Remote",
            "Role",
            "Produce",
            "Fetch",
            "Commit",
            "Last activity",
          ]}
          empty={rows.length === 0}
        >
          {rows.map((c) => (
            <tr key={c.conn_id} className="hover:bg-slate-900/60">
              <td className="px-3 py-2 font-mono tabular-nums text-slate-400">
                {c.conn_id}
              </td>
              <td className="px-3 py-2 font-mono text-xs">
                {c.client_id || <span className="text-slate-600">—</span>}
              </td>
              <td className="px-3 py-2 font-mono text-xs text-slate-400">
                {c.remote_addr}
              </td>
              <td className="px-3 py-2">
                <span className="flex flex-wrap gap-1">
                  <Badge tone={ROLE_TONE[c.role] ?? "slate"}>{c.role}</Badge>
                  {(c.group_requests > 0 || c.commit_requests > 0) && (
                    <Badge>group member</Badge>
                  )}
                </span>
              </td>
              <td className="px-3 py-2 tabular-nums">
                {formatNumber(c.produce_requests)}
              </td>
              <td className="px-3 py-2 tabular-nums">
                {formatNumber(c.fetch_requests)}
              </td>
              <td className="px-3 py-2 tabular-nums">
                {formatNumber(c.commit_requests)}
              </td>
              <td className="px-3 py-2 whitespace-nowrap text-xs text-slate-400">
                {timeAgo(c.last_activity_at)}
              </td>
            </tr>
          ))}
        </Table>
      )}
    </Card>
  );
}
