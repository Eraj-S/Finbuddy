#!/usr/bin/env bash
# Runs the migration against a throwaway local Postgres and checks the privacy rules.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); root="$here/../.."
dir=$(mktemp -d); bin=$(ls -d /usr/lib/postgresql/*/bin | tail -1)
"$bin/initdb" -D "$dir" -U postgres >/dev/null
"$bin/pg_ctl" -D "$dir" -o "-k $dir -p 54329 -c listen_addresses=''" -l "$dir/log" start >/dev/null
trap '"$bin/pg_ctl" -D "$dir" stop >/dev/null; rm -rf "$dir"' EXIT
p() { psql -h "$dir" -p 54329 -U postgres -v ON_ERROR_STOP=1 -q "$@"; }
p -f "$here/supabase-stub.sql"
p -f "$root/supabase/migrations/0001_accounts_history.sql"
p -At -f "$here/rls-test.sql"
