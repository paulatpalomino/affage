-- =====================================================================
--  Affage · Loja  —  tabelas e regras da loja no banco da gestão
--
--  AINDA NÃO RODAR no banco em uso. Este arquivo entra quando a loja for
--  ligada de verdade (ver loja/LIGAR-A-LOJA.md). Pode rodar de novo sem
--  perder dados. Só acrescenta: não apaga nem altera o que já existe.
--
--  Regras de segurança:
--   1. Quem visita a loja (papel "anon") só consegue chamar loja_vitrine(),
--      loja_vitrine_kits() e loja_banners_no_ar(). Não lê tabela nenhuma: nem custo, nem receita, nem pedido,
--      nem promoção que ainda não começou.
--   2. Criar pedido e confirmar pagamento só pelo servidor (service_role).
--      O preço vem do banco, nunca do navegador.
--   3. Pedidos e dados de clientes: só membros da gestão, pela mesma RLS.
-- =====================================================================
begin;

-- O que aparece na loja. Preço e estoque continuam em "produtos".
create table if not exists public.loja_produtos (
  slug        text primary key check (slug ~ '^[a-z0-9-]+$'),   -- igual ao id em produtos.js
  produto_id  bigint not null unique references public.produtos(id) on delete restrict,
  colecao     text not null,
  destaque    int,                       -- ordem na página inicial; vazio = fora dos destaques
  publicado   boolean not null default false
);

-- Kits: um conjunto de velas, com desconto opcional. Sem estoque próprio.
create table if not exists public.loja_kits (
  slug       text primary key check (slug ~ '^kit-[a-z0-9-]+$'),
  nome       text not null, texto text, foto text,
  tipo       text not null default 'pct' check (tipo in ('pct','reais')),
  valor      numeric(12,2) not null default 0 check (valor >= 0),
  publicado  boolean not null default false,
  check (tipo <> 'pct' or valor <= 90)
);
create table if not exists public.loja_kit_itens (
  kit         text not null references public.loja_kits(slug) on delete cascade,
  vela        text not null references public.loja_produtos(slug) on delete restrict,
  quantidade  int not null check (quantidade between 1 and 12),
  primary key (kit, vela)
);

-- Promoções com início e fim. Exatamente um alvo: tudo, uma coleção, uma vela ou um kit.
create table if not exists public.loja_promocoes (
  id       bigint generated always as identity primary key,
  nome     text not null,
  todas    boolean not null default false,
  colecao  text,
  vela     text references public.loja_produtos(slug) on delete cascade,
  kit      text references public.loja_kits(slug) on delete cascade,
  tipo     text not null check (tipo in ('pct','preco')),
  valor    numeric(12,2) not null check (valor > 0),
  inicio   timestamptz not null,
  fim      timestamptz not null,
  ativo    boolean not null default true,
  check (fim > inicio), check (tipo <> 'pct' or valor <= 90),
  check (todas::int + num_nonnulls(colecao, vela, kit) = 1)
);

create table if not exists public.loja_banners (
  id      bigint generated always as identity primary key,
  ordem   int not null default 0,
  titulo  text not null, texto text, botao text,
  destino text not null check (destino ~ '^[a-z0-9-]+$'),   -- só páginas da própria loja
  foto    text not null, cor text not null default 'cafe',
  inicio  timestamptz, fim timestamptz,
  ativo   boolean not null default true,
  check (fim is null or inicio is null or fim > inicio)
);

-- Prazos e envio (uma linha só). Embalagem de envio ainda é suposição.
create table if not exists public.loja_envio (
  id          int primary key default 1 check (id = 1),
  confeccao   int not null default 10 check (confeccao >= 0),   -- dias úteis
  postagem    int not null default 2 check (postagem >= 0),     -- dias úteis
  peso_vela   int not null default 230 check (peso_vela > 0),   -- g, com pote e caixa
  caixas      jsonb not null default '[{"velas":2,"peso":120,"c":20,"l":13,"a":11},{"velas":4,"peso":180,"c":20,"l":20,"a":11},{"velas":6,"peso":240,"c":28,"l":20,"a":11},{"velas":12,"peso":380,"c":28,"l":20,"a":18}]'
);
insert into public.loja_envio (id) values (1) on conflict (id) do nothing;

