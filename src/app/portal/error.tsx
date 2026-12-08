"use client";

import { LoadError } from "@/components/app/load-error";

export default function PortalError({ retry }: { error: unknown; retry: () => void }) {
  return <LoadError title="AFKO portal" retry={retry} />;
}
