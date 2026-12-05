// Keeps development away from the production database.
// The production connection strings live in .env.prod (git-ignored, never loaded by Next): only the
// explicit "prod" scripts read it (npm run db:push:prod, npm run db:check -- --prod).
import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";

export const PROD_FILE = ".env.prod";

/** The variables of .env.prod, or null when the file doesn't exist. */
export function prodEnv() {
    return existsSync(PROD_FILE) ? parseEnv(readFileSync(PROD_FILE, "utf8")) : null;
}

/** Which database a URL points to: the Supabase project ref when there is one, else user@host:port/db. */
function identity(url) {
    try {
        const u = new URL(url);
        const ref = u.username.match(/^postgres\.([a-z0-9]+)$/)?.[1] ?? u.hostname.match(/^db\.([a-z0-9]+)\.supabase\.co$/)?.[1];
        return ref ? `supabase:${ref}` : `${u.username}@${u.hostname}:${u.port || 5432}${u.pathname}`;
    } catch {
        return "";
    }
}

/** True when `url` is the production database (as described by .env.prod). */
export function isProdUrl(url) {
    const prod = prodEnv();
    if (!prod || !url) return false;
    const id = identity(url);
    return !!id && [prod.DATABASE_URL, prod.DIRECT_URL].some((p) => p && identity(p) === id);
}

/** Throw when development code is about to use the production database (ALLOW_PROD_DB=1 to do it on purpose). */
export function refuseProd(url, what) {
    if (process.env.ALLOW_PROD_DB === "1" || !isProdUrl(url)) return;
    throw new Error(
        `${what}: .env.local points to the PRODUCTION database. Put your development database in .env.local ` +
            `(production stays in .env.prod and on Vercel). To do it on purpose: ALLOW_PROD_DB=1.`,
    );
}

/** Password hidden, for logs. */
export const masked = (url) => url?.replace(/^([a-z]+:\/\/[^:/@]+):.*@/i, "$1:****@"); // up to the LAST "@": passwords may contain one

/** The URL for the database tools (drizzle-kit, scripts). They need a SESSION connection: through Supabase's transaction
 *  pooler (port 6543) the answers of parallel queries get mixed up, and drizzle-kit crashes ("reading 'replace'").
 *  A Supabase pooler URL on 6543 is switched to 5432 (same host and password, session mode). */
export function toolsUrl(url) {
    try {
        const u = new URL(url);
        if (u.hostname.endsWith(".pooler.supabase.com") && u.port === "6543") {
            u.port = "5432";
            console.log("Note: DIRECT_URL uses the transaction pooler (6543); the session pooler (5432) is used instead. Put the 5432 string in DIRECT_URL.");
            return u.toString();
        }
    } catch {
        /* not a URL: let the tool report it */
    }
    return url;
}
