CREATE TABLE IF NOT EXISTS organizations (id uuid PRIMARY KEY, name varchar(160) NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS branches (id uuid PRIMARY KEY, organization_id uuid NOT NULL REFERENCES organizations(id), name varchar(160) NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS services (
  id uuid PRIMARY KEY, branch_id uuid NOT NULL REFERENCES branches(id), name varchar(160) NOT NULL,
  duration_minutes integer NOT NULL CHECK(duration_minutes BETWEEN 1 AND 480),
  capacity integer NOT NULL CHECK(capacity BETWEEN 1 AND 100), description text NOT NULL DEFAULT '', active boolean NOT NULL DEFAULT true
);
CREATE TABLE IF NOT EXISTS appointments (
  id uuid PRIMARY KEY, service_id uuid NOT NULL REFERENCES services(id), customer varchar(160) NOT NULL,
  starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL, status varchar(24) NOT NULL DEFAULT 'booked',
  created_at timestamptz NOT NULL DEFAULT now(), CHECK(ends_at > starts_at)
);
CREATE INDEX IF NOT EXISTS appointments_service_time_idx ON appointments(service_id,starts_at,ends_at);
CREATE TABLE IF NOT EXISTS tickets (
  id uuid PRIMARY KEY, number bigserial UNIQUE, service_id uuid NOT NULL REFERENCES services(id),
  appointment_id uuid UNIQUE REFERENCES appointments(id), priority integer NOT NULL DEFAULT 0,
  status varchar(24) NOT NULL DEFAULT 'waiting', desk varchar(80) NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(), called_at timestamptz, finished_at timestamptz
);
CREATE TABLE IF NOT EXISTS ticket_events (
  id uuid PRIMARY KEY, ticket_id uuid NOT NULL REFERENCES tickets(id), action varchar(24) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