create table if not exists public.pedidos (
  id             bigint generated always as identity primary key,
  codigo         uuid not null unique default gen_random_uuid(),  -- vai no link do cliente; não dá para adivinhar
  conta          text check (conta = lower(conta)),   -- e-mail da conta de quem comprou; vazio = compra sem conta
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
  prazo_confeccao int not null default 0,   -- dias úteis prometidos no dia da compra
  prazo_postagem  int not null default 0,
  prazo_correios  int not null check (prazo_correios between 0 and 90),
  total          numeric(12,2) not null default 0 check (total >= 0),
  forma          text,
  pagamento_id   text unique,          -- número do pagamento no Mercado Pago
  rastreio       text,
  criado_em      timestamptz not null default now(),
  pago_em        timestamptz
);

-- Uma linha por vela. O kit é aberto em velas, e o desconto dele é repartido entre elas.
create table if not exists public.pedido_itens (
  id              bigint generated always as identity primary key,
  pedido_id       bigint not null references public.pedidos(id) on delete cascade,
  produto_id      bigint not null references public.produtos(id) on delete restrict,
  kit             text,                                  -- nome do kit, como estava na compra
  quantidade      int not null check (quantidade between 1 and 240),
  preco_unitario  numeric(12,2) not null check (preco_unitario > 0),   -- preço cheio
  desconto        numeric(12,2) not null default 0 check (desconto >= 0),   -- R$ na linha
  encomenda       int not null default 0,
  check (desconto < quantidade * preco_unitario)
);
create index if not exists pedido_itens_pedido on public.pedido_itens (pedido_id);

-- Dados de entrega guardados na conta de quem compra. A senha fica no Supabase Auth, nunca aqui.
create table if not exists public.loja_clientes (
  email        text primary key check (email = lower(email)),
  nome         text not null check (length(nome) between 2 and 120),
  contato      text check (length(contato) <= 80), cep text check (cep ~ '^\d{8}$'),
  rua          text check (length(rua) <= 200), complemento text check (length(complemento) <= 100),
  cidade       text check (length(cidade) <= 100), uf text check (uf ~ '^[A-Z]{2}$'),
  criado_em    timestamptz not null default now()
);

-- Com a loja, qualquer pessoa pode criar uma conta. Para a gestão, estar na lista de
-- membros deixa de bastar: a conta também precisa ter entrado pelo Google. Assim, criar
-- conta com senha usando o e-mail de um membro não abre a gestão.
create or replace function public.entrou_com_google() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(auth.jwt() -> 'app_metadata' -> 'providers' ? 'google', false)
$$;
create or replace function public.eh_membro() returns boolean
language sql stable security definer set search_path = public as $$
  select public.entrou_com_google() and exists (select 1 from public.membros m where m.email = public.email_atual())
$$;
create or replace function public.eh_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select public.entrou_com_google() and exists (select 1 from public.membros m where m.email = public.email_atual() and m.admin)
$$;

-- Liga a venda ao pedido (vendas lançadas à mão ficam com o campo vazio)
alter table public.vendas add column if not exists pedido_id bigint references public.pedidos(id) on delete restrict;

