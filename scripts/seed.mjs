/**
 * Seed script, run manually by Daniel:  npm run seed
 *
 * 1. Applies db/schema.sql (safe to re-run).
 * 2. Inserts the founder pin if it is not already on the wall:
 *    "Ship my first product", Daniel Fuster, Personal, no deadline.
 *    It starts unclaimed under a placeholder author key. Daniel then opens
 *    the site, taps "Claim as mine" on the pin, and enters OWNER_KEY to
 *    bind it to his browser. Edit the wording below before seeding if the
 *    final goal changes, or remove and re-pin as owner after claiming.
 *
 * Requires DATABASE_URL in the environment. No fake goals or cheers are
 * seeded, ever. The wall starts honest.
 */
import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set. Copy .env.example to .env.local, fill it in, then run:");
  console.error("  set -a; source .env.local; set +a; npm run seed");
  process.exit(1);
}

const sql = neon(url);
const schema = readFileSync(new URL("../db/schema.sql", import.meta.url), "utf8");
for (const statement of schema.split(";").map((s) => s.trim()).filter(Boolean)) {
  await sql.query(statement);
}
console.log("Schema applied.");

const FOUNDER = {
  name: "Daniel Fuster",
  goal: "Ship my first product",
  category: "Personal",
  deadlineMonth: null,
};

const existing = await sql`
  SELECT id FROM goals WHERE name = ${FOUNDER.name} AND is_founder = true LIMIT 1`;
if (existing.length > 0) {
  console.log("Founder pin already on the wall, nothing to seed.");
} else {
  await sql`
    INSERT INTO goals (name, goal, category, deadline_month, author_key, is_founder, claimed)
    VALUES (${FOUNDER.name}, ${FOUNDER.goal}, ${FOUNDER.category}, ${FOUNDER.deadlineMonth},
            'founder-unclaimed', true, false)`;
  console.log(`Founder pin seeded: "${FOUNDER.goal}" (${FOUNDER.name}, ${FOUNDER.category}).`);
  console.log("Next: open the site, tap Claim as mine on the pin, enter OWNER_KEY.");
}
