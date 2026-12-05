// npm run db:check            → the development database (.env.local)
// npm run db:check -- --prod  → the production database (.env.prod)
import nextEnv from "@next/env";
import postgres from "postgres";
import { isProdUrl, masked, PROD_FILE, prodEnv, toolsUrl } from "../db/env-guard.mjs";

const prod = process.argv.includes("--prod");
let url;
if (prod) {
    const env = prodEnv();
    url = toolsUrl(env?.DIRECT_URL || env?.DATABASE_URL);
    if (!url) throw new Error(`${PROD_FILE} is missing or empty`);
} else {
    nextEnv.loadEnvConfig(process.cwd());
    url = toolsUrl(process.env.DIRECT_URL || process.env.DATABASE_URL);
}
console.log(`${prod ? "PRODUCTION" : "Development"} database:`, masked(url));
if (!prod && isProdUrl(url)) console.warn("⚠️  .env.local points to the PRODUCTION database!");

const sql = postgres(url, { prepare: false });
try {
    console.log(await sql`select now()`);
    const tables = await sql`select table_name from information_schema.tables where table_schema = 'public' order by 1`;
    console.log("Tables:", tables.map((t) => t.table_name).join(", ") || "(none: run the migration)");
} catch (e) {
    console.error("FAILED:", e.message ?? e);
} finally {
    await sql.end();
}
