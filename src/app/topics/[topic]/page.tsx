"use client";

import { Fragment, Suspense, use, useState } from "react";
import Link from "next/link";
import { Badge, Card, ErrorNote, Stat, Table } from "@/components/ui";
import { useLive } from "@/hooks/useBroker";
import {
  byteLenOfB64,
  decodeB64,
  formatBytes,
  formatNumber,
  formatRetention,
  formatSegmentBytes,
  formatTimestampNanos,
} from "@/lib/format";
import { tryPrettyJson } from "@/lib/json";
import type { RecordView, RecordsPage, TopicDetail } from "@/lib/types";

const PAGE_SIZE = 50;

export default function TopicPage({
  params,
}: {
  params: Promise<{ topic: string }>;
}) {
  // The topic name arrives as request data, so reading it has to happen
  // inside a Suspense boundary rather than during prerender.
  return (
    <Suspense fallback={<p className="text-sm text-slate-500">Loading…</p>}>
      <TopicView params={params} />
    </Suspense>
  );
}

function TopicView({ params }: { params: Promise<{ topic: string }> }) {
  const { topic } = use(params);
  const name = decodeURIComponent(topic);

  const [partition, setPartition] = useState(0);
  // `null` means follow the tail; a number pins the window to an offset,
  // so paging back does not get yanked forward by the next publish.
  const [from, setFrom] = useState<number | null>(null);
  // The offset currently expanded into the detail panel, or null if
  // none is. Single-expand on purpose: an operator reading a payload is
  // already dense; stacking two detail panels would obscure the stream
  // the row they just clicked came from.
  const [expandedOffset, setExpandedOffset] = useState<number | null>(null);

  const detail = useLive<TopicDetail>(
    `/api/broker/topics/${encodeURIComponent(name)}`,
    { on: ["topic.updated", "topic.activity", "topic.deleted"] },
  );

  const watermarks = detail.data?.partition_watermarks ?? [];
  const high =
    watermarks.find((w) => w.partition === partition)?.high_water ?? 0;

  // Tail: show the last PAGE_SIZE records that exist.
  const effectiveFrom =
    from ?? Math.max(0, high - PAGE_SIZE);

  const records = useLive<RecordsPage>(
    detail.data
      ? `/api/broker/topics/${encodeURIComponent(name)}/partitions/${partition}/records?from=${effectiveFrom}&limit=${PAGE_SIZE}`
      : null,
    { on: ["topic.activity"], pollMs: 5_000 },
  );

  if (detail.error) return <ErrorNote error={detail.error} />;

  const t = detail.data;
  const rows = records.data?.records ?? [];
  const following = from === null;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link href="/topics" className="text-sm text-slate-500 hover:text-slate-300">
          ← Topics
        </Link>
        <h1 className="font-mono text-lg text-slate-100">{name}</h1>
        {t?.compacted && <Badge tone="blue">compacted</Badge>}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Partitions" value={t ? formatNumber(t.partitions) : "—"} />
        <Stat
          label="Total records"
          value={
            t
              ? formatNumber(
                  watermarks.reduce((sum, w) => sum + w.high_water, 0),
                )
              : "—"
          }
          hint="sum of high watermarks"
        />
        <Stat
          label="Retention"
          value={t ? formatRetention(t.retention_ms) : "—"}
        />
        <Stat
          label="Segment size"
          value={t ? formatSegmentBytes(t.segment_bytes) : "—"}
        />
      </div>

      <Card title="Partitions">
        <Table head={["Partition", "High watermark", ""]} empty={watermarks.length === 0}>
          {watermarks.map((w) => (
            <tr
              key={w.partition}
              className={
                w.partition === partition ? "bg-slate-800/50" : "hover:bg-slate-900/60"
              }
            >
              <td className="px-3 py-2 font-mono">{w.partition}</td>
              <td className="px-3 py-2 tabular-nums">
                {formatNumber(w.high_water)}
              </td>
              <td className="px-3 py-2 text-right">
                <button
                  type="button"
                  onClick={() => {
                    setPartition(w.partition);
                    setFrom(null);
                    setExpandedOffset(null);
                  }}
                  className="rounded border border-slate-700 px-2 py-0.5 text-xs text-slate-300 hover:bg-slate-800"
                >
                  {w.partition === partition ? "viewing" : "browse"}
                </button>
              </td>
            </tr>
          ))}
        </Table>
      </Card>

      <Card
        title={`Messages — partition ${partition}`}
        actions={
          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              disabled={effectiveFrom <= 0}
              onClick={() =>
                setFrom(Math.max(0, effectiveFrom - PAGE_SIZE))
              }
              className="rounded border border-slate-700 px-2 py-0.5 text-slate-300 enabled:hover:bg-slate-800 disabled:opacity-40"
            >
              ← older
            </button>
            <button
              type="button"
              disabled={following}
              onClick={() => setFrom(null)}
              className="rounded border border-slate-700 px-2 py-0.5 text-slate-300 enabled:hover:bg-slate-800 disabled:opacity-40"
            >
              {following ? "following tail" : "jump to tail"}
            </button>
          </div>
        }
      >
        <p className="mb-3 text-xs text-slate-500">
          {rows.length === 0
            ? `no records at or after offset ${formatNumber(effectiveFrom)}`
            : `offsets ${formatNumber(rows[0].offset)}–${formatNumber(
                rows[rows.length - 1].offset,
              )} of ${formatNumber(records.data?.high_water ?? high)}`}
        </p>
        {records.error ? (
          <ErrorNote error={records.error} />
        ) : (
          <Table
            head={["Offset", "Timestamp", "Key", "Value", "Size", "Headers"]}
            empty={!records.loading && rows.length === 0}
          >
            {rows.map((r) => (
              <RecordRow
                key={r.offset}
                record={r}
                expanded={expandedOffset === r.offset}
                onToggle={() =>
                  setExpandedOffset((cur) => (cur === r.offset ? null : r.offset))
                }
              />
            ))}
          </Table>
        )}
      </Card>
    </div>
  );
}

