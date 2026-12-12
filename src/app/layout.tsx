import type { Metadata } from "next";
import { Suspense } from "react";
import { Nav } from "@/components/ui";
import "./globals.css";

export const metadata: Metadata = {
  title: "holocron-ui",
  description: "Live view of a Holocron broker: topics, clients, groups, messages",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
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
