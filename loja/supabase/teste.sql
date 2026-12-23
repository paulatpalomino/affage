-- Testes de segurança e de conta da loja. Rodar só em banco de teste (ver testar.sh).
\set ON_ERROR_STOP on
create or replace function pg_temp.confere(ok boolean, nome text) returns void language plpgsql as
  $$ begin if ok is not true then raise exception 'FALHOU: %', nome; end if; raise notice 'ok: %', nome; end $$;
create or replace function pg_temp.recusa(comando text, nome text) returns void language plpgsql as $$
begin
  begin execute comando; exception when others then raise notice 'ok: % (%)', nome, sqlerrm; return; end;
  raise exception 'FALHOU, passou quando devia recusar: %', nome;
end $$;

insert into public.produtos (nome, preco_venda, estoque) values ('Acolher', 69.90, 2), ('Aprofundar', 69.90, 0), ('Oculta', 10, 9);
insert into public.loja_produtos (slug, produto_id, colecao, publicado) values ('acolher', 1, 'entre-momentos', true), ('aprofundar', 2, 'entre-momentos', true), ('oculta', 3, 'sensacoes', false);
insert into public.loja_kits (slug, nome, tipo, valor, publicado) values ('kit-dupla', 'Dupla', 'pct', 10, true), ('kit-oculto', 'Oculto', 'pct', 0, true);
insert into public.loja_kit_itens values ('kit-dupla', 'acolher', 1), ('kit-dupla', 'aprofundar', 1), ('kit-oculto', 'oculta', 2);
insert into public.loja_promocoes (nome, vela, tipo, valor, inicio, fim) values ('Futura', 'acolher', 'preco', 50, '2030-01-10 09:00-03', '2030-01-15 00:00-03');
insert into public.loja_banners (titulo, destino, foto, inicio) values ('Agora', 'velas', 'x', null), ('Depois', 'kits', 'x', '2030-01-01');

-- Preço agendado, no minuto
select pg_temp.confere((select preco from public.loja_preco_vela('acolher', '2030-01-10 08:59-03')) = 69.90, 'antes da promoção, preço cheio');
select pg_temp.confere((select preco from public.loja_preco_vela('acolher', '2030-01-10 09:00-03')) = 50, 'promoção entra na hora marcada');
select pg_temp.confere((select preco from public.loja_preco_vela('acolher', '2030-01-15 00:00-03')) = 69.90, 'promoção sai na hora marcada');
select pg_temp.confere((select preco from public.loja_preco_kit('kit-dupla')) = 125.82, 'kit com 10%');
select pg_temp.confere((select preco from public.loja_preco_kit('kit-dupla', '2030-01-11')) = 119.90, 'kit nunca custa mais que as velas separadas');
select pg_temp.recusa($$insert into public.loja_promocoes (nome, vela, tipo, valor, inicio, fim) values ('x','acolher','pct',10,'2030-02-02','2030-02-01')$$, 'promoção com fim antes do início é recusada');
select pg_temp.recusa($$insert into public.loja_promocoes (nome, tipo, valor, inicio, fim) values ('x','pct',10,'2030-02-01','2030-02-02')$$, 'promoção sem alvo é recusada');
insert into public.membros values ('membro@teste.com', 'Membro', false);
\set cli '{"nome":"Cliente Teste","email":"c@exemplo.com","contato":"@c","cep":"01000-000","rua":"Rua X, 1","cidade":"São Paulo","uf":"sp"}'

-- Visitante
set role anon;
select pg_temp.confere((select count(*) from public.loja_vitrine()) = 2, 'visitante vê só as velas publicadas');
select pg_temp.confere((select count(*) from public.loja_vitrine_kits()) = 1, 'kit com vela fora de venda não aparece');
select pg_temp.confere((select array_agg(titulo) from public.loja_banners_no_ar()) = '{Agora}', 'banner agendado não aparece antes');
select pg_temp.recusa('select * from public.loja_promocoes', 'visitante não vê promoção futura');
select pg_temp.recusa($$select * from public.loja_preco_vela('acolher','2030-01-11')$$, 'visitante não consulta preço futuro');
select pg_temp.recusa('select * from public.produtos', 'visitante não lê produtos e custos');
select pg_temp.recusa('select * from public.pedidos', 'visitante não lê pedidos');
select pg_temp.recusa('select * from public.vendas', 'visitante não lê vendas');
select pg_temp.recusa($$select public.loja_confirmar_pagamento(1,'x',1,0,'Pix')$$, 'visitante não confirma pagamento');
select pg_temp.recusa($$select * from public.loja_criar_pedido('{}','[]','PAC',0,5)$$, 'visitante não cria pedido direto no banco');
select pg_temp.recusa('select public.loja_cancelar_pedido(1)', 'visitante não cancela pedido');
reset role;