/**
 * One record row plus — when expanded — a drill-down panel directly
 * below it. Clicking anywhere on the row toggles the panel; keyboard
 * users use Enter or Space on the focused row.
 */
function RecordRow({
  record,
  expanded,
  onToggle,
}: {
  record: RecordView;
  expanded: boolean;
  onToggle: () => void;
}) {
  const key = decodeB64(record.key_b64);
  const value = decodeB64(record.value_b64);
  return (
    <Fragment>
      <tr
        role="button"
        tabIndex={0}
        aria-expanded={expanded}
        onClick={onToggle}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onToggle();
          }
        }}
        className={`align-top cursor-pointer outline-none focus-visible:bg-slate-800/60 ${
          expanded ? "bg-slate-800/50" : "hover:bg-slate-900/60"
        }`}
      >
        <td className="px-3 py-2 font-mono tabular-nums text-slate-400">
          <span
            aria-hidden
            className={`mr-1 inline-block text-slate-600 ${
              expanded ? "rotate-90" : ""
            } transition-transform`}
          >
            ▸
          </span>
          {record.offset}
        </td>
        <td className="px-3 py-2 whitespace-nowrap text-xs text-slate-400">
          {formatTimestampNanos(record.timestamp)}
        </td>
        <td className="max-w-[12rem] truncate px-3 py-2 font-mono text-xs">
          {record.key_b64 === null ? (
            <span className="text-slate-600">null</span>
          ) : (
            <span title={key.text}>{key.text}</span>
          )}
        </td>
        <td className="max-w-md px-3 py-2 font-mono text-xs break-all">
          {record.value_b64 === null ? (
            <span className="text-slate-600">
              null{" "}
              <span className="not-italic text-slate-700">(tombstone)</span>
            </span>
          ) : (
            <>
              {value.binary && (
                <span className="mr-1 text-amber-500/80">hex</span>
              )}
              {value.text}
            </>
          )}
        </td>
        <td className="px-3 py-2 whitespace-nowrap text-xs text-slate-500">
          {formatBytes(byteLenOfB64(record.key_b64) + byteLenOfB64(record.value_b64))}
        </td>
        <td className="px-3 py-2 text-xs text-slate-400">
          {record.headers && record.headers.length > 0
            ? record.headers
                .map((h) => `${h.key}=${decodeB64(h.value_b64).text}`)
                .join(", ")
            : "—"}
        </td>
      </tr>
      {expanded && (
        <tr className="bg-slate-800/30">
          <td colSpan={6} className="px-4 py-4">
            <RecordDetail record={record} />
          </td>
        </tr>
      )}
    </Fragment>
  );
}

