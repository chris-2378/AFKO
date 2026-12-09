"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/app/page-header";
import { Navbar } from "@/components/navbar";

/**
 * Shown when the server could not reach the database (bad connection, outage).
 * If the app has a saved copy of this page, it switches to that copy instead, so the
 * last cases and news stay readable. This matters on a computer where the app was
 * installed from a local server: with no internet, that server still answers but has
 * no data. `data-afko-load-error` tells the service worker never to save this page.
 */
export function LoadError({ title, retry, children }: { title: string; retry: () => void; children?: React.ReactNode }) {
  const [trying, setTrying] = useState(false);

  useEffect(() => {
    const sw = navigator.serviceWorker?.controller;
    if (!sw || new URLSearchParams(location.search).has("saved") || location.pathname.startsWith("/portal")) return;
    const ch = new MessageChannel();
    ch.port1.onmessage = (e) => {
      if (e.data === true) location.replace(`${location.pathname}?saved=1`);
    };
    sw.postMessage({ type: "HAS", path: location.pathname, lang: document.documentElement.lang === "fr" ? "fr" : "en", anyLang: true }, [ch.port2]);
  }, []);

  return (
    <>
      <Navbar />
      <main id="top">
        <PageHeader title={title} />
        <section className="bg-paper px-5 pb-24 pt-8 md:pt-12">
          <div role="alert" data-afko-load-error="" className="mx-auto max-w-[560px] rounded-[1.5rem] border border-mist/70 bg-white p-6 md:p-7">
            <p className="font-display text-[1.5rem] leading-tight text-charcoal">Could not load the latest information.</p>
            <p className="mt-2 text-[0.98rem] leading-relaxed text-slate">
              The connection to AFKO dropped or is very slow. Check your internet and try again.
            </p>
            {children}
            <button
              type="button"
              disabled={trying}
              onClick={() => {
                setTrying(true);
                retry();
                setTimeout(() => setTrying(false), 4000);
              }}
              className="btn btn-dark mt-5 w-full sm:w-auto"
            >
              {trying ? "Trying again…" : "Try again"}
            </button>
          </div>
        </section>
      </main>
    </>
  );
}
