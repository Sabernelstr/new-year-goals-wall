import { neon } from "@neondatabase/serverless";
import { CATEGORIES, type Category, type Goal, type ListResult } from "./types";

/**
 * Data layer.
 *
 * Production: Postgres via DATABASE_URL (Neon serverless driver; works with
 * Neon and Supabase connection strings). If DATABASE_URL is missing in
 * production the API fails loudly with a setup state, it never silently
 * falls back to memory.
 *
 * Local dev without DATABASE_URL: in-memory store, clearly flagged to the
 * client as devMode. ALLOW_MEMORY_STORE=1 forces the memory store (for
 * local production-build verification only; never set it on Vercel).
 */

export class SetupError extends Error {}
export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

interface GoalRow {
  id: number;
  name: string;
  goal: string;
  category: Category;
  deadlineMonth: number | null;
  createdAt: string;
  authorKey: string;
  isFounder: boolean;
  claimed: boolean;
}

interface MemoryDb {
  goals: GoalRow[];
  cheers: { goalId: number; actorKey: string }[];
  nextId: number;
}

const g = globalThis as unknown as { __goalsMemoryDb?: MemoryDb };
function memoryDb(): MemoryDb {
  if (!g.__goalsMemoryDb) g.__goalsMemoryDb = { goals: [], cheers: [], nextId: 1 };
  return g.__goalsMemoryDb;
}

function useMemory(): boolean {
  if (process.env.ALLOW_MEMORY_STORE === "1") return true;
  if (process.env.DATABASE_URL) return false;
  if (process.env.NODE_ENV === "production") {
    throw new SetupError(
      "DATABASE_URL is not set. Provision a Postgres database (Neon or Supabase) and set DATABASE_URL. See README."
    );
  }
  return true;
}

export function isDevMode(): boolean {
  return !process.env.DATABASE_URL;
}

function sql() {
  return neon(process.env.DATABASE_URL!);
}

