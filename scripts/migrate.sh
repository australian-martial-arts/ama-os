#!/usr/bin/env bash
# Applies supabase/migrations/*.sql in order, once each, as the ama_os_app login.
# Tracks what has run in ama_os.schema_migrations. Each file runs in its own transaction.
set -euo pipefail
export PGSSLMODE=require
psql -v ON_ERROR_STOP=1 -q -c "create table if not exists ama_os.schema_migrations (name text primary key, applied_at timestamptz not null default now());"
# 29 Dec 2026 (Tate: "why does it take 7 min"): what has run is read once, not with a new connection per file (5 minutes of every deploy).
# If the list can't be read the script stops here, so nothing is ever run twice by mistake.
applied=$(psql -v ON_ERROR_STOP=1 -tA -c "select name from ama_os.schema_migrations")
skipped=0
for f in $(ls supabase/migrations/*.sql | sort); do
  name=$(basename "$f")
  if grep -qxF -- "$name" <<<"$applied"; then skipped=$((skipped + 1)); continue; fi
  echo "apply $name"
  psql -v ON_ERROR_STOP=1 -q --single-transaction -f "$f" -c "insert into ama_os.schema_migrations (name) values ('$name');"
done
echo "$skipped already applied"
