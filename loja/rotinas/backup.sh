#!/usr/bin/env bash
# Backup diário do banco da Affage.
#  1. Consulta o banco. É também o que mantém o plano gratuito em atividade.
#  2. Copia o esquema "public" (gestão e loja).
#  3. Restaura a cópia em um banco vazio e confere a contagem de cada tabela.
#  4. Só então cifra o arquivo. Sem a chave da Paula, ninguém abre.
# Variáveis: BANCO_URL (só leitura aqui), TESTE_URL (banco local e vazio), CHAVE_PUBLICA (age1...), SAIDA (pasta).
set -euo pipefail
: "${BANCO_URL:?}" "${TESTE_URL:?}" "${CHAVE_PUBLICA:?}"; SAIDA="${SAIDA:-saida}"
[[ "$TESTE_URL" == *localhost* || "$TESTE_URL" == *127.0.0.1* ]] || { echo "TESTE_URL precisa ser local."; exit 1; }
aqui="$(cd "$(dirname "$0")" && pwd)"; mkdir -p "$SAIDA"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT; umask 077

# Repetível: a contagem e a cópia usam o mesmo retrato do banco
contagem="select format('select %L || '' '' || count(*) from public.%I;', tablename, tablename) from pg_tables where schemaname = 'public' order by tablename"
contar() { psql "$1" -XAtq -v ON_ERROR_STOP=1 -c "$contagem" | psql "$1" -XAtq -v ON_ERROR_STOP=1; }

contar "$BANCO_URL" > "$tmp/antes"
[[ -s "$tmp/antes" ]] || { echo "O banco respondeu sem tabelas."; exit 1; }
pg_dump "$BANCO_URL" --schema=public --no-owner --format=custom --file="$tmp/affage.dump"
contar "$BANCO_URL" > "$tmp/depois"

psql "$TESTE_URL" -Xq -v ON_ERROR_STOP=1 -f "$aqui/simula-supabase.sql" -c 'drop schema public cascade'
pg_restore --no-owner --exit-on-error --dbname="$TESTE_URL" "$tmp/affage.dump"
contar "$TESTE_URL" > "$tmp/restaurado"
# Se alguém lançou algo durante a cópia, a contagem pode bater com o antes ou com o depois
if ! cmp -s "$tmp/restaurado" "$tmp/antes" && ! cmp -s "$tmp/restaurado" "$tmp/depois"; then
  echo "A cópia restaurada não confere com o banco. Backup descartado."; exit 1
fi

arquivo="$SAIDA/affage-$(date -u +%Y-%m-%d).dump.age"
age -r "$CHAVE_PUBLICA" -o "$arquivo" "$tmp/affage.dump"
echo "Backup conferido: $(wc -l < "$tmp/restaurado") tabelas, $(awk '{s+=$2} END {print s}' "$tmp/restaurado") linhas, $(stat -c %s "$arquivo") bytes."
