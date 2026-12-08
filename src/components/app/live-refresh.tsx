"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useLowPower } from "@/hooks/use-low-power";
import { supabaseBrowser } from "@/lib/supabase/browser";

/**
 * NFR-PER-01: refreshes the page's server data within seconds of new evidence,
 * events or alerts (Supabase Realtime, metadata only), with a 20-second check as
 * a fallback. Paused while the tab is hidden and slowed on a low battery (FR-OFF-08).
 */
export function LiveRefresh({ label = "Live" }: { label?: string }) {
  const router = useRouter();
  const lowPower = useLowPower();
  const [updatedAt, setUpdatedAt] = useState(() => Date.now());
  const [connected, setConnected] = useState(false);
  const pending = useRef<number | null>(null);

  useEffect(() => {
    const refresh = () => {
      if (document.hidden) return;
      if (pending.current) window.clearTimeout(pending.current);
      // one refresh for a burst of changes (a station batch touches many rows)
      pending.current = window.setTimeout(() => {
        router.refresh();
        setUpdatedAt(Date.now());
      }, 1500);
    };
    const db = supabaseBrowser();
    const channel = lowPower
      ? null
      : db
          .channel(`afko-live-${Math.random().toString(36).slice(2)}`)
          .on("postgres_changes", { event: "INSERT", schema: "public", table: "public_map_updates" }, refresh)
          .subscribe((status) => setConnected(status === "SUBSCRIBED"));
    const poll = window.setInterval(refresh, lowPower ? 120_000 : 20_000);
    const onVisible = () => !document.hidden && refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      if (channel) void db.removeChannel(channel);
      window.clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisible);
      if (pending.current) window.clearTimeout(pending.current);
    };
  }, [router, lowPower]);

  return (
    <p className="inline-flex items-center gap-2 text-[0.8rem] text-slate" role="status" aria-live="off">
      <span className={`size-2 rounded-full ${connected && !lowPower ? "animate-pulse bg-forest" : "bg-slate/50"}`} aria-hidden="true" />
      {lowPower ? "Battery saver: refreshing every 2 minutes" : connected ? label : "Checking every 20 s"} · updated{" "}
      {/* the server renders in UTC, the phone in local time: the first render may differ */}
      <time suppressHydrationWarning dateTime={new Date(updatedAt).toISOString()}>
        {new Date(updatedAt).toLocaleTimeString([], { timeStyle: "short" })}
      </time>
    </p>
  );
}
