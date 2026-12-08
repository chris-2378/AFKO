// Applies supabase/migrations/*.sql in order, once each. Run: npm run db:migrate
// Reads NEXT_PUBLIC_SUPABASE_URL and SUPABASE_DB_PASSWORD from .env.local.
import { readdirSync, readFileSync } from "node:fs";
import pg from "pg";

const env = Object.fromEntries(
  readFileSync(".env.local", "utf8")
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
);
const ref = new URL(env.NEXT_PUBLIC_SUPABASE_URL).hostname.split(".")[0];
const password = env.SUPABASE_DB_PASSWORD;
if (!password) throw new Error("SUPABASE_DB_PASSWORD missing in .env.local");

// Direct host first; then the shared pooler (session mode) in common regions.
const REGIONS = ["eu-central-1", "eu-west-1", "eu-west-2", "eu-west-3", "us-east-1", "us-east-2", "us-west-1", "ap-southeast-1", "ap-south-1", "sa-east-1", "ca-central-1", "ap-northeast-1", "ap-southeast-2", "eu-north-1"];
const candidates = [
  { label: "direct", host: `db.${ref}.supabase.co`, port: 5432, user: "postgres" },
  ...REGIONS.flatMap((r) => [0, 1].map((n) => ({ label: `pooler aws-${n}-${r}`, host: `aws-${n}-${r}.pooler.supabase.com`, port: 5432, user: `postgres.${ref}` }))),
];

async function connect() {
  for (const c of candidates) {
    const client = new pg.Client({ host: c.host, port: c.port, user: c.user, password, database: "postgres", ssl: { rejectUnauthorized: false }, connectionTimeoutMillis: 8000 });
    try {
      await client.connect();
      console.log(`connected via ${c.label}`);
      return client;
    } catch (e) {
      await client.end().catch(() => {});
      if (/password authentication failed/i.test(e.message)) throw new Error("Database password was rejected.");
    }
  }
  throw new Error("Could not reach the database on any known host.");
}

const client = await connect();
await client.query("create table if not exists public._migrations (name text primary key, applied_at timestamptz not null default now())");
await client.query("alter table public._migrations enable row level security");
const done = new Set((await client.query("select name from public._migrations")).rows.map((r) => r.name));
const files = readdirSync("supabase/migrations").filter((f) => f.endsWith(".sql")).sort();
for (const f of files) {
  if (done.has(f)) {
    console.log(`skip  ${f}`);
    continue;
  }
  const sql = readFileSync(`supabase/migrations/${f}`, "utf8");
  try {
    await client.query("begin");
    await client.query(sql);
    await client.query("insert into public._migrations (name) values ($1)", [f]);
    await client.query("commit");
    console.log(`apply ${f}`);
  } catch (e) {
    await client.query("rollback");
    console.error(`FAILED ${f}: ${e.message}`);
    process.exitCode = 1;
    break;
  }
}
await client.end();
