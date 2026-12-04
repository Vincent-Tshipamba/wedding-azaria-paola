import { defineConfig } from "drizzle-kit";
import { masked, PROD_FILE, prodEnv } from "./db/env-guard.mjs";

// PRODUCTION database: npm run db:push:prod. Reads only .env.prod (git-ignored), never .env.local.
const prod = prodEnv();
const url = prod?.DIRECT_URL || prod?.DATABASE_URL;
if (!url) throw new Error(`${PROD_FILE} is missing or has no DIRECT_URL / DATABASE_URL (see .env.example)`);
console.log(`\n⚠️  PRODUCTION database: ${masked(url)}\n`);

export default defineConfig({
  schema: "./db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url },
});
