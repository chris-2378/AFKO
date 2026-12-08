import { timeAgo } from "@/lib/reports";

type Level = "green" | "yellow" | "red";

const LEVELS: Record<Level, { word: string; cls: string; icon: React.ReactNode }> = {
  green: {
    word: "Normal",
    cls: "bg-forest text-white",
    icon: <circle cx="12" cy="12" r="7" />,
  },
  yellow: {
    word: "Watch",
    cls: "bg-watch text-charcoal",
    icon: <path d="M12 4 3.5 19h17L12 4Z" />,
  },
  red: {
    word: "Danger",
    cls: "bg-error text-white",
    icon: <path d="M8.5 3.5h7l5 5v7l-5 5h-7l-5-5v-7l5-5Z" />,
  },
};

/** Alert level: colour, icon and word together, never colour alone (NFR-USE-02). */
export function AlertBadge({ level, size = "md" }: { level: Level; size?: "md" | "lg" }) {
  const l = LEVELS[level];
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full font-bold ${l.cls} ${
        size === "lg" ? "px-4 py-2 text-[1.05rem]" : "px-3 py-1 text-[0.85rem]"
      }`}
    >
      <svg viewBox="0 0 24 24" className={size === "lg" ? "size-5" : "size-4"} fill="currentColor" aria-hidden="true">
        {l.icon}
      </svg>
      {l.word}
    </span>
  );
}

/** Status panel (FR-PUB-01). */
export function AlertStatus({
  alert,
}: {
  alert: { level: Level; message: string; areas: string[]; approvedBy: string; updatedMinutesAgo: number };
}) {
  return (
    <section aria-label="Current status" className="frost mt-8 rounded-[1.5rem] p-5 md:flex md:items-center md:gap-6 md:p-6">
      <div className="flex items-center gap-3 md:block">
        <p className="text-[0.8rem] font-semibold text-mist md:mb-2">Current status</p>
        <AlertBadge level={alert.level} size="lg" />
      </div>
      <div className="mt-4 min-w-0 flex-1 md:mt-0 md:border-l md:border-white/12 md:pl-6">
        <p className="text-[1.08rem] font-semibold leading-snug text-white">{alert.message}</p>
        <p className="mt-1.5 text-[0.9rem] text-mist">
          {alert.approvedBy
            ? `Areas: ${alert.areas.join(", ")} · Approved by ${alert.approvedBy} · Updated ${timeAgo(alert.updatedMinutesAgo)}`
            : "Alerts are issued only by an authorised organisation."}
        </p>
      </div>
    </section>
  );
}
