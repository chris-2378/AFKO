import { SITE } from "@/lib/constants";

/**
 * AFKO mark: Mount Cameroon (Fako) drawn as the broad stratovolcano it is:
 * a wide stone massif with a forest belt at its foot, lava ridges running
 * from the summit, thin bands of cloud wrapped around the top, and a fine
 * seismic trace along the base. `id` keeps gradient ids unique per instance.
 */
export function LogoMark({ id, className = "" }: { id: string; className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stopColor="#1A3449" />
          <stop offset="1" stopColor="#222A5E" />
        </linearGradient>
        <linearGradient id={`${id}-rock`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#EEF0F4" />
          <stop offset="0.38" stopColor="#BAC1CC" />
          <stop offset="0.72" stopColor="#7C8C86" />
          <stop offset="1" stopColor="#3F6B4C" />
        </linearGradient>
        <linearGradient id={`${id}-shade`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#222A5E" stopOpacity="0" />
          <stop offset="1" stopColor="#222A5E" stopOpacity=".55" />
        </linearGradient>
        <clipPath id={`${id}-clip`}>
          <circle cx="20" cy="20" r="20" />
        </clipPath>
      </defs>

      <g clipPath={`url(#${id}-clip)`}>
        <rect width="40" height="40" fill={`url(#${id}-sky)`} />
        {/* faint horizon light behind the massif */}
        <ellipse cx="20" cy="27" rx="22" ry="8" fill="#A0FF9F" opacity=".06" />

        {/* the massif: long, gentle shield profile */}
        <path
          d="M-1 31.5C5 29.6 9.4 25.2 13 20.4c1.9-2.6 3.3-5.3 4.7-6.8.6-.6 1.3-.9 2.1-.9h1c.9 0 1.7.4 2.3 1.1 1.4 1.6 2.8 4.1 4.6 6.6 3.5 4.8 8 9.2 13.3 11.1V40H-1z"
          fill={`url(#${id}-rock)`}
        />
        {/* eastern (shaded) flank */}
        <path
          d="M20.8 12.7c.9 0 1.7.4 2.3 1.1 1.4 1.6 2.8 4.1 4.6 6.6 3.5 4.8 8 9.2 13.3 11.1V40H22.6c.4-9.6-.2-19-1.8-27.3z"
          fill={`url(#${id}-shade)`}
        />
        {/* lava ridges from the summit */}
        <path
          d="M19 14.2c-1.4 3.6-3.4 7.4-6.4 11M20.1 14.4c-.6 4-1.8 8.6-4 12.8M21.6 14.6c1 3.8 2.8 8 5.4 11.6"
          fill="none"
          stroke="#1E1E1E"
          strokeOpacity=".22"
          strokeWidth=".55"
          strokeLinecap="round"
        />

        {/* cloud bands wrapped around the summit */}
        <g fill="none" stroke="#F4F5F7" strokeLinecap="round">
          <path d="M11.2 17.2c3-.9 6.2-1 9.2-.4 2.4.5 4.6.4 7-.3" strokeWidth="1.6" opacity=".92" />
          <path d="M14.6 19.8c2.6-.5 5-.4 7.4.2 2 .4 3.8.3 5.6-.2" strokeWidth="1.1" opacity=".7" />
          <path d="M8.4 21.9c1.8-.4 3.6-.4 5.2.1" strokeWidth=".9" opacity=".5" />
        </g>

        {/* forest belt and foothills in front */}
        <path d="M-1 33.4c3.2-1.6 6.4-2.2 9.6-1.6 2.6-1.4 5.6-1.8 8.4-1 3.2-1.6 7-1.8 10.6-.6 3.6-1.4 8.2-1.2 13.4.8V41H-1z" fill="#1E1E1E" />

        {/* seismic trace along the base */}
        <path
          d="M5 35.6h7.4l1.2-2.2 1.6 4.2 1.4-3.2 1 1.2H35"
          fill="none"
          stroke="#A0FF9F"
          strokeWidth=".9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      <circle cx="20" cy="20" r="19.6" fill="none" stroke="#BAC1CC" strokeOpacity=".28" strokeWidth=".8" />
    </svg>
  );
}

export function Logo({ id, className = "" }: { id: string; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark id={id} className="size-9" />
      <span className="font-display text-[1.45rem] leading-none tracking-[0.06em]">{SITE.name}</span>
    </span>
  );
}
