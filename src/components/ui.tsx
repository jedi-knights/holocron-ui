"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEventStreamStatus, type EventStreamStatus } from "@/hooks/useBroker";

export function Card({
  title,
  children,
  actions,
}: {
  title: string;
  children: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <section className="rounded-lg border border-slate-800 bg-slate-900/40">
      <header className="flex items-center justify-between border-b border-slate-800 px-4 py-2.5">
        <h2 className="text-sm font-semibold tracking-wide text-slate-200">
          {title}
        </h2>
        {actions}
      </header>
      <div className="p-4">{children}</div>
    </section>
  );
}

export function Stat({
  label,
  value,
  hint,
  tone = "normal",
}: {
  label: string;
  value: string | number;
  hint?: string;
  tone?: "normal" | "warn";
}) {
  return (
    <div className="rounded-lg border border-slate-800 bg-slate-900/40 px-4 py-3">
      <div className="text-xs uppercase tracking-wider text-slate-500">
        {label}
      </div>
      <div
        className={`mt-1 text-2xl font-semibold tabular-nums ${
          tone === "warn" ? "text-amber-400" : "text-slate-100"
        }`}
      >
        {value}
      </div>
      {hint && <div className="mt-1 text-xs text-slate-500">{hint}</div>}
    </div>
  );
}

export function Table({
  head,
  children,
  empty,
}: {
  head: string[];
  children: React.ReactNode;
  empty?: boolean;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-500">
            {head.map((h) => (
              <th key={h} className="px-3 py-2 font-medium whitespace-nowrap">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800/70">{children}</tbody>
      </table>
      {empty && (
        <p className="px-3 py-6 text-center text-sm text-slate-500">
          Nothing here yet.
        </p>
      )}
    </div>
  );
}

export function Badge({
  children,
  tone = "slate",
}: {
  children: React.ReactNode;
  tone?: "slate" | "green" | "amber" | "blue";
}) {
  const tones = {
    slate: "bg-slate-800 text-slate-300",
    green: "bg-emerald-500/15 text-emerald-300",
    amber: "bg-amber-500/15 text-amber-300",
    blue: "bg-sky-500/15 text-sky-300",
  };
  return (
    <span
      className={`inline-flex items-center rounded px-1.5 py-0.5 text-xs font-medium ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

/**
 * Renders a broker failure as itself rather than an empty table.
 *
 * 503 is the ordinary case — no broker running, or the wrong admin
 * address — so it gets the hint instead of a generic message.
 */
export function ErrorNote({ error }: { error: string }) {
  const unreachable = error.includes("cannot reach broker");
  return (
    <div className="rounded-lg border border-red-900/60 bg-red-950/30 px-4 py-3 text-sm">
      <p className="font-medium text-red-300">
        {unreachable ? "Broker unreachable" : "Request failed"}
      </p>
      <p className="mt-1 font-mono text-xs break-all text-red-200/80">
        {error}
      </p>
      {unreachable && (
        <p className="mt-2 text-xs text-red-200/70">
          Start the broker with an admin listener, e.g.{" "}
          <code className="rounded bg-black/30 px-1">
            holocrond --admin-listen 127.0.0.1:9094 --admin-allow-anonymous
          </code>
          , and point <code>HOLOCRON_ADMIN_URL</code> at it.
        </p>
      )}
    </div>
  );
}

export function Nav() {
  const pathname = usePathname();
  const status = useEventStreamStatus();
  const links = [
    { href: "/", label: "Overview" },
    { href: "/topics", label: "Topics" },
    { href: "/clients", label: "Clients" },
    { href: "/groups", label: "Groups" },
  ];
  return (
    <header className="border-b border-slate-800 bg-slate-950/80 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-6 px-6 py-3">
        <Link href="/" className="text-sm font-semibold text-slate-100">
          holocron<span className="text-sky-400">-ui</span>
        </Link>
        <nav className="flex items-center gap-1">
          {links.map((l) => {
            const active =
              l.href === "/" ? pathname === "/" : pathname.startsWith(l.href);
            return (
              <Link
                key={l.href}
                href={l.href}
                className={`rounded px-2.5 py-1 text-sm transition-colors ${
                  active
                    ? "bg-slate-800 text-slate-100"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {l.label}
              </Link>
            );
          })}
        </nav>
        <StreamIndicator status={status} />
      </div>
    </header>
  );
}

/**
 * The right-side event-stream indicator.
 *
 * Three states, driven by the broker's /health.capabilities:
 *  - "unsupported": no dot, "polled only". The broker does not
 *    advertise the events capability, so the dashboard reconciles via
 *    REST poll alone. Says so instead of looping on "reconnecting"
 *    against a route that does not exist.
 *  - "live": emerald dot + "live". EventSource is open.
 *  - "reconnecting": slate dot + "reconnecting". Stream advertised but
 *    not currently connected, or still opening on first mount.
 */
function StreamIndicator({ status }: { status: EventStreamStatus }) {
  if (status === "unsupported") {
    return (
      <div
        className="ml-auto text-xs text-slate-500"
        title="This broker does not advertise the events capability. Views refresh via REST poll."
      >
        polled only
      </div>
    );
  }
  return (
    <div className="ml-auto flex items-center gap-2 text-xs text-slate-500">
      <span
        className={`h-2 w-2 rounded-full ${
          status === "live" ? "bg-emerald-400" : "bg-slate-600"
        }`}
        aria-hidden
      />
      {status === "live" ? "live" : "reconnecting"}
    </div>
  );
}
