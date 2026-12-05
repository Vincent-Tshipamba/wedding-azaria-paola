// npm run db:seed — fills an EMPTY development database with sample data (zones, tables, a waiter, single guests and couples),
// then prints the links to try the invitations, the door scanner and the waiter screen. Refuses the production database.
import { randomBytes } from "node:crypto";
import nextEnv from "@next/env";
import postgres from "postgres";
import { masked, refuseProd, toolsUrl } from "../db/env-guard.mjs";

nextEnv.loadEnvConfig(process.cwd());
const url = toolsUrl(process.env.DIRECT_URL || process.env.DATABASE_URL);
refuseProd(url, "npm run db:seed");
const app = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
const token = () => randomBytes(9).toString("base64url");
const ALL = ["customary", "civil", "talk", "party"];

const sql = postgres(url, { prepare: false });
try {
    console.log("Development database:", masked(url));
    const [{ n }] = await sql`select count(*)::int as n from guests`;
    if (n > 0) {
        console.log(`It already has ${n} guests: nothing done (the seed only fills an empty database).`);
    } else {
        await sql.begin(async (tx) => {
            const [z1, z2] = await tx`insert into zones (name) values ('Zone 1'), ('Zone 2 — près de la scène') returning id`;
            const ts = await tx`insert into tables (name, capacity, zone_id) values
                ('Table 1', 10, ${z1.id}), ('Table 2', 10, ${z1.id}), ('Table 3', 8, ${z2.id}) returning id, name`;
            const waiter = token() + token();
            await tx`insert into waiters (name, phone, token, zone_id) values ('Serveur test', null, ${waiter}, ${z1.id})`;
            const people = [
                // name, companion, status, drink, companionDrink, table, invitedBy
                ["Jean Kabeya", "none", "confirmed", "Primus", null, 0, "azarias"],
                ["Grâce Mutombo", "none", "pending", null, null, 0, "paola"],
                ["M. et Mme Ilunga", "wife", "confirmed", "Tembo", "Fanta", 0, "paola"],
                ["M. et Mme Tshibangu", "wife", "confirmed", "Coca", "Wine", 1, "azarias"],
                ["Mme Kalala et son époux", "husband", "pending", null, null, 1, "paola"],
                ["Patrick Mbuyi", "none", "declined", null, null, null, "azarias"],
                ["Esther Lukusa", "none", "confirmed", "Vitalo", null, 2, "paola"],
            ];
            for (const [name, companion, status, drink, companionDrink, t, invitedBy] of people) {
                await tx`insert into guests (token, name, seats, companion, status, drink, companion_drink, table_id, invited_by, events)
                    values (${token()}, ${name}, ${companion === "none" ? 1 : 2}, ${companion}, ${status}, ${drink}, ${companionDrink},
                            ${t === null ? null : ts[t].id}, ${invitedBy}, ${sql.json(ALL)})`;
            }
            console.log(`Added 2 zones, ${ts.length} tables, 1 waiter and ${people.length} invitations.`);
            console.log(`Waiter screen: ${app}/admin/service/acces/${waiter}`);
        });
        const gs = await sql`select name, token from guests order by id`;
        console.log("Invitations:");
        for (const g of gs) console.log(`  ${g.name.padEnd(26)} ${app}/fr/invitation/${g.token}`);
    }
} catch (e) {
    console.error("FAILED:", e.message ?? e, "\n(Did you run `npm run db:push` first?)");
    process.exitCode = 1;
} finally {
    await sql.end();
}
