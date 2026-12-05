import { loadEnvConfig } from "@next/env";
import { defineConfig } from "drizzle-kit";
import { refuseProd, toolsUrl } from "./db/env-guard.mjs";

// DEVELOPMENT database (.env.local, like `npm run dev`): npm run db:push.
// Production has its own config: drizzle.prod.config.ts (npm run db:push:prod).
loadEnvConfig(process.cwd());
const url = toolsUrl(process.env.DIRECT_URL || process.env.DATABASE_URL!); // migrations need a session connection, not the transaction pooler
refuseProd(url, "npm run db:push");

export default defineConfig({
  schema: "./db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  // Our tables only: Supabase's own schemas (auth, storage, realtime) are not ours.
  schemaFilter: ["public"],
  dbCredentials: { url },
});
