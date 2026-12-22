-- =====================================================================
--  Affage · Loja  —  tabelas e regras da loja no banco da gestão
--
--  AINDA NÃO RODAR no banco em uso. Este arquivo entra quando a loja for
--  ligada de verdade (ver loja/LIGAR-A-LOJA.md). Pode rodar de novo sem
--  perder dados. Só acrescenta: não apaga nem altera o que já existe.
--
--  Regras de segurança:
--   1. Quem visita a loja (papel "anon") só consegue chamar loja_vitrine().
--      Não lê tabela nenhuma: nem custo, nem receita, nem pedido.
--   2. Criar pedido e confirmar pagamento só pelo servidor (service_role).
--      O preço vem do banco, nunca do navegador.
--   3. Pedidos e dados de clientes: só membros da gestão, pela mesma RLS.
-- =====================================================================
begin;

-- O que aparece na loja. Preço e estoque continuam em "produtos".
create table if not exists public.loja_produtos (
  slug        text primary key check (slug ~ '^[a-z0-9-]+$'),   -- igual ao id em produtos.js
  produto_id  bigint not null unique references public.produtos(id) on delete restrict,
  publicado   boolean not null default false
);

create table if not exists public.pedidos (
  id             bigint generated always as identity primary key,
  codigo         uuid not null unique default gen_random_uuid(),  -- vai no link do cliente; não dá para adivinhar
  situacao       text not null default 'aguardando'
                 check (situacao in ('aguardando','producao','separacao','despachado','entregue','cancelado')),
  nome           text not null check (length(nome) between 2 and 120),
  email          text not null check (length(email) <= 200 and email ~ '^\S+@\S+\.\S+$'),
  contato        text not null check (length(contato) between 2 and 80),
  cep            text not null check (cep ~ '^\d{8}$'),
  rua            text not null check (length(rua) between 2 and 200),
  complemento    text check (length(complemento) <= 100),
  cidade         text not null check (length(cidade) between 2 and 100),
  uf             text not null check (uf ~ '^[A-Z]{2}$'),
  frete_servico  text not null,
  frete_valor    numeric(12,2) not null check (frete_valor >= 0),
  total          numeric(12,2) not null default 0 check (total >= 0),
  forma          text,
  pagamento_id   text unique,          -- número do pagamento no Mercado Pago
  rastreio       text,
  criado_em      timestamptz not null default now(),
  pago_em        timestamptz
);

create table if not exists public.pedido_itens (
  pedido_id       bigint not null references public.pedidos(id) on delete cascade,
  produto_id      bigint not null references public.produtos(id) on delete restrict,
  quantidade      int not null check (quantidade between 1 and 20),
  preco_unitario  numeric(12,2) not null check (preco_unitario > 0),
  encomenda       int not null default 0,
  primary key (pedido_id, produto_id)
);

-- Liga a venda ao pedido (vendas lançadas à mão ficam com o campo vazio)
alter table public.vendas add column if not exists pedido_id bigint references public.pedidos(id) on delete restrict;

-- ---------------------------------------------------------------------
-- Permissões. O Supabase costuma liberar tabela e função nova para todos:
-- por isso tudo é fechado primeiro e aberto um a um.
-- ---------------------------------------------------------------------
alter table public.loja_produtos enable row level security;
alter table public.pedidos       enable row level security;
alter table public.pedido_itens  enable row level security;
revoke all on public.loja_produtos, public.pedidos, public.pedido_itens from public, anon, authenticated;
grant select, insert, update, delete on public.loja_produtos to authenticated;
grant select on public.pedidos, public.pedido_itens to authenticated;
grant update (rastreio) on public.pedidos to authenticated;   -- valores e situação só mudam pelas funções

drop policy if exists loja_produtos_membros on public.loja_produtos;
create policy loja_produtos_membros on public.loja_produtos for all to authenticated
  using (public.eh_membro()) with check (public.eh_membro());
drop policy if exists pedidos_ler on public.pedidos;
create policy pedidos_ler on public.pedidos for select to authenticated using (public.eh_membro());
drop policy if exists pedidos_rastreio on public.pedidos;
create policy pedidos_rastreio on public.pedidos for update to authenticated
  using (public.eh_membro()) with check (public.eh_membro());
drop policy if exists pedido_itens_ler on public.pedido_itens;
create policy pedido_itens_ler on public.pedido_itens for select to authenticated using (public.eh_membro());

-- ---------------------------------------------------------------------
-- Vitrine: a única porta aberta ao público
-- ---------------------------------------------------------------------
create or replace function public.loja_vitrine()
returns table (slug text, preco numeric, disponivel int)
language sql stable security definer set search_path = '' as $$
  -- "disponivel" para em 5, para não expor o estoque exato
  select l.slug, p.preco_venda, least(5, greatest(0, floor(p.estoque)))::int
    from public.loja_produtos l join public.produtos p on p.id = l.produto_id
   where l.publicado and p.ativo and p.preco_venda > 0
$$;

