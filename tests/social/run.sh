#!/usr/bin/env bash
# Social posts rules, on a throwaway local Postgres (needs postgresql and deno). Nothing real is read or changed.
set -euo pipefail
cd "$(dirname "$0")/../.."; B=$(ls -d /usr/lib/postgresql/*/bin | tail -1); D=$(mktemp -d); U=""; [ "$(id -u)" = 0 ] && { chown postgres "$D"; U="runuser -u postgres --"; }
trap '$U "$B/pg_ctl" -D "$D/d" -m immediate stop >/dev/null 2>&1; rm -rf "$D"' EXIT
$U "$B/initdb" -D "$D/d" -U postgres -A trust >/dev/null; $U "$B/pg_ctl" -D "$D/d" -o "-p 54329 -k $D -c listen_addresses=127.0.0.1" -l "$D/log" -w start >/dev/null
C="psql -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -p 54329 -U postgres"
$C -c "create role ama_os_app login superuser; create schema ama_os; create table ama_os.settings (key text primary key, value text, set_by text, set_at timestamptz); insert into ama_os.settings values ('sending','on');
create table ama_os.automations (key text primary key, name text, what text, hub_trigger text, owner text not null default 'hub', moved_at timestamptz, moved_by text); create table ama_os.cache (key text primary key, data jsonb, at timestamptz);
create table ama_os.audit (actor text, actor_login text, role text, action text, detail jsonb); create table ama_os.connections (name text primary key, value text, set_by text); insert into ama_os.connections values ('GHL_TOKEN','test'),('GMAIL_CLIENT_ID','c'),('GMAIL_CLIENT_SECRET','s'); alter table ama_os.connections add set_at timestamptz;
create table ama_os.push_subs (id int, first text, endpoint text, p256dh text, auth text); create table ama_os.push_log (first text, title text, body text, result text);"
for m in 0179_social 0180_social_youtube 0182_social_hide; do $C -f supabase/migrations/$m.sql 2>&1 | grep -v NOTICE || true; done
AMA_OS_DB_URL="postgres://ama_os_app@127.0.0.1:54329/postgres" SUPABASE_URL=http://store SUPABASE_SERVICE_ROLE_KEY=x SUPABASE_ANON_KEY=x deno run -A --node-modules-dir=none tests/social/rules.test.ts
