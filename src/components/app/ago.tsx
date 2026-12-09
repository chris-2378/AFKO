import { agoFrom } from "@/lib/reports";

/**
 * "3 h ago". A saved offline copy of a page was written earlier than the phone reads it,
 * so the text can differ by the time the page wakes up: that is expected, not an error.
 */
export function Ago({ iso, lang = "en" }: { iso: string | null | undefined; lang?: "en" | "fr" }) {
  return (
    <time dateTime={iso ?? undefined} suppressHydrationWarning>
      {agoFrom(iso, lang)}
    </time>
  );
}
