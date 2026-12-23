CREATE TABLE IF NOT EXISTS work_items (
  id uuid PRIMARY KEY,
  title varchar(160) NOT NULL,
  description text NOT NULL DEFAULT '',
  priority varchar(16) NOT NULL CHECK (priority IN ('low','normal','high')),
  state varchar(16) NOT NULL CHECK (state IN ('queued','running','completed','failed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS work_events (
  id uuid PRIMARY KEY,
  item_id uuid NOT NULL REFERENCES work_items(id) ON DELETE CASCADE,
  state varchar(16) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS work_items_state_idx ON work_items(state, created_at);