-- ---------------------------------------------------------------------
-- Criar pedido (só o servidor chama). itens: [{"slug":"acolher","q":2}]
-- ---------------------------------------------------------------------
create or replace function public.loja_criar_pedido(cliente jsonb, itens jsonb, servico text, frete numeric)
returns table (pedido_id bigint, codigo uuid, total numeric)
language plpgsql security definer set search_path = '' as $$
declare novo public.pedidos; pedidas int; achadas int;
begin
  if jsonb_typeof(itens) is distinct from 'array' or jsonb_array_length(itens) not between 1 and 30 then
    raise exception 'Sacola vazia ou grande demais';
  end if;
  insert into public.pedidos (nome, email, contato, cep, rua, complemento, cidade, uf, frete_servico, frete_valor)
  values (trim(cliente->>'nome'), trim(cliente->>'email'), trim(cliente->>'contato'),
          regexp_replace(cliente->>'cep', '\D', '', 'g'), trim(cliente->>'rua'), nullif(trim(cliente->>'complemento'), ''),
          trim(cliente->>'cidade'), upper(trim(cliente->>'uf')), servico, round(frete, 2))
  returning * into novo;

  insert into public.pedido_itens (pedido_id, produto_id, quantidade, preco_unitario)
  select novo.id, p.id, sum((i->>'q')::int), p.preco_venda
    from jsonb_array_elements(itens) i
    join public.loja_produtos l on l.slug = i->>'slug' and l.publicado
    join public.produtos p on p.id = l.produto_id and p.ativo
   group by p.id, p.preco_venda;
  get diagnostics achadas = row_count;
  select count(distinct i->>'slug') into pedidas from jsonb_array_elements(itens) i;
  if achadas <> pedidas then raise exception 'Há vela fora de venda na sacola'; end if;

  update public.pedidos x set total = novo.frete_valor +
    (select sum(t.quantidade * t.preco_unitario) from public.pedido_itens t where t.pedido_id = novo.id)
   where x.id = novo.id returning * into novo;
  return query select novo.id, novo.codigo, novo.total;
end $$;

-- ---------------------------------------------------------------------
-- Confirmar pagamento (só o servidor chama, depois de consultar o
-- pagamento na API do Mercado Pago). Aviso repetido não lança duas vezes.
-- ---------------------------------------------------------------------
create or replace function public.loja_confirmar_pagamento(pedido bigint, pagamento text, valor numeric, taxa_total numeric, forma_pg text)
returns text
language plpgsql security definer set search_path = '' as $$
declare p public.pedidos; it record; velas numeric; resta numeric; t numeric; n int; falta boolean := false;
begin
  select * into p from public.pedidos where id = pedido for update;
  if not found then raise exception 'Pedido não encontrado'; end if;
  if p.pagamento_id is not null then
    if p.pagamento_id = pagamento then return p.situacao; end if;   -- aviso repetido
    raise exception 'Pedido já pago com outro pagamento';
  end if;
  if p.situacao <> 'aguardando' then raise exception 'Pedido não aguarda pagamento'; end if;
  if valor is distinct from p.total then raise exception 'Valor pago diferente do total'; end if;
  if pagamento is null or taxa_total is null or taxa_total < 0 then raise exception 'Pagamento inválido'; end if;

  select sum(i.quantidade * i.preco_unitario), count(*) into velas, n from public.pedido_itens i where i.pedido_id = p.id;
  resta := taxa_total;
  -- trava os produtos sempre na mesma ordem, para duas compras ao mesmo tempo não se misturarem
  for it in select i.*, pr.estoque from public.pedido_itens i join public.produtos pr on pr.id = i.produto_id
             where i.pedido_id = p.id order by i.produto_id for update of pr
  loop
    n := n - 1;
    t := case when n = 0 then resta else round(taxa_total * it.quantidade * it.preco_unitario / velas, 2) end;
    resta := resta - t;
    update public.pedido_itens i set encomenda = greatest(0, it.quantidade - greatest(0, floor(it.estoque)))::int
     where i.pedido_id = p.id and i.produto_id = it.produto_id;
    falta := falta or it.estoque < it.quantidade;
    -- o gatilho que já existe em "vendas" grava o custo e baixa o estoque
    insert into public.vendas (data, produto_id, quantidade, preco_unitario, taxa, canal, pagamento, cliente, criado_por, pedido_id)
    values ((now() at time zone 'America/Sao_Paulo')::date, it.produto_id, it.quantidade, it.preco_unitario, t, 'Loja', forma_pg, p.nome, 'loja', p.id);
  end loop;

  update public.pedidos set pagamento_id = pagamento, forma = forma_pg, pago_em = now(),
         situacao = case when falta then 'producao' else 'separacao' end
   where id = p.id returning * into p;
  return p.situacao;
end $$;

-- Cancelar: apaga as vendas do pedido, e o gatilho devolve o estoque.
-- A devolução do dinheiro é feita antes, no Mercado Pago.
create or replace function public.loja_cancelar_pedido(pedido bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.pedidos where id = pedido for update;
  if not found then raise exception 'Pedido não encontrado'; end if;
  delete from public.vendas v where v.pedido_id = pedido;
  update public.pedidos set situacao = 'cancelado' where id = pedido;
end $$;

-- Andamento do pedido, pela gestão. Só avança um passo por vez.
create or replace function public.loja_avancar_pedido(pedido bigint) returns text
language plpgsql security definer set search_path = '' as $$
declare s text;
begin
  if not public.eh_membro() then raise exception 'Sem permissão'; end if;
  update public.pedidos set situacao = case situacao when 'producao' then 'separacao'
         when 'separacao' then 'despachado' when 'despachado' then 'entregue' end
   where id = pedido and situacao in ('producao','separacao','despachado') returning situacao into s;
  if s is null then raise exception 'Este pedido não pode avançar'; end if;
  return s;
end $$;

revoke all on function public.loja_vitrine(), public.loja_criar_pedido(jsonb, jsonb, text, numeric),
  public.loja_confirmar_pagamento(bigint, text, numeric, numeric, text), public.loja_cancelar_pedido(bigint),
  public.loja_avancar_pedido(bigint) from public, anon, authenticated;
grant execute on function public.loja_vitrine() to anon, authenticated, service_role;
grant execute on function public.loja_avancar_pedido(bigint) to authenticated;
grant execute on function public.loja_criar_pedido(jsonb, jsonb, text, numeric),
  public.loja_confirmar_pagamento(bigint, text, numeric, numeric, text), public.loja_cancelar_pedido(bigint) to service_role;

commit;
