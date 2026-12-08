// Builds the offline Fako map (FR-OFF-06): one PMTiles file cut from the
// latest Protomaps OpenStreetMap build, saved to public/maps/fako.pmtiles.
//
// Needs the pmtiles CLI on your PATH: https://github.com/protomaps/go-pmtiles/releases
// Run: npm run map:offline        (about 5–20 MB, depending on max zoom)
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const BBOX = "8.9,3.9,9.5,4.4"; // same area as AFKO_MAP_BOUNDS in src/lib/map/map-config.ts
const MAX_ZOOM = process.env.MAX_ZOOM ?? "15";

async function latestBuild() {
  for (let d = 0; d <= 10; d++) {
    const day = new Date(Date.now() - d * 86_400_000).toISOString().slice(0, 10).replaceAll("-", "");
    const url = `https://build.protomaps.com/${day}.pmtiles`;
    let res;
    try {
      res = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(10_000) });
    } catch (error) {
      throw new Error(
        `Could not reach the Protomaps build server. Check your connection or set PMTILES_SOURCE to a known build URL. ${error.message}`,
        { cause: error },
      );
    }
    if (res.ok) return url;
    if (res.status !== 404) throw new Error(`Protomaps returned HTTP ${res.status} for ${url}.`);
  }
  throw new Error("No Protomaps build found in the last 10 days.");
}

const source = process.env.PMTILES_SOURCE ?? (await latestBuild());
mkdirSync("public/maps", { recursive: true });
console.log(`Extracting Fako (${BBOX}, max zoom ${MAX_ZOOM}) from ${source}`);
const windowsGoBin = join(process.env.USERPROFILE ?? "", "go", "bin");
const windowsCli = [join(windowsGoBin, "pmtiles.exe"), join(windowsGoBin, "go-pmtiles.exe")].find(existsSync);
const cli = process.env.PMTILES_BIN ?? (process.platform === "win32" && windowsCli ? windowsCli : "pmtiles");
const run = spawnSync(cli, ["extract", source, "public/maps/fako.pmtiles", `--bbox=${BBOX}`, `--maxzoom=${MAX_ZOOM}`], { stdio: "inherit" });
if (run.error) {
  throw new Error(`Could not start PMTiles CLI "${cli}". Install go-pmtiles, add it to PATH, or set PMTILES_BIN.`, { cause: run.error });
}
if (run.status !== 0) {
  throw new Error(`PMTiles extraction failed with exit code ${run.status}.`);
}
console.log("Saved public/maps/fako.pmtiles");
