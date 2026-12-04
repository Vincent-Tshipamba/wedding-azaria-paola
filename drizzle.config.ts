import { loadEnvConfig } from "@next/env";
import { defineConfig } from "drizzle-kit";
import { refuseProd } from "./db/env-guard.mjs";

// DEVELOPMENT database (.env.local, like `npm run dev`): npm run db:push.
// Production has its own config: drizzle.prod.config.ts (npm run db:push:prod).
loadEnvConfig(process.cwd());
const url = process.env.DIRECT_URL || process.env.DATABASE_URL!; // migrations need a session/direct connection, not the transaction pooler
refuseProd(url, "npm run db:push");

export default defineConfig({
  schema: "./db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url },
});