/**
 * The drill-down view for one record.
 *
 * Meta grid up top (offset, timestamp, key, size). Headers below if the
 * record carries any. Then the value, pretty-printed — JSON rendered
 * with 2-space indent and nested JSON strings recursively unwrapped,
 * raw text otherwise, hex-rendered with a marker when the payload is
 * not UTF-8, and the tombstone case stated as itself. The payload sits
 * in a near-black panel so copy-out is cleanly bounded.
 */
function RecordDetail({ record }: { record: RecordView }) {
  const key = decodeB64(record.key_b64);
  const value = decodeB64(record.value_b64);
  const prettyValue =
    !value.binary && record.value_b64 !== null
      ? tryPrettyJson(value.text)
      : null;
  return (
    <div className="space-y-4">
      <dl className="grid gap-x-8 gap-y-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
        <DetailField label="Offset">
          <span className="font-mono tabular-nums text-slate-100">
            {record.offset}
          </span>
        </DetailField>
        <DetailField label="Timestamp">
          <span className="font-mono text-slate-200">
            {formatTimestampNanos(record.timestamp)}
          </span>
        </DetailField>
        <DetailField label="Key">
          {record.key_b64 === null ? (
            <span className="text-slate-600">null</span>
          ) : (
            <span className="font-mono break-all text-slate-200">
              {key.binary && (
                <span className="mr-1 text-amber-500/80">hex</span>
              )}
              {key.text}
            </span>
          )}
        </DetailField>
        <DetailField label="Size">
          <span className="font-mono tabular-nums text-slate-200">
            {formatBytes(
              byteLenOfB64(record.key_b64) + byteLenOfB64(record.value_b64),
            )}
          </span>
        </DetailField>
      </dl>

      {record.headers && record.headers.length > 0 && (
        <section>
          <h3 className="mb-2 text-xs uppercase tracking-wider text-slate-500">
            Headers
          </h3>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 font-mono text-xs">
            {record.headers.map((h, i) => {
              const hv = decodeB64(h.value_b64);
              return (
                <Fragment key={`${h.key}-${i}`}>
                  <dt className="text-slate-500">{h.key}</dt>
                  <dd className="break-all text-slate-300">
                    {hv.binary && (
                      <span className="mr-1 text-amber-500/80">hex</span>
                    )}
                    {hv.text}
                  </dd>
                </Fragment>
              );
            })}
          </dl>
        </section>
      )}

      <section>
        <h3 className="mb-2 flex items-center gap-2 text-xs uppercase tracking-wider text-slate-500">
          Value
          {value.binary && (
            <span className="text-[10px] normal-case tracking-normal text-amber-500/80">
              hex — not UTF-8
            </span>
          )}
          {prettyValue && (
            <span className="text-[10px] normal-case tracking-normal text-slate-600">
              parsed as JSON
            </span>
          )}
        </h3>
        {record.value_b64 === null ? (
          <p className="text-xs text-slate-600">
            null{" "}
            <span className="text-slate-700">
              (tombstone — this partition&apos;s key is deleted at this offset)
            </span>
          </p>
        ) : (
          <pre className="max-h-96 overflow-auto rounded-md border border-slate-800 bg-slate-950 p-3 font-mono text-xs leading-relaxed text-slate-300">
            {prettyValue ?? value.text}
          </pre>
        )}
      </section>
    </div>
  );
}

function DetailField({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wider text-slate-500">
        {label}
      </dt>
      <dd className="mt-1 break-all">{children}</dd>
    </div>
  );
}