let schemaReady: Promise<void> | null = null;
async function ensureSchema(q: ReturnType<typeof sql>) {
  if (!schemaReady) {
    schemaReady = (async () => {
      await q.query(`CREATE TABLE IF NOT EXISTS goals (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        name TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 40),
        goal TEXT NOT NULL CHECK (char_length(goal) BETWEEN 3 AND 160),
        category TEXT NOT NULL CHECK (category IN ('Health','Money','Career','Business','Learning','Family','Faith','Creativity','Personal')),
        deadline_month INT CHECK (deadline_month BETWEEN 1 AND 12),
        author_key TEXT NOT NULL,
        is_founder BOOLEAN NOT NULL DEFAULT false,
        claimed BOOLEAN NOT NULL DEFAULT false,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
      await q.query(`CREATE UNIQUE INDEX IF NOT EXISTS goals_author_key_unique ON goals (author_key)`);
      await q.query(`CREATE INDEX IF NOT EXISTS goals_created_at_idx ON goals (created_at DESC)`);
      await q.query(`CREATE TABLE IF NOT EXISTS cheers (
        goal_id BIGINT NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
        actor_key TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        PRIMARY KEY (goal_id, actor_key))`);
      await q`INSERT INTO goals (name, goal, category, deadline_month, author_key, is_founder, claimed)
        SELECT 'Daniel Fuster', 'Ship my first product', 'Personal', NULL, 'founder-unclaimed', true, false
        WHERE NOT EXISTS (SELECT 1 FROM goals WHERE name = 'Daniel Fuster' AND is_founder = true)`;
    })();
  }
  return schemaReady;
}

/* ---------------- validation / trust ---------------- */

const LINK_PATTERN = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|co|xyz|link|site|online|app|dev|me|gg|ly)\b)/i;
const BLOCKED_WORDS = ["fuck", "shit", "bitch", "nigger", "faggot"];
export const RESERVED_NAME = /^\s*daniel\s+fuster\s*$/i;

export function validatePin(name: string, goal: string, category: string, deadlineMonth: unknown) {
  const cleanName = name.trim();
  const cleanGoal = goal.trim();
  if (cleanName.length < 1 || cleanName.length > 40)
    throw new HttpError(400, "Add your name or handle (up to 40 characters).");
  if (cleanGoal.length < 3 || cleanGoal.length > 160)
    throw new HttpError(400, "Your goal needs 3 to 160 characters. One goal, said plainly.");
  if (!CATEGORIES.includes(category as Category))
    throw new HttpError(400, "Pick a category for your goal.");
  if (
    deadlineMonth !== null &&
    deadlineMonth !== undefined &&
    (!Number.isInteger(deadlineMonth) || (deadlineMonth as number) < 1 || (deadlineMonth as number) > 12)
  )
    throw new HttpError(400, "Deadline month must be between January and December.");
  if (LINK_PATTERN.test(cleanName) || LINK_PATTERN.test(cleanGoal))
    throw new HttpError(400, "No links on the wall. Pin the goal, not an advert.");
  const lower = `${cleanName} ${cleanGoal}`.toLowerCase();
  if (BLOCKED_WORDS.some((w) => lower.includes(w)))
    throw new HttpError(400, "Keep it clean. Reword that and pin again.");
  return {
    name: cleanName,
    goal: cleanGoal,
    category: category as Category,
    deadlineMonth: (deadlineMonth as number | null) ?? null,
  };
}

export function isOwnerKey(key: string | null): boolean {
  const owner = process.env.OWNER_KEY;
  return Boolean(owner && key && key === owner);
}

/* Rate limiting: sliding window per bucket key. In-memory, so on Vercel it
   is per-instance and best-effort. It blunts casual spam; it is not a
   substitute for a shared limiter if the wall gets hammered. */
const buckets = new Map<string, number[]>();
export function rateLimit(bucket: string, limit: number, windowMs: number) {
  const now = Date.now();
  const hits = (buckets.get(bucket) ?? []).filter((t) => now - t < windowMs);
  if (hits.length >= limit)
    throw new HttpError(429, "Slow down a little. Try again in a few minutes.");
  hits.push(now);
  buckets.set(bucket, hits);
}

/* ---------------- queries ---------------- */

function toGoal(row: GoalRow, cheerCount: number, cheeredByMe: boolean, anonKey: string): Goal {
  return {
    id: row.id,
    name: row.name,
    goal: row.goal,
    category: row.category,
    deadlineMonth: row.deadlineMonth,
    createdAt: row.createdAt,
    cheerCount,
    cheeredByMe,
    mine: row.authorKey === anonKey,
    isFounder: row.isFounder,
    claimed: row.claimed,
  };
}

export async function listGoals(opts: {
  anonKey: string;
  category?: string | null;
  search?: string;
  sort?: string;
}): Promise<ListResult> {
  const { anonKey } = opts;
  let rows: GoalRow[];
  let cheerRows: { goalId: number; actorKey: string }[];

  if (useMemory()) {
    const db = memoryDb();
    rows = [...db.goals];
    cheerRows = [...db.cheers];
  } else {
    const q = sql();
  await ensureSchema(q);
    const goalData = await q`
      SELECT id, name, goal, category, deadline_month, created_at, author_key, is_founder, claimed
      FROM goals ORDER BY created_at DESC LIMIT 500`;
    const cheerData = await q`SELECT goal_id, actor_key FROM cheers`;
    rows = goalData.map((r) => ({
      id: Number(r.id),
      name: r.name as string,
      goal: r.goal as string,
      category: r.category as Category,
      deadlineMonth: r.deadline_month === null ? null : Number(r.deadline_month),
      createdAt: new Date(r.created_at as string).toISOString(),
      authorKey: r.author_key as string,
      isFounder: Boolean(r.is_founder),
      claimed: Boolean(r.claimed),
    }));
    cheerRows = cheerData.map((r) => ({
      goalId: Number(r.goal_id),
      actorKey: r.actor_key as string,
    }));
  }

  const cheerCount = new Map<number, number>();
  const cheeredByMe = new Set<number>();
  for (const c of cheerRows) {
    cheerCount.set(c.goalId, (cheerCount.get(c.goalId) ?? 0) + 1);
    if (c.actorKey === anonKey) cheeredByMe.add(c.goalId);
  }
  const all = rows.map((r) =>
    toGoal(r, cheerCount.get(r.id) ?? 0, cheeredByMe.has(r.id), anonKey)
  );

  const categoryCounts = CATEGORIES.map((category) => ({
    category,
    count: all.filter((goal) => goal.category === category).length,
  }));

  let filtered = all;
  if (opts.category && CATEGORIES.includes(opts.category as Category))
    filtered = filtered.filter((goal) => goal.category === opts.category);
  const search = (opts.search ?? "").trim().toLowerCase();
  if (search)
    filtered = filtered.filter(
      (goal) =>
        goal.goal.toLowerCase().includes(search) || goal.name.toLowerCase().includes(search)
    );
  filtered.sort((a, b) =>
    opts.sort === "mostCheered"
      ? b.cheerCount - a.cheerCount || b.createdAt.localeCompare(a.createdAt)
      : b.createdAt.localeCompare(a.createdAt)
  );

  return {
    goals: filtered.slice(0, 200),
    total: all.length,
    totalCheers: cheerRows.length,
    categoryCounts,
    myGoal: all.find((goal) => goal.mine) ?? null,
    devMode: isDevMode(),
  };
}

export async function createGoal(input: {
  anonKey: string;
  name: string;
  goal: string;
  category: string;
  deadlineMonth: unknown;
  ownerKey: string | null;
}): Promise<Goal> {
  const clean = validatePin(input.name, input.goal, input.category, input.deadlineMonth);
  const owner = isOwnerKey(input.ownerKey);
  if (RESERVED_NAME.test(clean.name) && !owner)
    throw new HttpError(403, "That name is reserved for the wall owner. Pin under your own name.");

  if (useMemory()) {
    const db = memoryDb();
    if (db.goals.some((r) => r.authorKey === input.anonKey))
      throw new HttpError(409, "You already have a pin on the wall. One goal each. Remove it to pin a different one.");
    const row: GoalRow = {
      id: db.nextId++,
      ...clean,
      createdAt: new Date().toISOString(),
      authorKey: input.anonKey,
      isFounder: owner && RESERVED_NAME.test(clean.name),
      claimed: owner,
    };
    db.goals.unshift(row);
    return toGoal(row, 0, false, input.anonKey);
  }

  const q = sql();
  await ensureSchema(q);
  const existing = await q`SELECT id FROM goals WHERE author_key = ${input.anonKey} LIMIT 1`;
  if (existing.length > 0)
    throw new HttpError(409, "You already have a pin on the wall. One goal each. Remove it to pin a different one.");
  const inserted = await q`
    INSERT INTO goals (name, goal, category, deadline_month, author_key, is_founder, claimed)
    VALUES (${clean.name}, ${clean.goal}, ${clean.category}, ${clean.deadlineMonth},
            ${input.anonKey}, ${owner && RESERVED_NAME.test(clean.name)}, ${owner})
    RETURNING id, created_at`;
  return toGoal(
    {
      id: Number(inserted[0].id),
      ...clean,
      createdAt: new Date(inserted[0].created_at as string).toISOString(),
      authorKey: input.anonKey,
      isFounder: owner && RESERVED_NAME.test(clean.name),
      claimed: owner,
    },
    0,
    false,
    input.anonKey
  );
}

export async function deleteGoal(id: number, anonKey: string, ownerKey: string | null) {
  const owner = isOwnerKey(ownerKey);
  if (useMemory()) {
    const db = memoryDb();
    const row = db.goals.find((r) => r.id === id);
    if (!row) throw new HttpError(404, "That pin is already gone.");
    if (row.authorKey !== anonKey && !owner)
      throw new HttpError(403, "Only the person who pinned it, or the wall owner, can remove it.");
    db.goals = db.goals.filter((r) => r.id !== id);
    db.cheers = db.cheers.filter((c) => c.goalId !== id);
    return;
  }
  const q = sql();
  await ensureSchema(q);
  const rows = await q`SELECT author_key FROM goals WHERE id = ${id}`;
  if (rows.length === 0) throw new HttpError(404, "That pin is already gone.");
  if (rows[0].author_key !== anonKey && !owner)
    throw new HttpError(403, "Only the person who pinned it, or the wall owner, can remove it.");
  await q`DELETE FROM goals WHERE id = ${id}`;
}

export async function toggleCheer(id: number, anonKey: string): Promise<{ cheerCount: number; cheeredByMe: boolean }> {
  if (useMemory()) {
    const db = memoryDb();
    const row = db.goals.find((r) => r.id === id);
    if (!row) throw new HttpError(404, "That pin is already gone.");
    if (row.authorKey === anonKey)
      throw new HttpError(400, "No cheering your own pin. Earn it from the wall.");
    const existing = db.cheers.findIndex((c) => c.goalId === id && c.actorKey === anonKey);
    if (existing >= 0) db.cheers.splice(existing, 1);
    else db.cheers.push({ goalId: id, actorKey: anonKey });
    return {
      cheerCount: db.cheers.filter((c) => c.goalId === id).length,
      cheeredByMe: existing < 0,
    };
  }
  const q = sql();
  await ensureSchema(q);
  const rows = await q`SELECT author_key FROM goals WHERE id = ${id}`;
  if (rows.length === 0) throw new HttpError(404, "That pin is already gone.");
  if (rows[0].author_key === anonKey)
    throw new HttpError(400, "No cheering your own pin. Earn it from the wall.");
  const existing = await q`SELECT 1 FROM cheers WHERE goal_id = ${id} AND actor_key = ${anonKey}`;
  if (existing.length > 0) {
    await q`DELETE FROM cheers WHERE goal_id = ${id} AND actor_key = ${anonKey}`;
  } else {
    await q`INSERT INTO cheers (goal_id, actor_key) VALUES (${id}, ${anonKey}) ON CONFLICT DO NOTHING`;
  }
  const count = await q`SELECT COUNT(*)::int AS n FROM cheers WHERE goal_id = ${id}`;
  return { cheerCount: Number(count[0].n), cheeredByMe: existing.length === 0 };
}

/**
 * Owner claim: the seeded founder pin starts unclaimed under a placeholder
 * author key. Daniel opens the wall, taps "Claim as mine", enters OWNER_KEY,
 * and the pin is rebound to his browser identity. From then on it behaves
 * like his own pin (card access, one-pin rule, no self-cheer).
 */
export async function claimGoal(id: number, anonKey: string, ownerKey: string | null) {
  if (!isOwnerKey(ownerKey))
    throw new HttpError(403, "Only the wall owner can claim a goal. Check the owner key.");
  if (useMemory()) {
    const db = memoryDb();
    const row = db.goals.find((r) => r.id === id);
    if (!row) throw new HttpError(404, "That pin is already gone.");
    if (db.goals.some((r) => r.authorKey === anonKey && r.id !== id))
      throw new HttpError(409, "This browser already has a pin. Remove it before claiming.");
    row.authorKey = anonKey;
    row.claimed = true;
    row.isFounder = true;
    return;
  }
  const q = sql();
  await ensureSchema(q);
  const mine = await q`SELECT id FROM goals WHERE author_key = ${anonKey} AND id <> ${id} LIMIT 1`;
  if (mine.length > 0)
    throw new HttpError(409, "This browser already has a pin. Remove it before claiming.");
  const updated = await q`
    UPDATE goals SET author_key = ${anonKey}, claimed = true, is_founder = true
    WHERE id = ${id} RETURNING id`;
  if (updated.length === 0) throw new HttpError(404, "That pin is already gone.");
}
