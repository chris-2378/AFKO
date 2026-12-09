/**
 * Ndemi, AFKO's built-in assistant. The name comes from "Mongo ma Ndemi", the Bakweri
 * name for Mount Cameroon. The mark: the mountain inside a speech bubble, with a
 * spark for "thinking" - AFKO's own illustration, not any AI provider's logo.
 */
export function NdemiLogo({ size = 40, className = "" }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true" className={`block shrink-0 ${className}`}>
      <defs>
        <linearGradient id="ndemi-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2b3678" />
          <stop offset="1" stopColor="#1a3449" />
        </linearGradient>
        <linearGradient id="ndemi-peak" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#a0ff9f" />
          <stop offset="1" stopColor="#5fd35e" />
        </linearGradient>
      </defs>
      {/* speech bubble */}
      <path d="M8 4h32a6 6 0 0 1 6 6v22a6 6 0 0 1-6 6H22l-9 7v-7H8a6 6 0 0 1-6-6V10a6 6 0 0 1 6-6Z" fill="url(#ndemi-bg)" />
      {/* the mountain, with its snowy summit */}
      <path d="M7 32 18.5 15.5l4.6 6.4 3.4-4.4L41 32Z" fill="url(#ndemi-peak)" />
      <path d="m18.5 15.5 3 4.2-1.6-.6-1.4 1.6-1.3-1.7-1.6.7Z" fill="#fff" />
      {/* the spark */}
      <path d="M35 7.5c.4 2.6 1.4 3.6 4 4-2.6.4-3.6 1.4-4 4-.4-2.6-1.4-3.6-4-4 2.6-.4 3.6-1.4 4-4Z" fill="#fe7e10" />
      <circle cx="29.5" cy="9" r="1.1" fill="#fe7e10" />
    </svg>
  );
}
