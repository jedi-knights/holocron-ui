"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Card } from "@/components/ui";

export default function NotFound() {
  const pathname = usePathname();
  return (
    <Card title="404 — Route not found">
      <div className="space-y-3 text-sm">
        <p className="text-slate-300">
          No dashboard route matches this path.
        </p>
        <p className="font-mono text-xs break-all text-slate-500">
          {pathname || "(unknown path)"}
        </p>
        <p className="text-slate-400">
          The broker is almost certainly fine — this is a dashboard routing
          miss, not a broker error.
        </p>
        <Link
          href="/"
          className="inline-block rounded border border-slate-700 px-2 py-0.5 text-xs text-slate-300 hover:bg-slate-800"
        >
          ← Overview
        </Link>
      </div>
    </Card>
  );
}
