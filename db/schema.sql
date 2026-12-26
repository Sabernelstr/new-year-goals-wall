-- New Year Goals Wall schema (Postgres: Neon or Supabase)
CREATE TABLE IF NOT EXISTS goals (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name           TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 40),
  goal           TEXT NOT NULL CHECK (char_length(goal) BETWEEN 3 AND 160),
  category       TEXT NOT NULL CHECK (category IN
                   ('Health','Money','Career','Business','Learning',
                    'Family','Faith','Creativity','Personal')),
  deadline_month INT CHECK (deadline_month BETWEEN 1 AND 12),
  author_key     TEXT NOT NULL,
  is_founder     BOOLEAN NOT NULL DEFAULT false,
  claimed        BOOLEAN NOT NULL DEFAULT false,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- One pin per browser identity.
CREATE UNIQUE INDEX IF NOT EXISTS goals_author_key_unique ON goals (author_key);
CREATE INDEX IF NOT EXISTS goals_created_at_idx ON goals (created_at DESC);

CREATE TABLE IF NOT EXISTS cheers (
  goal_id    BIGINT NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
  actor_key  TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (goal_id, actor_key)
);
