#!/usr/bin/env bash
# Essai complet contre une base jetable : Postgres sur localhost:5432, PostgREST sur 3000, la fonction sur 8000, celle du compte unique sur 8001.
# PORT_BASE : un autre port pour Postgres. RESTER=1 : garder le serveur ouvert après l'essai, pour l'essayer avec l'appli.
# POSTGREST : le programme postgrest, ou rien pour le prendre avec Docker.
set -euo pipefail
cd "$(dirname "$0")/.."
base=ascent_essai
port=${PORT_BASE:-5432}
admin=postgres://postgres@localhost:$port/postgres
export DENO_NO_PACKAGE_JSON=1
export SUPABASE_DB_URL=postgres://postgres@localhost:$port/$base
export JWT_SECRET=un-secret-pour-les-essais-de-32-lettres
export PGRST_DB_URI=$SUPABASE_DB_URL PGRST_DB_SCHEMAS=public PGRST_DB_ANON_ROLE=anon PGRST_JWT_SECRET=$JWT_SECRET PGRST_SERVER_PORT=3000
psql $admin -qc "drop database if exists $base with (force)" -c "drop role if exists ascent_appli" -c "drop role if exists commun_appli" -c "create database $base"
psql $SUPABASE_DB_URL -v ON_ERROR_STOP=1 -q -f essais/base.sql
derniere=supabase/migrations/20270101200000_acces.sql
for f in supabase/migrations/*.sql; do [[ $f < $derniere ]] && psql $SUPABASE_DB_URL -v ON_ERROR_STOP=1 -q -f "$f" >/dev/null; done
# Des comptes et des agents d'avant la migration : ils doivent continuer de marcher.
psql $SUPABASE_DB_URL -v ON_ERROR_STOP=1 -q -f essais/avant.sql
for f in supabase/migrations/*.sql; do [[ $f < $derniere ]] || psql $SUPABASE_DB_URL -v ON_ERROR_STOP=1 -q -f "$f" >/dev/null; done
psql $SUPABASE_DB_URL -v ON_ERROR_STOP=1 -q -f supabase/functions/_socle/comptes/commun/migration.sql >/dev/null
trap 'kill $(jobs -p) 2>/dev/null; [ -n "${POSTGREST:-}" ] || docker rm -f postgrest >/dev/null 2>&1 || true' EXIT
if [ -n "${POSTGREST:-}" ]; then "$POSTGREST" >/tmp/postgrest.log 2>&1 &
else docker run -d --rm --name postgrest --network host -e PGRST_DB_URI -e PGRST_DB_SCHEMAS -e PGRST_DB_ANON_ROLE -e PGRST_JWT_SECRET -e PGRST_SERVER_PORT postgrest/postgrest:v18.0 >/dev/null; fi
export SUPABASE_URL=http://localhost:9000
deno run --no-lock --node-modules-dir=none -A essais/passerelle.ts >/tmp/passerelle.log 2>&1 &
for i in $(seq 30); do curl -s -o /dev/null localhost:9000/cle && break; sleep 0.5; done
export SUPABASE_SERVICE_ROLE_KEY=$(curl -s localhost:9000/cle)
COMPTE_PORT=8001 COMPTE_APPLIS='{"ascent":"http://localhost:8000/agent"}' deno run --no-lock --node-modules-dir=none -A supabase/functions/_socle/comptes/commun/fonction.ts >/tmp/compte.log 2>&1 &
export COMPTE_ADRESSE=http://localhost:8001
deno run --no-lock --node-modules-dir=none -A supabase/functions/agent/index.ts >/tmp/fonction.log 2>&1 &
for i in $(seq 60); do curl -s -o /dev/null localhost:8000 && curl -s -o /dev/null localhost:8001 && curl -sf -o /dev/null localhost:3000 && break; sleep 0.5; done
deno test --no-lock --node-modules-dir=none -A essais/agent.test.ts || { cat /tmp/fonction.log /tmp/compte.log; exit 1; }
[ -z "${RESTER:-}" ] || wait
