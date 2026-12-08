/**
 * Illustrated portraits of mature Black adults (flat style), used until real
 * photos are added. Replace by setting `src` on a node in hero-lines.config.ts.
 */

export type PortraitVariant =
  | "elder-man-grey"
  | "woman-headwrap"
  | "man-glasses-beard"
  | "woman-natural"
  | "man-afro"
  | "elder-woman-wrap";

type Look = {
  bg: string;
  skin: string;
  shade: string;
  cloth: string;
  trim?: string;
  hair?: "afro" | "short" | "bald" | "natural";
  hairColor?: string;
  wrap?: { color: string; pattern: string };
  beard?: boolean;
  moustache?: boolean;
  glasses?: boolean;
  earrings?: string;
};

const LOOKS: Record<PortraitVariant, Look> = {
  "elder-man-grey": { bg: "#d9f7d8", skin: "#6b4127", shade: "#56331e", cloth: "#222a5e", trim: "#a0ff9f", hair: "short", hairColor: "#d9d4cb", beard: true },
  "woman-headwrap": { bg: "#e4e7ee", skin: "#7a4a2b", shade: "#603820", cloth: "#1a3449", wrap: { color: "#fe7e10", pattern: "#222a5e" }, earrings: "#f6c453" },
  "man-glasses-beard": { bg: "#bac1cc", skin: "#4e2f1c", shade: "#3c2314", cloth: "#54587b", hair: "bald", hairColor: "#1a1210", beard: true, glasses: true },
  "woman-natural": { bg: "#cfd3ea", skin: "#5d3820", shade: "#4a2b18", cloth: "#1a3449", trim: "#a0ff9f", hair: "natural", hairColor: "#2a1d18", earrings: "#b8f2a9" },
  "man-afro": { bg: "#e4e7ee", skin: "#87532f", shade: "#6c4124", cloth: "#222a5e", trim: "#f6c453", hair: "afro", hairColor: "#1f1612", moustache: true },
  "elder-woman-wrap": { bg: "#d9f7d8", skin: "#5a3620", shade: "#472917", cloth: "#54587b", wrap: { color: "#222a5e", pattern: "#a0ff9f" }, glasses: true },
};

export function Portrait({ variant }: { variant: PortraitVariant }) {
  const l = LOOKS[variant];
  const hair = l.hairColor ?? "#1f1612";

  return (
    <svg viewBox="0 0 64 64" className="size-full" aria-hidden="true">
      <rect width="64" height="64" fill={l.bg} />
      <g transform="translate(32 40) scale(1.28) translate(-32 -36)">

      {/* back hair volume */}
      {l.hair === "afro" && <circle cx="32" cy="22" r="17" fill={hair} />}
      {l.hair === "natural" && <ellipse cx="32" cy="23" rx="16" ry="14" fill={hair} />}

      {/* shoulders + clothing */}
      <path d="M7 64c2-12 11-18 25-18s23 6 25 18z" fill={l.cloth} />
      {l.trim && <path d="M25 46.5 32 54l7-7.5" fill="none" stroke={l.trim} strokeWidth="2.2" strokeLinejoin="round" />}

      {/* neck, ears, head */}
      <path d="M27 36h10v10.5c-3 2.2-7 2.2-10 0z" fill={l.shade} />
      <ellipse cx="20.6" cy="29" rx="2.4" ry="3.2" fill={l.shade} />
      <ellipse cx="43.4" cy="29" rx="2.4" ry="3.2" fill={l.shade} />
      <ellipse cx="32" cy="28" rx="11.5" ry="13.5" fill={l.skin} />

      {/* hair on top */}
      {l.hair === "short" && <path d="M20.6 25.5c0-8 5-12.5 11.4-12.5s11.4 4.5 11.4 12.5c-2.5-3.5-6.5-5-11.4-5s-8.9 1.5-11.4 5z" fill={hair} />}
      {l.hair === "afro" && <path d="M20.5 26c-1-6 4-11 11.5-11s12.5 5 11.5 11c-3-3-7-4.5-11.5-4.5S23.5 23 20.5 26z" fill={hair} />}
      {l.hair === "natural" && <path d="M20.5 27c0-7.5 5-12 11.5-12s11.5 4.5 11.5 12c-2-4-6-6.5-11.5-6.5S22.5 23 20.5 27z" fill={hair} />}

      {/* head wrap (Cameroonian-style tied wrap) */}
      {l.wrap && (
        <g>
          <path d="M19 26c-1.5-9 5-15 13-15s14.5 6 13 15c-3-3.5-7.5-5-13-5s-10 1.5-13 5z" fill={l.wrap.color} />
          <path d="M26 12.5c2-4 10-4 12 0-1.8 3.5-10.2 3.5-12 0z" fill={l.wrap.color} />
          <path d="M22 19.5c6-3 14-3 20 0M23.5 15.5c5-2 12-2 17 0" fill="none" stroke={l.wrap.pattern} strokeWidth="1.3" strokeLinecap="round" strokeDasharray="2 2.4" />
        </g>
      )}

      {/* face */}
      <ellipse cx="27.5" cy="29" rx="1.3" ry="1.5" fill="#1a1210" />
      <ellipse cx="36.5" cy="29" rx="1.3" ry="1.5" fill="#1a1210" />
      <path d="M25 25.6c1.2-.8 3.2-.8 4.4 0M34.6 25.6c1.2-.8 3.2-.8 4.4 0" stroke={l.hair === "short" || l.hair === "bald" ? "#2a1d18" : "#1a1210"} strokeWidth="1" strokeLinecap="round" fill="none" />
      <path d="M31 31.5c.6 1.6 1.4 1.6 2 0" stroke={l.shade} strokeWidth="1.1" fill="none" strokeLinecap="round" />
      {!l.beard && <path d="M28.6 35.6c2 1.6 4.8 1.6 6.8 0" stroke="#3a1f14" strokeWidth="1.2" fill="none" strokeLinecap="round" />}
      {/* age lines for elders */}
      {(variant === "elder-man-grey" || variant === "elder-woman-wrap") && (
        <path d="M24.5 33.5c.6.9 1.4 1.4 2.2 1.6M39.5 33.5c-.6.9-1.4 1.4-2.2 1.6" stroke={l.shade} strokeWidth=".8" fill="none" strokeLinecap="round" />
      )}

      {l.beard && <path d="M21.5 30c.5 8.5 4.8 13 10.5 13s10-4.5 10.5-13c-1.6 3.2-4.2 4.6-6.4 4.2-1.2 1.8-6.9 1.8-8.2 0-2.2.4-4.8-1-6.4-4.2z" fill={hair} />}
      {l.beard && <path d="M29 36c1.8 1 4.2 1 6 0" stroke={l.skin} strokeWidth="1.1" fill="none" strokeLinecap="round" />}
      {l.moustache && <path d="M28 34.2c2.2-1.3 5.8-1.3 8 0-1.5.6-6.5.6-8 0z" fill={hair} />}

      {l.glasses && (
        <g fill="none" stroke="#1a1210" strokeWidth="1.1">
          <circle cx="27.5" cy="29" r="3.6" />
          <circle cx="36.5" cy="29" r="3.6" />
          <path d="M31.1 29h1.8" />
        </g>
      )}
      {l.earrings && (
        <g fill={l.earrings}>
          <circle cx="20.8" cy="33.6" r="1.4" />
          <circle cx="43.2" cy="33.6" r="1.4" />
        </g>
      )}
      </g>
    </svg>
  );
}
