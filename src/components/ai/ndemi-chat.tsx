"use client";

import { usePathname } from "next/navigation";
import { Fragment, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useOnline } from "@/hooks/use-online";
import { useLang } from "@/lib/i18n/client";
import { NdemiLogo } from "./ndemi-logo";

type Msg = { role: "user" | "model"; text: string; error?: boolean };
export type AskDetail = { question: string; context?: string };

/** Opens Ndemi with a question about something on the page (see AskNdemi). */
export function askNdemi(detail: AskDetail) {
  window.dispatchEvent(new CustomEvent<AskDetail>("ndemi:ask", { detail }));
}

const COPY = {
  en: {
    open: "Ask Ndemi, AFKO's assistant",
    title: "Ndemi",
    sub: "AFKO's assistant · explains what you see",
    close: "Close",
    hello: "Hello, I am Ndemi. Ask me about anything on this page that is not clear: an alert, a score, a news post or how to report.",
    placeholder: "Ask a question…",
    send: "Send",
    thinking: "Ndemi is thinking…",
    offline: "Ndemi needs a connection. Everything else in AFKO still works offline.",
    note: "Ndemi can make mistakes. Official alerts always come from the approving organisation.",
    clear: "New chat",
    tips: {
      report: ["How do I report shaking?", "What happens after I send a report?", "Can I report without internet?"],
      cases: ["Explain what this page shows", "What does the confidence score mean?", "What is the difference between Watch and Danger?"],
      news: ["Explain the latest news simply", "How do I check a rumour?"],
      portal: ["Explain what this page shows", "How is the confidence score calculated?", "What should I do first here?"],
      home: ["What is AFKO?", "What should I do if I feel shaking?", "How do alerts reach my phone?"],
    },
  },
  fr: {
    open: "Demander à Ndemi, l’assistant d’AFKO",
    title: "Ndemi",
    sub: "L’assistant d’AFKO · explique ce que vous voyez",
    close: "Fermer",
    hello: "Bonjour, je suis Ndemi. Posez-moi une question sur ce qui n’est pas clair sur cette page : une alerte, un score, une actualité ou comment signaler.",
    placeholder: "Posez une question…",
    send: "Envoyer",
    thinking: "Ndemi réfléchit…",
    offline: "Ndemi a besoin d’une connexion. Le reste d’AFKO fonctionne hors ligne.",
    note: "Ndemi peut se tromper. Les alertes officielles viennent toujours de l’organisation qui les approuve.",
    clear: "Nouvelle discussion",
    tips: {
      report: ["Comment signaler une secousse ?", "Que se passe-t-il après mon signalement ?", "Puis-je signaler sans internet ?"],
      cases: ["Explique ce que montre cette page", "Que veut dire le score de confiance ?", "Quelle différence entre Vigilance et Danger ?"],
      news: ["Explique simplement la dernière actualité", "Comment vérifier une rumeur ?"],
      portal: ["Explique ce que montre cette page", "Comment le score de confiance est-il calculé ?", "Par quoi commencer ici ?"],
      home: ["Qu’est-ce qu’AFKO ?", "Que faire si je ressens une secousse ?", "Comment les alertes arrivent-elles sur mon téléphone ?"],
    },
  },
};

