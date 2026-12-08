"use client";

import Link from "next/link";
import { LoadError } from "@/components/app/load-error";

export default function NewsError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <LoadError title="News and rumour checks" retry={retry}>
      <p className="mt-3 text-[0.98rem] leading-relaxed text-slate">
        You can still{" "}
        <Link href="/report" className="font-semibold text-indigo underline underline-offset-2">
          report a case
        </Link>
        : it is saved on your phone and sent when the connection returns.
      </p>
    </LoadError>
  );
}
