#!/usr/bin/env bash
# Cria um banco de teste, roda a gestão + a loja e confere as regras.
# Uso: BANCO_TESTE=postgresql://usuario:senha@localhost/postgres ./testar.sh
# Nunca aponte para o banco em uso: o script recusa endereço que não seja local.
set -euo pipefail
cd "$(dirname "$0")"
: "${BANCO_TESTE:?defina BANCO_TESTE com um PostgreSQL local}"
[[ "$BANCO_TESTE" == *localhost* || "$BANCO_TESTE" == *127.0.0.1* ]] || { echo "Só banco local."; exit 1; }
psql "$BANCO_TESTE" -qc 'drop database if exists affage_teste' -c 'create database affage_teste'
B="${BANCO_TESTE%/*}/affage_teste"
r() { PGOPTIONS="${AVISOS:--c client_min_messages=warning}" psql "$B" -q -v ON_ERROR_STOP=1 "$@"; }
r -f ../rotinas/simula-supabase.sql
# imita o padrão do Supabase, que libera tudo que é novo
r -c 'alter default privileges in schema public grant all on tables to anon, authenticated, service_role' \
  -c 'alter default privileges in schema public grant execute on functions to anon, authenticated, service_role' \
  -c 'grant usage on schema public to anon, authenticated, service_role'
r -f ../../gestao/supabase/schema.sql
r -f loja.sql; r -f loja.sql   # duas vezes, para garantir que repetir não quebra
AVISOS="-c client_min_messages=notice" r -t -f teste.sql 2>&1 | sed 's/^.*NOTICE:  //' | grep -v '^ *$'
echo "Tudo certo."
