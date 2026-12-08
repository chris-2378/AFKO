"use client";

import { useLang } from "@/lib/i18n/client";

/**
 * Mount Cameroon summit: one symbol, the same on every AFKO map and in every map key.
 * A small fuchsia badge with a white peak, a colour and shape no other map mark uses,
 * kept small (18 px) so it never hides the marks around it.
 */
export const SUMMIT = { name: "Mount Cameroon summit", lat: 4.203, lon: 9.17, elevationM: 4040 } as const;
export const SUMMIT_COLOR = "#b5179e";

export function SummitSymbol({ size = 18 }: { size?: number }) {
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} aria-hidden="true" className="block shrink-0 drop-shadow-[0_1px_2px_rgb(0_0_0/0.45)]">
      <circle cx="10" cy="10" r="9" fill={SUMMIT_COLOR} stroke="#fff" strokeWidth="2" />
      <path d="M4.6 13.6 8.4 7.4l1.7 2.5 1.2-1.6 4.1 5.3Z" fill="#fff" />
    </svg>
  );
}

/** The key row, identical in every legend. */
export function SummitKeyRow({ className = "" }: { className?: string }) {
  const fr = useLang().lang === "fr";
  return (
    <p className={`flex items-center gap-2 ${className}`}>
      <SummitSymbol size={16} />
      <span>
        {fr ? "Sommet du mont Cameroun" : "Mount Cameroon summit"} <span className="text-slate">({fr ? "4 040 m" : "4,040 m"})</span>
      </span>
    </p>
  );
}
