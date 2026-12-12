import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { Nav } from "@/components/ui";
import "./globals.css";

export const metadata: Metadata = {
  title: "holocron-ui",
  description: "Live view of a Holocron broker: topics, clients, groups, messages",
};

// Permits the blocking `connection()` below. Default under
// cacheComponents is instant=true (route must be fully
// prerenderable); the dashboard is live-only so blocking is fine.
export const instant = false;

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // Force every page to be request-time so the Edge middleware runs
  // and gates the response against the session cookie. Without this,
  // Next.js serves the prerendered HTML shell from CDN cache for
  // routes that look statically renderable (the index page), skipping
  // middleware entirely — a visitor without a session would see an
  // empty dashboard shell (no data, but still an exposed UI
  // surface). The /api/broker/* routes are already dynamic by
  // consuming the request, so they stay gated regardless.
  await connection();
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-slate-950 text-slate-200 antialiased">
        {/* Nav reads usePathname to mark the active link, which is
            request data. Nothing in this dashboard is cacheable — it is
            all live broker state — so the shell streams in rather than
            being prerendered. */}
        <Suspense fallback={<div className="h-14 border-b border-slate-800" />}>
          <Nav />
        </Suspense>
        <main className="mx-auto max-w-6xl px-6 py-6">{children}</main>
      </body>
    </html>
  );
}
