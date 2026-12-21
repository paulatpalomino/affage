-- =====================================================================
--  Affage · Gestão  —  estrutura do banco (Supabase / PostgreSQL)
--
--  Como usar: no painel do Supabase, abra SQL Editor > New query,
--  cole este arquivo inteiro, TROQUE o e-mail na última seção
--  e clique em Run. Pode rodar de novo sem perder dados.
--
--  Segurança: todas as tabelas têm RLS (Row Level Security).
--  Só quem fez login com Google E está na tabela "membros"
--  consegue ler ou gravar qualquer coisa.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Membros autorizados
-- ---------------------------------------------------------------------
create table if not exists public.membros (
  email      text primary key check (email = lower(email)),
  nome       text,
  admin      boolean not null default false,
  criado_em  timestamptz not null default now()
);

create or replace function public.email_atual() returns text
language sql stable as $$
  select lower(coalesce(auth.jwt() ->> 'email', ''))
$$;

-- security definer: consegue ler "membros" mesmo antes da RLS liberar
create or replace function public.eh_membro() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.membros m where m.email = public.email_atual())
$$;

create or replace function public.eh_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.membros m where m.email = public.email_atual() and m.admin)
$$;

-- ---------------------------------------------------------------------
-- 2. Parâmetros gerais (uma linha só)
-- ---------------------------------------------------------------------
create table if not exists public.parametros (
  id                  int primary key default 1 check (id = 1),
  valor_hora          numeric(12,2) not null default 0,   -- R$ por hora de trabalho
  margem_padrao       numeric(5,2)  not null default 40,  -- % do preço que sobra como lucro
  taxa_padrao         numeric(5,2)  not null default 0,   -- % de taxas sobre a venda (maquininha, marketplace)
  rateio_por_unidade  numeric(12,2) not null default 0,   -- R$ por unidade para custos fixos (gás, energia, embalagem genérica)
  atualizado_em       timestamptz   not null default now()
);
insert into public.parametros (id) values (1) on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- 3. Insumos (matéria-prima e embalagem)
-- ---------------------------------------------------------------------
create table if not exists public.insumos (
  id              bigint generated always as identity primary key,
  nome            text not null,
  categoria       text not null default 'Outro',
  unidade         text not null default 'g' check (unidade in ('g','ml','un','cm','folha')),
  custo_unitario  numeric(14,6) not null default 0 check (custo_unitario >= 0), -- R$ por unidade (g, ml, un...)
  estoque         numeric(14,3) not null default 0,
  estoque_minimo  numeric(14,3) not null default 0,
  fornecedor      text,
  obs             text,
  ativo           boolean not null default true,
  criado_em       timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 4. Produtos e receitas (ficha técnica)
--    A receita descreve UM LOTE; "rendimento" diz quantas unidades
--    saem desse lote. Para receita por unidade, rendimento = 1.
-- ---------------------------------------------------------------------
create table if not exists public.produtos (
  id                bigint generated always as identity primary key,
  nome              text not null,
  linha             text not null default 'Vela',
  colecao           text,
  tamanho           text,                               -- ex.: "100 g", "250 ml"
  rendimento        numeric(10,2) not null default 1 check (rendimento > 0),
  minutos_lote      numeric(10,1) not null default 0 check (minutos_lote >= 0),
  margem            numeric(5,2),                       -- vazio = usa a margem padrão
  preco_venda       numeric(12,2) not null default 0,   -- preço praticado hoje
  estoque           numeric(12,2) not null default 0,   -- unidades prontas
  ativo             boolean not null default true,
  obs               text,
  criado_em         timestamptz not null default now()
);

create table if not exists public.receita_itens (
  id          bigint generated always as identity primary key,
  produto_id  bigint not null references public.produtos(id) on delete cascade,
  insumo_id   bigint not null references public.insumos(id)  on delete restrict,
  quantidade  numeric(14,3) not null check (quantidade > 0),   -- por lote
  unique (produto_id, insumo_id)
);

-- custo de UMA unidade do produto, com os preços de hoje
create or replace function public.custo_unitario_produto(pid bigint) returns numeric
language sql stable as $$
  select
    coalesce((select sum(ri.quantidade * i.custo_unitario)
                from public.receita_itens ri join public.insumos i on i.id = ri.insumo_id
               where ri.produto_id = p.id), 0) / p.rendimento
    + (p.minutos_lote / p.rendimento / 60.0) * prm.valor_hora
    + prm.rateio_por_unidade
  from public.produtos p cross join public.parametros prm
  where p.id = pid and prm.id = 1
$$;

-- ---------------------------------------------------------------------
-- 5. Movimentos: compras de insumo, produção, vendas, despesas
--    (não se editam: para corrigir, exclua e lance de novo;
--     a exclusão desfaz o efeito no estoque)
-- ---------------------------------------------------------------------
create table if not exists public.compras (
  id           bigint generated always as identity primary key,
  data         date not null default current_date,
  insumo_id    bigint not null references public.insumos(id) on delete restrict,
  quantidade   numeric(14,3) not null check (quantidade > 0),
  valor_total  numeric(12,2) not null check (valor_total >= 0),   -- inclui frete, se quiser
  fornecedor   text,
  obs          text,
  criado_por   text default public.email_atual(),
  criado_em    timestamptz not null default now()
);

create table if not exists public.producoes (
  id              bigint generated always as identity primary key,
  data            date not null default current_date,
  produto_id      bigint not null references public.produtos(id) on delete restrict,
  quantidade      numeric(12,2) not null check (quantidade > 0),
  custo_unitario  numeric(12,4),          -- calculado automaticamente
  obs             text,
  criado_por      text default public.email_atual(),
  criado_em       timestamptz not null default now()
);

create table if not exists public.vendas (
  id              bigint generated always as identity primary key,
  data            date not null default current_date,
  produto_id      bigint not null references public.produtos(id) on delete restrict,
  quantidade      numeric(12,2) not null check (quantidade > 0),
  preco_unitario  numeric(12,2) not null check (preco_unitario >= 0),
  desconto        numeric(12,2) not null default 0,   -- R$ no total da venda
  taxa            numeric(12,2) not null default 0,   -- R$ de taxas (maquininha, marketplace)
  canal           text,
  pagamento       text,
  cliente         text,
  custo_unitario  numeric(12,4),          -- calculado automaticamente (para o lucro)
  obs             text,
  criado_por      text default public.email_atual(),
  criado_em       timestamptz not null default now()
);

create table if not exists public.despesas (
  id           bigint generated always as identity primary key,
  data         date not null default current_date,
  descricao    text not null,
  categoria    text not null default 'Outro',
  valor        numeric(12,2) not null check (valor >= 0),
  criado_por   text default public.email_atual(),
  criado_em    timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 6. Gatilhos de estoque
-- ---------------------------------------------------------------------
-- Compra: soma no estoque e atualiza o custo médio do insumo
create or replace function public.tg_compras() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    update public.insumos set
      custo_unitario = case when estoque <= 0 then new.valor_total / new.quantidade
                            else (estoque * custo_unitario + new.valor_total) / (estoque + new.quantidade) end,
      estoque = estoque + new.quantidade
    where id = new.insumo_id;
    return new;
  else  -- DELETE: devolve o estoque (o custo médio não volta atrás)
    update public.insumos set estoque = estoque - old.quantidade where id = old.insumo_id;
    return old;
  end if;
end $$;

-- Produção: grava o custo, soma produto pronto e dá baixa nos insumos
create or replace function public.tg_producoes_antes() returns trigger language plpgsql as $$
begin
  new.custo_unitario := public.custo_unitario_produto(new.produto_id);
  return new;
end $$;

create or replace function public.tg_producoes() returns trigger language plpgsql as $$
declare r record; sinal int; p public.producoes;
begin
  if tg_op = 'INSERT' then sinal := 1; p := new; else sinal := -1; p := old; end if;
  update public.produtos set estoque = estoque + sinal * p.quantidade where id = p.produto_id;
  for r in
    select ri.insumo_id, ri.quantidade / pr.rendimento as por_unidade
      from public.receita_itens ri join public.produtos pr on pr.id = ri.produto_id
     where ri.produto_id = p.produto_id
  loop
    update public.insumos set estoque = estoque - sinal * r.por_unidade * p.quantidade
     where id = r.insumo_id;
  end loop;
  if tg_op = 'INSERT' then return new; else return old; end if;
end $$;

-- Venda: grava o custo e dá baixa no produto pronto
create or replace function public.tg_vendas_antes() returns trigger language plpgsql as $$
begin
  new.custo_unitario := public.custo_unitario_produto(new.produto_id);
  return new;
end $$;

create or replace function public.tg_vendas() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    update public.produtos set estoque = estoque - new.quantidade where id = new.produto_id;
    return new;
  else
    update public.produtos set estoque = estoque + old.quantidade where id = old.produto_id;
    return old;
  end if;
end $$;

drop trigger if exists compras_estoque on public.compras;
create trigger compras_estoque after insert or delete on public.compras
  for each row execute function public.tg_compras();

drop trigger if exists producoes_custo on public.producoes;
create trigger producoes_custo before insert on public.producoes
  for each row execute function public.tg_producoes_antes();
drop trigger if exists producoes_estoque on public.producoes;
create trigger producoes_estoque after insert or delete on public.producoes
  for each row execute function public.tg_producoes();

drop trigger if exists vendas_custo on public.vendas;
create trigger vendas_custo before insert on public.vendas
  for each row execute function public.tg_vendas_antes();
drop trigger if exists vendas_estoque on public.vendas;
create trigger vendas_estoque after insert or delete on public.vendas
  for each row execute function public.tg_vendas();

-- ---------------------------------------------------------------------
-- 7. Permissões e RLS
-- ---------------------------------------------------------------------
revoke all on all tables in schema public from anon;
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on function public.eh_membro(), public.eh_admin(), public.email_atual(),
  public.custo_unitario_produto(bigint) to authenticated;

alter table public.membros       enable row level security;
alter table public.parametros    enable row level security;
alter table public.insumos       enable row level security;
alter table public.produtos      enable row level security;
alter table public.receita_itens enable row level security;
alter table public.compras       enable row level security;
alter table public.producoes     enable row level security;
alter table public.vendas        enable row level security;
alter table public.despesas      enable row level security;

-- membros: todos os membros veem a lista; só admin altera
drop policy if exists membros_ler on public.membros;
create policy membros_ler on public.membros for select to authenticated using (public.eh_membro());
drop policy if exists membros_admin on public.membros;
create policy membros_admin on public.membros for all to authenticated
  using (public.eh_admin()) with check (public.eh_admin());

-- cadastros: membros leem e editam tudo
do $$
declare t text;
begin
  foreach t in array array['parametros','insumos','produtos','receita_itens'] loop
    execute format('drop policy if exists %1$s_membros on public.%1$s', t);
    execute format('create policy %1$s_membros on public.%1$s for all to authenticated
                    using (public.eh_membro()) with check (public.eh_membro())', t);
  end loop;
  -- movimentos: ler, lançar e excluir (sem editar, para o estoque não sair do eixo)
  foreach t in array array['compras','producoes','vendas','despesas'] loop
    execute format('drop policy if exists %1$s_ler on public.%1$s', t);
    execute format('create policy %1$s_ler on public.%1$s for select to authenticated using (public.eh_membro())', t);
    execute format('drop policy if exists %1$s_lancar on public.%1$s', t);
    execute format('create policy %1$s_lancar on public.%1$s for insert to authenticated with check (public.eh_membro())', t);
    execute format('drop policy if exists %1$s_excluir on public.%1$s', t);
    execute format('create policy %1$s_excluir on public.%1$s for delete to authenticated using (public.eh_membro())', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 7b. Caixa (contagens, aportes e retiradas)
-- ---------------------------------------------------------------------
create table if not exists public.caixa (
  id          bigint generated always as identity primary key,
  data        date not null default current_date,
  tipo        text not null check (tipo in ('Contagem', 'Aporte', 'Retirada')),
  valor       numeric(12,2) not null check (valor >= 0),
  descricao   text,
  criado_por  text default public.email_atual(),
  criado_em   timestamptz not null default now()
);

grant select, insert, delete on public.caixa to authenticated;
revoke all on public.caixa from anon;
alter table public.caixa enable row level security;

drop policy if exists caixa_ler on public.caixa;
create policy caixa_ler on public.caixa for select to authenticated using (public.eh_membro());
drop policy if exists caixa_lancar on public.caixa;
create policy caixa_lancar on public.caixa for insert to authenticated with check (public.eh_membro());
drop policy if exists caixa_excluir on public.caixa;
create policy caixa_excluir on public.caixa for delete to authenticated using (public.eh_membro());

-- ---------------------------------------------------------------------
-- 8. PRIMEIRA ADMINISTRADORA  —  troque pelo seu e-mail do Google
--    (os outros membros você adiciona depois, pela tela Ajustes)
-- ---------------------------------------------------------------------
insert into public.membros (email, nome, admin)
values (lower('SEU_EMAIL_AQUI@gmail.com'), 'Paula', true)
on conflict (email) do update set admin = true;
