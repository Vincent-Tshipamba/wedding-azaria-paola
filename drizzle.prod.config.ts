import { defineConfig } from "drizzle-kit";
import { masked, PROD_FILE, prodEnv, toolsUrl } from "./db/env-guard.mjs";

// PRODUCTION database: npm run db:push:prod. Reads only .env.prod (git-ignored), never .env.local.
const prod = prodEnv();
const raw = prod?.DIRECT_URL || prod?.DATABASE_URL;
if (!raw) throw new Error(`${PROD_FILE} is missing or has no DIRECT_URL / DATABASE_URL (see .env.example)`);
const url = toolsUrl(raw); // session connection, not the transaction pooler
console.log(`\n⚠️  PRODUCTION database: ${masked(url)}\n`);

export default defineConfig({
  schema: "./db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  // Our tables only: Supabase's own schemas (auth, storage, realtime) are not ours.
  schemaFilter: ["public"],
  dbCredentials: { url },
});