/** Light formatting for answers: paragraphs, bullet lists and **bold**. */
function Rich({ text }: { text: string }) {
  const bold = (s: string): ReactNode[] => s.split(/(\*\*[^*]+\*\*)/g).map((p, i) => (p.startsWith("**") && p.endsWith("**") ? <strong key={i}>{p.slice(2, -2)}</strong> : <Fragment key={i}>{p}</Fragment>));
  const blocks = text.replace(/\r/g, "").split(/\n{2,}/);
  return (
    <>
      {blocks.map((b, i) => {
        const lines = b.split("\n").filter((l) => l.trim());
        if (lines.length && lines.every((l) => /^\s*([-*•]|\d+[.)])\s+/.test(l)))
          return (
            <ul key={i} className="ml-4 list-disc space-y-1">
              {lines.map((l, j) => (
                <li key={j}>{bold(l.replace(/^\s*([-*•]|\d+[.)])\s+/, ""))}</li>
              ))}
            </ul>
          );
        return (
          <p key={i}>
            {lines.map((l, j) => (
              <Fragment key={j}>
                {j > 0 && <br />}
                {bold(l.replace(/^#+\s*/, ""))}
              </Fragment>
            ))}
          </p>
        );
      })}
    </>
  );
}

/** Ndemi: the assistant button on every page, and its chat panel. Shown only when switched on. */
export function NdemiChat() {
  const { lang } = useLang();
  const t = COPY[lang];
  const path = usePathname() || "/";
  const online = useOnline();
  const [on, setOn] = useState(false);
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const pending = useRef<AskDetail | null>(null);

  useEffect(() => {
    const show = (v: boolean) => {
      setOn(v);
      if (v) document.documentElement.dataset.ndemi = "on";
      else delete document.documentElement.dataset.ndemi;
    };
    // offline: use the last answer, so the button is still there (and says it needs a connection)
    if (!navigator.onLine) return show(localStorage.getItem("afko-ndemi") === "on");
    fetch("/api/ai/ask", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { on: false }))
      .then((d: { on?: boolean }) => {
        show(!!d.on);
        localStorage.setItem("afko-ndemi", d.on ? "on" : "off");
      })
      .catch(() => {});
  }, []);

  const section: keyof typeof t.tips = path.startsWith("/portal") ? "portal" : path.startsWith("/report") ? "report" : path.startsWith("/cases") ? "cases" : path.startsWith("/news") ? "news" : "home";

  const ask = useCallback(
    async (question: string, context?: string) => {
      const q = question.trim();
      if (!q || busy) return;
      const history = msgs.filter((m) => !m.error).map(({ role, text }) => ({ role, text }));
      setMsgs((m) => [...m, { role: "user", text: q }]);
      setText("");
      if (!navigator.onLine) {
        setMsgs((m) => [...m, { role: "model", text: t.offline, error: true }]);
        return;
      }
      setBusy(true);
      // what the person is looking at, so "explain this" works anywhere
      const page = context ?? (document.querySelector("main")?.innerText ?? "").replace(/\n{3,}/g, "\n\n").slice(0, path.startsWith("/portal") ? 6000 : 2500);
      try {
        const res = await fetch("/api/ai/ask", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ question: q, context: page, page: path, lang, history }),
        });
        const d = (await res.json().catch(() => ({}))) as { answer?: string; error?: string };
        setMsgs((m) => [...m, d.answer ? { role: "model", text: d.answer } : { role: "model", text: d.error ?? "Error", error: true }]);
      } catch {
        setMsgs((m) => [...m, { role: "model", text: t.offline, error: true }]);
      } finally {
        setBusy(false);
      }
    },
    [busy, msgs, path, lang, t.offline],
  );

  // "Explain this" buttons anywhere on the page
  useEffect(() => {
    const onAsk = (e: Event) => {
      const d = (e as CustomEvent<AskDetail>).detail;
      setOpen(true);
      pending.current = d;
    };
    window.addEventListener("ndemi:ask", onAsk);
    return () => window.removeEventListener("ndemi:ask", onAsk);
  }, []);
  useEffect(() => {
    if (open && pending.current && !busy) {
      const d = pending.current;
      pending.current = null;
      void ask(d.question, d.context);
    }
  }, [open, busy, ask]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [msgs, busy]);
  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!on) return null;

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={t.open}
          title={t.open}
          data-ndemi="launcher"
          className="fixed bottom-[max(5.5rem,calc(env(safe-area-inset-bottom)+5rem))] right-3 z-[55] grid size-14 place-items-center rounded-full bg-white shadow-[0_10px_30px_-8px_rgb(34_42_94/0.55)] ring-1 ring-mist/70 transition-transform hover:-translate-y-0.5 md:bottom-6 md:right-6"
        >
          <NdemiLogo size={38} />
          <span className="sr-only">{t.title}</span>
        </button>
      )}
      {open && (
        <div
          role="dialog"
          aria-modal="false"
          aria-labelledby="ndemi-title"
          data-ndemi="panel"
          className="fixed inset-x-2 bottom-2 top-16 z-[80] flex flex-col overflow-hidden rounded-[1.5rem] bg-white shadow-[0_24px_60px_-12px_rgb(20_24_60/0.55)] ring-1 ring-mist/70 sm:inset-x-auto sm:right-4 sm:top-auto sm:h-[min(600px,calc(100svh-6rem))] sm:w-[400px] md:bottom-6 md:right-6"
        >
          <header className="flex items-center gap-3 bg-gradient-to-r from-indigo to-navy px-4 py-3 text-white">
            <NdemiLogo size={36} className="rounded-xl bg-white/10 p-0.5" />
            <div className="min-w-0 flex-1">
              <p id="ndemi-title" className="font-display text-[1.25rem] leading-none">
                {t.title}
              </p>
              <p className="mt-1 truncate text-[0.78rem] text-mist">{t.sub}</p>
            </div>
            {msgs.length > 0 && (
              <button type="button" onClick={() => setMsgs([])} className="rounded-full px-2.5 py-1.5 text-[0.78rem] font-semibold text-mint hover:bg-white/10">
                {t.clear}
              </button>
            )}
            <button type="button" onClick={() => setOpen(false)} aria-label={t.close} className="grid size-9 place-items-center rounded-full hover:bg-white/15">
              <svg viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="m5 5 10 10M15 5 5 15" />
              </svg>
            </button>
          </header>

          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto bg-paper px-3 py-4 text-[0.93rem] leading-relaxed" aria-live="polite">
            <div className="flex gap-2">
              <NdemiLogo size={28} />
              <div className="rounded-2xl rounded-tl-md bg-white px-3.5 py-2.5 text-charcoal shadow-sm">{t.hello}</div>
            </div>
            {msgs.length === 0 && (
              <div className="flex flex-wrap gap-2 pl-9">
                {t.tips[section].map((q) => (
                  <button key={q} type="button" onClick={() => ask(q)} className="rounded-full border border-indigo/25 bg-white px-3 py-1.5 text-left text-[0.84rem] font-semibold text-indigo hover:border-indigo">
                    {q}
                  </button>
                ))}
              </div>
            )}
            {msgs.map((m, i) =>
              m.role === "user" ? (
                <div key={i} className="ml-10 rounded-2xl rounded-tr-md bg-indigo px-3.5 py-2.5 text-white">
                  {m.text}
                </div>
              ) : (
                <div key={i} className="flex gap-2">
                  <NdemiLogo size={28} />
                  <div className={`min-w-0 space-y-2 rounded-2xl rounded-tl-md px-3.5 py-2.5 shadow-sm ${m.error ? "bg-watch/25 text-charcoal" : "bg-white text-charcoal"}`} data-ndemi="answer">
                    <Rich text={m.text} />
                  </div>
                </div>
              ),
            )}
            {busy && (
              <div className="flex items-center gap-2 pl-9 text-[0.85rem] text-slate" role="status">
                <span className="flex gap-1" aria-hidden="true">
                  <span className="size-1.5 animate-bounce rounded-full bg-indigo [animation-delay:-0.2s]" />
                  <span className="size-1.5 animate-bounce rounded-full bg-indigo [animation-delay:-0.1s]" />
                  <span className="size-1.5 animate-bounce rounded-full bg-indigo" />
                </span>
                {t.thinking}
              </div>
            )}
          </div>

          <form
            className="border-t border-mist/60 bg-white p-2.5"
            onSubmit={(e) => {
              e.preventDefault();
              void ask(text);
            }}
          >
            {!online && <p className="mb-2 rounded-xl bg-watch/25 px-3 py-2 text-[0.82rem] text-charcoal">{t.offline}</p>}
            <div className="flex items-end gap-2">
              <label htmlFor="ndemi-input" className="sr-only">
                {t.placeholder}
              </label>
              <textarea
                id="ndemi-input"
                ref={inputRef}
                rows={1}
                maxLength={600}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void ask(text);
                  }
                }}
                placeholder={t.placeholder}
                className="max-h-28 min-h-11 flex-1 resize-none rounded-2xl border border-mist bg-paper px-3.5 py-2.5 text-[0.95rem] text-charcoal outline-none focus:border-indigo"
              />
              <button type="submit" disabled={busy || !text.trim()} className="btn btn-dark !min-h-11 shrink-0 !px-4 text-sm disabled:opacity-40">
                {t.send}
              </button>
            </div>
            <p className="mt-1.5 px-1 text-[0.72rem] leading-snug text-slate">{t.note}</p>
          </form>
        </div>
      )}
    </>
  );
}

/** A small "Explain this" button: opens Ndemi with the given text as context. */
export function AskNdemi({ question, context, label, className = "" }: { question: string; context: string; label?: string; className?: string }) {
  const { lang } = useLang();
  return (
    <button
      type="button"
      onClick={() => askNdemi({ question, context })}
      data-ndemi="explain"
      className={`ndemi-explain inline-flex items-center gap-1.5 rounded-full border border-indigo/25 bg-white px-3 py-1.5 text-[0.82rem] font-semibold text-indigo hover:border-indigo ${className}`}
    >
      <NdemiLogo size={18} />
      {label ?? (lang === "fr" ? "Expliquer avec Ndemi" : "Explain with Ndemi")}
    </button>
  );
}