-- ---------------------------------------------------------------------
-- Permissões. O Supabase costuma liberar tabela e função nova para todos:
-- por isso tudo é fechado primeiro e aberto um a um.
-- ---------------------------------------------------------------------
alter table public.pedidos       enable row level security;
alter table public.pedido_itens  enable row level security;
revoke all on public.pedidos, public.pedido_itens from public, anon, authenticated;
grant select on public.pedidos, public.pedido_itens to authenticated;
grant update (rastreio) on public.pedidos to authenticated;   -- valores e situação só mudam pelas funções
do $$
declare t text;
begin
  -- o que a administração edita
  foreach t in array array['loja_produtos','loja_kits','loja_kit_itens','loja_promocoes','loja_banners','loja_envio'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists %1$s_membros on public.%1$s', t);
    execute format('create policy %1$s_membros on public.%1$s for all to authenticated
                    using (public.eh_membro()) with check (public.eh_membro())', t);
  end loop;
end $$;

drop policy if exists pedidos_ler on public.pedidos;
create policy pedidos_ler on public.pedidos for select to authenticated using (public.eh_membro());
drop policy if exists pedidos_do_cliente on public.pedidos;
create policy pedidos_do_cliente on public.pedidos for select to authenticated using (conta = public.email_atual());
drop policy if exists pedidos_rastreio on public.pedidos;
create policy pedidos_rastreio on public.pedidos for update to authenticated
  using (public.eh_membro()) with check (public.eh_membro());
drop policy if exists pedido_itens_ler on public.pedido_itens;
create policy pedido_itens_ler on public.pedido_itens for select to authenticated using (public.eh_membro());
drop policy if exists pedido_itens_do_cliente on public.pedido_itens;
create policy pedido_itens_do_cliente on public.pedido_itens for select to authenticated
  using (exists (select 1 from public.pedidos p where p.id = pedido_id and p.conta = public.email_atual()));

-- Cada cliente lê, muda e apaga só os próprios dados
alter table public.loja_clientes enable row level security;
revoke all on public.loja_clientes from public, anon, authenticated;
grant select, insert, update, delete on public.loja_clientes to authenticated;
drop policy if exists loja_clientes_proprio on public.loja_clientes;
create policy loja_clientes_proprio on public.loja_clientes for all to authenticated
  using (email = public.email_atual()) with check (email = public.email_atual());

-- ---------------------------------------------------------------------
-- Preço. Promoções não se somam: vale o menor preço no ar, e a troca
-- acontece sozinha na hora marcada, sem ninguém precisar rodar nada.
-- Um kit nunca custa mais do que as velas dele compradas separadas.
-- ---------------------------------------------------------------------
create or replace function public.loja_aplicar(base numeric, tipo text, valor numeric) returns numeric
language sql immutable set search_path = '' as $$
  select greatest(1, round(case tipo when 'pct' then base * (1 - valor / 100) when 'reais' then base - valor else valor end, 2))
$$;
create or replace function public.loja_preco_vela(s text, quando timestamptz default now())
returns table (cheio numeric, preco numeric, promo_ate timestamptz)
language sql stable set search_path = '' as $$
  select p.preco_venda, least(p.preco_venda, m.v), case when m.v < p.preco_venda then m.fim end
    from public.loja_produtos l join public.produtos p on p.id = l.produto_id
    left join lateral (
      select public.loja_aplicar(p.preco_venda, x.tipo, x.valor) v, x.fim from public.loja_promocoes x
       where x.ativo and quando >= x.inicio and quando < x.fim and (x.todas or x.colecao = l.colecao or x.vela = l.slug)
       order by 1, 2 desc limit 1) m on true
   where l.slug = s and l.publicado and p.ativo and p.preco_venda > 0
$$;
create or replace function public.loja_preco_kit(s text, quando timestamptz default now())
returns table (cheio numeric, preco numeric, promo_ate timestamptz)
language sql stable set search_path = '' as $$
  with soma as (
    select k.tipo, k.valor, sum(i.quantidade * v.cheio) cheio, sum(i.quantidade * v.preco) separadas
      from public.loja_kits k join public.loja_kit_itens i on i.kit = k.slug
      left join lateral public.loja_preco_vela(i.vela, quando) v on true
     where k.slug = s and k.publicado group by k.slug having count(*) = count(v.cheio)   -- vela fora de venda tira o kit do ar
  ), base as (
    select soma.cheio, least(separadas, case when valor > 0 then public.loja_aplicar(soma.cheio, tipo, valor) else soma.cheio end) b from soma
  )
  select base.cheio, least(b, m.v), case when m.v < b then m.fim end from base
    left join lateral (
      select public.loja_aplicar(b, x.tipo, x.valor) v, x.fim from public.loja_promocoes x
       where x.ativo and quando >= x.inicio and quando < x.fim and x.kit = s order by 1, 2 desc limit 1) m on true
$$;

-- ---------------------------------------------------------------------
-- Vitrine: as únicas portas abertas ao público
-- ---------------------------------------------------------------------
create or replace function public.loja_vitrine()
returns table (slug text, colecao text, destaque int, cheio numeric, preco numeric, promo_ate timestamptz, disponivel int)
language sql stable security definer set search_path = '' as $$
  -- "disponivel" para em 5, para não expor o estoque exato
  select l.slug, l.colecao, l.destaque, v.cheio, v.preco, v.promo_ate, least(5, greatest(0, floor(p.estoque)))::int
    from public.loja_produtos l join public.produtos p on p.id = l.produto_id, public.loja_preco_vela(l.slug) v
$$;
create or replace function public.loja_vitrine_kits()
returns table (slug text, nome text, texto text, foto text, cheio numeric, preco numeric, promo_ate timestamptz, velas jsonb)
language sql stable security definer set search_path = '' as $$
  select k.slug, k.nome, k.texto, k.foto, v.cheio, v.preco, v.promo_ate,
         (select jsonb_object_agg(i.vela, i.quantidade) from public.loja_kit_itens i where i.kit = k.slug)
    from public.loja_kits k, public.loja_preco_kit(k.slug) v
$$;
create or replace function public.loja_banners_no_ar()
returns table (titulo text, texto text, botao text, destino text, foto text, cor text)
language sql stable security definer set search_path = '' as $$
  select b.titulo, b.texto, b.botao, b.destino, b.foto, b.cor from public.loja_banners b
   where b.ativo and (b.inicio is null or now() >= b.inicio) and (b.fim is null or now() < b.fim) order by b.ordem, b.id
$$;

-- ---------------------------------------------------------------------
-- Criar pedido (só o servidor chama).
-- conta_email vem do login conferido pelo servidor, nunca do formulário.
-- itens: [{"slug":"acolher","q":2},{"slug":"kit-trio","q":1}]
-- ---------------------------------------------------------------------
create or replace function public.loja_criar_pedido(cliente jsonb, itens jsonb, servico text, frete numeric, dias_correios int, conta_email text default null)
returns table (pedido_id bigint, codigo uuid, total numeric)
language plpgsql security definer set search_path = '' as $$
declare novo public.pedidos; it record; pr record; v record; resta numeric; d numeric; soma numeric := 0;
begin
  if jsonb_typeof(itens) is distinct from 'array' or jsonb_array_length(itens) not between 1 and 30 then
    raise exception 'Sacola vazia ou grande demais';
  end if;
  insert into public.pedidos (conta, nome, email, contato, cep, rua, complemento, cidade, uf, frete_servico, frete_valor, prazo_confeccao, prazo_postagem, prazo_correios)
  select lower(nullif(trim(conta_email), '')), trim(cliente->>'nome'), trim(cliente->>'email'), trim(cliente->>'contato'),
          regexp_replace(cliente->>'cep', '\D', '', 'g'), trim(cliente->>'rua'), nullif(trim(cliente->>'complemento'), ''),
          trim(cliente->>'cidade'), upper(trim(cliente->>'uf')), servico, round(frete, 2), e.confeccao, e.postagem, dias_correios
    from public.loja_envio e where e.id = 1
  returning * into novo;

  for it in select i->>'slug' as slug, sum((i->>'q')::int) as q, bool_or((i->>'q')::int < 1) as ruim from jsonb_array_elements(itens) i group by 1 order by 1
  loop
    if it.ruim or it.q > 20 then raise exception 'Quantidade inválida'; end if;
    if it.slug like 'kit-%' then
      select * into pr from public.loja_preco_kit(it.slug);
    else
      select * into pr from public.loja_preco_vela(it.slug);
    end if;
    if not found then raise exception 'Há produto fora de venda na sacola'; end if;
    soma := soma + it.q * pr.preco;
    resta := it.q * (pr.cheio - pr.preco);
    for v in
      select l.produto_id, x.quantidade * it.q as q, p.preco_venda, k.nome as kit, row_number() over (order by l.produto_id desc) as faltam
        from (select ki.vela, ki.quantidade, ki.kit from public.loja_kit_itens ki where ki.kit = it.slug
              union all select it.slug, 1, null where it.slug not like 'kit-%') x
        join public.loja_produtos l on l.slug = x.vela join public.produtos p on p.id = l.produto_id
        left join public.loja_kits k on k.slug = x.kit
       order by l.produto_id
    loop
      d := case when v.faltam = 1 then resta else round(it.q * (pr.cheio - pr.preco) * v.q * v.preco_venda / (it.q * pr.cheio), 2) end;
      resta := resta - d;
      insert into public.pedido_itens (pedido_id, produto_id, kit, quantidade, preco_unitario, desconto)
      values (novo.id, v.produto_id, v.kit, v.q, v.preco_venda, d);
    end loop;
  end loop;

  update public.pedidos x set total = novo.frete_valor + soma where x.id = novo.id returning * into novo;
  return query select novo.id, novo.codigo, novo.total;
end $$;

-- ---------------------------------------------------------------------
-- Confirmar pagamento (só o servidor chama, depois de consultar o
-- pagamento na API do Mercado Pago). Aviso repetido não lança duas vezes.
-- ---------------------------------------------------------------------
create or replace function public.loja_confirmar_pagamento(pedido bigint, pagamento text, valor numeric, taxa_total numeric, forma_pg text)
returns text
language plpgsql security definer set search_path = '' as $$
declare p public.pedidos; it record; velas numeric; resta numeric; t numeric; n int; tem numeric; falta boolean := false;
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

  select sum(i.quantidade * i.preco_unitario - i.desconto), count(*) into velas, n from public.pedido_itens i where i.pedido_id = p.id;
  resta := taxa_total;
  -- trava os produtos sempre na mesma ordem, para duas compras ao mesmo tempo não se misturarem
  for it in select i.* from public.pedido_itens i where i.pedido_id = p.id order by i.produto_id, i.id
  loop
    select pr.estoque into tem from public.produtos pr where pr.id = it.produto_id for update;
    n := n - 1;
    t := case when n = 0 then resta else round(taxa_total * (it.quantidade * it.preco_unitario - it.desconto) / velas, 2) end;
    resta := resta - t;
    update public.pedido_itens i set encomenda = greatest(0, it.quantidade - greatest(0, floor(tem)))::int where i.id = it.id;
    falta := falta or tem < it.quantidade;
    -- o gatilho que já existe em "vendas" grava o custo e baixa o estoque
    insert into public.vendas (data, produto_id, quantidade, preco_unitario, desconto, taxa, canal, pagamento, cliente, obs, criado_por, pedido_id)
    values ((now() at time zone 'America/Sao_Paulo')::date, it.produto_id, it.quantidade, it.preco_unitario, it.desconto, t, 'Loja', forma_pg, p.nome, it.kit, 'loja', p.id);
  end loop;

  update public.pedidos set pagamento_id = pagamento, forma = forma_pg, pago_em = now(),
         situacao = case when falta then 'producao' else 'separacao' end,
         prazo_confeccao = case when falta then prazo_confeccao else 0 end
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

revoke all on function public.loja_vitrine(), public.loja_vitrine_kits(), public.loja_banners_no_ar(),
  public.loja_aplicar(numeric, text, numeric), public.loja_preco_vela(text, timestamptz), public.loja_preco_kit(text, timestamptz), public.loja_criar_pedido(jsonb, jsonb, text, numeric, int, text),
  public.loja_confirmar_pagamento(bigint, text, numeric, numeric, text), public.loja_cancelar_pedido(bigint),
  public.loja_avancar_pedido(bigint) from public, anon, authenticated;
grant execute on function public.loja_vitrine(), public.loja_vitrine_kits(), public.loja_banners_no_ar() to anon, authenticated, service_role;
grant execute on function public.loja_avancar_pedido(bigint) to authenticated;
grant execute on function public.loja_criar_pedido(jsonb, jsonb, text, numeric, int, text),
  public.loja_confirmar_pagamento(bigint, text, numeric, numeric, text), public.loja_cancelar_pedido(bigint) to service_role;

commit;
