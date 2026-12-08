#!/usr/bin/env node
// French typography: "~?" "~!" "~:" "~;" in source → non-breaking space + mark. Run after editing French copy.
import { readFileSync, writeFileSync } from "node:fs";
for (const f of process.argv.slice(2)) {
  const s = readFileSync(f, "utf8");
  const out = s.replace(/~([?!:;])/g, " $1");
  if (out !== s) writeFileSync(f, out), console.log("fixed", f);
}