-- Servidor
set role service_role;
create temp table t as select * from public.loja_criar_pedido(:'cli', '[{"slug":"acolher","q":3,"preco":0.01},{"slug":"aprofundar","q":2}]', 'PAC', 27.90, 6);
select pg_temp.confere((select total from t) = 377.40, 'preço vem do banco, não do navegador');
select pg_temp.recusa(format($$select * from public.loja_criar_pedido(%L, '[{"slug":"oculta","q":1}]', 'PAC', 1, 6)$$, :'cli'), 'vela fora de venda é recusada');
select pg_temp.recusa(format($$select * from public.loja_criar_pedido(%L, '[{"slug":"acolher","q":-1}]', 'PAC', 1, 6)$$, :'cli'), 'quantidade negativa é recusada');
select pg_temp.recusa(format($$select * from public.loja_criar_pedido(%L, '[{"slug":"acolher","q":1}]', 'PAC', -50, 6)$$, :'cli'), 'frete negativo é recusado');
select pg_temp.recusa('select public.loja_confirmar_pagamento(1, ''mp1'', 1.00, 0, ''Pix'')', 'valor pago diferente é recusado');
select pg_temp.confere(public.loja_confirmar_pagamento(1, 'mp1', 377.40, 18.87, 'Pix') = 'producao', 'pagamento confirmado, com encomenda');
select pg_temp.confere(public.loja_confirmar_pagamento(1, 'mp1', 377.40, 18.87, 'Pix') = 'producao', 'aviso repetido é aceito');
select pg_temp.recusa('select public.loja_confirmar_pagamento(1, ''mp2'', 377.40, 0, ''Pix'')', 'segundo pagamento é recusado');
reset role;
select pg_temp.confere((select count(*) = 2 and sum(taxa) = 18.87 from public.vendas where pedido_id = 1), 'uma venda por vela, taxa fecha no centavo');
select pg_temp.confere((select array_agg(estoque order by id) from public.produtos) = '{-1,-2,9}', 'estoque baixou uma vez só');
select pg_temp.confere((select array_agg(encomenda order by produto_id) from public.pedido_itens) = '{1,2}', 'encomenda separada da pronta entrega');

-- Logado, mas fora da lista de membros
set role authenticated;
set request.jwt.claims = '{"email":"estranho@teste.com"}';
select pg_temp.confere((select count(*) from public.pedidos) = 0, 'quem não é membro não vê pedidos');
select pg_temp.recusa('select public.loja_avancar_pedido(1)', 'quem não é membro não muda pedido');
select pg_temp.recusa('select public.loja_confirmar_pagamento(1,''x'',1,0,''Pix'')', 'pessoa logada não confirma pagamento');
-- Membro
set request.jwt.claims = '{"email":"membro@teste.com","app_metadata":{"providers":["email"]}}';
select pg_temp.confere((select count(*) from public.pedidos) = 0 and not public.eh_membro(), 'conta com senha e e-mail de membro não abre a gestão');
set request.jwt.claims = '{"email":"membro@teste.com","app_metadata":{"providers":["google"]}}';
select pg_temp.confere((select count(*) from public.pedidos) = 1, 'membro vê pedidos');
select pg_temp.recusa('update public.pedidos set total = 1', 'membro não altera o total');
select pg_temp.confere(public.loja_avancar_pedido(1) = 'separacao', 'membro avança o pedido');
reset role;

set role service_role;
select public.loja_cancelar_pedido(1);
reset role;
select pg_temp.confere((select array_agg(estoque order by id) from public.produtos) = '{2,0,9}', 'cancelar devolve o estoque');
select pg_temp.confere((select count(*) from public.vendas) = 0, 'cancelar tira as vendas');

-- Kit e vela avulsa no mesmo pedido, com a mesma vela nos dois
set role service_role;
create temp table t2 as select * from public.loja_criar_pedido(:'cli', '[{"slug":"kit-dupla","q":1},{"slug":"acolher","q":2}]', 'PAC', 20, 6);
select pg_temp.confere((select total from t2) = 285.62, 'total com kit: 125,82 + 139,80 + 20,00');
select pg_temp.recusa(format($$select * from public.loja_criar_pedido(%L, '[{"slug":"kit-oculto","q":1}]', 'PAC', 1, 6)$$, :'cli'), 'kit com vela fora de venda é recusado');
select pg_temp.confere(public.loja_confirmar_pagamento((select pedido_id from t2), 'mp9', 285.62, 14.28, 'Pix') = 'producao', 'pagamento do kit');
reset role;
select pg_temp.confere((select sum(quantidade * preco_unitario - desconto) = 265.62 and sum(taxa) = 14.28 and count(*) = 3 from public.vendas), 'kit vira uma venda por vela, e os valores fecham no centavo');
select pg_temp.confere((select array_agg(estoque order by id) from public.produtos) = '{-1,-1,9}', 'kit baixa o estoque das velas');
select pg_temp.confere((select sum(encomenda) from public.pedido_itens where pedido_id = (select pedido_id from t2)) = 2, 'encomenda contada uma vez entre kit e avulsa');

-- Contas de clientes
set role service_role;
select pg_temp.confere((select total from public.loja_criar_pedido(:'cli', '[{"slug":"acolher","q":1}]', 'PAC', 20, 6, 'Ana@teste.com')) = 89.90, 'pedido ligado à conta');
reset role;
set role authenticated;
set request.jwt.claims = '{"email":"ana@teste.com","app_metadata":{"providers":["email"]}}';
insert into public.loja_clientes (email, nome) values ('ana@teste.com', 'Ana');
select pg_temp.confere((select count(*) from public.pedidos) = 1 and (select count(*) from public.pedido_itens) = 1, 'cliente vê só os próprios pedidos');
select pg_temp.recusa($$insert into public.loja_clientes (email, nome) values ('bia@teste.com', 'Bia')$$, 'cliente não grava dados em nome de outra pessoa');
select pg_temp.confere((select count(*) from public.vendas) + (select count(*) from public.produtos) + (select count(*) from public.insumos) + (select count(*) from public.loja_promocoes) = 0, 'cliente logado não vê nada da gestão');
select pg_temp.recusa('update public.pedidos set total = 0', 'cliente não altera o pedido');
set request.jwt.claims = '{"email":"bia@teste.com","app_metadata":{"providers":["email"]}}';
select pg_temp.confere((select count(*) from public.pedidos) + (select count(*) from public.pedido_itens) + (select count(*) from public.loja_clientes) = 0, 'outra cliente não vê pedidos nem dados da primeira');
reset role;
