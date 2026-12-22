/* Loja Affage, protótipo navegável.
   Tudo fica no navegador de quem abriu (localStorage). Não fala com o
   sistema de gestão nem com o Mercado Pago. A conta de estoque e de vendas
   repete a regra do banco real (gestao/supabase/schema.sql):
   cada venda baixa o estoque do produto, que pode ficar negativo em encomenda. */
{
const PRODUTOS = window.AFFAGE_PRODUTOS, COLECOES = window.AFFAGE_COLECOES, REGRAS = window.AFFAGE_REGRAS, FRETE = window.AFFAGE_FRETE;
const CHAVE = 'affage-loja-prototipo-v1';
const $ = (s, el = document) => el.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const R = (centavos) => moeda.format(centavos / 100);
const dataBR = (iso) => new Date(iso).toLocaleDateString('pt-BR');
const vela = (id) => PRODUTOS.find((p) => p.id === id);
const colecao = (id) => COLECOES.find((c) => c.id === id);
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

/* ---------- Estado ---------- */
const novo = () => ({ sacola: {}, pedidos: [], estoque: Object.fromEntries(PRODUTOS.map((p) => [p.id, p.estoque])), cliente: {}, entrega: 'pac', pagamento: 'Pix' });
function carregar() {
  try {
    const s = { ...novo(), ...JSON.parse(localStorage.getItem(CHAVE) || '{}') };
    for (const p of PRODUTOS) if (!Number.isFinite(s.estoque[p.id])) s.estoque[p.id] = p.estoque;
    for (const id of Object.keys(s.sacola)) if (!vela(id)) delete s.sacola[id];
    return s;
  } catch { return novo(); }
}
let S = carregar();
let qtdDetalhe = 1, erros = {}, zerando = false;
const guardar = () => { try { localStorage.setItem(CHAVE, JSON.stringify(S)); } catch { /* sem armazenamento: segue só na memória */ } };

const itensSacola = () => Object.entries(S.sacola).map(([id, q]) => ({ id, q }));
const contar = (itens) => itens.reduce((n, i) => n + i.q, 0);
const somar = (itens) => itens.reduce((n, i) => n + i.q * (i.preco ?? vela(i.id).preco), 0);
const pronta = (id) => Math.max(0, S.estoque[id]);
const encomendar = (id, q) => Math.max(0, q - pronta(id));
const prazo = REGRAS.prazoEncomendaDias;

function disponibilidade(id, q = 1) {
  const falta = encomendar(id, q);
  if (!falta) return 'Pronta entrega';
  if (falta === q) return `Por encomenda: feita em até ${prazo} dias úteis`;
  return `${q - falta} à pronta entrega e ${falta} por encomenda, em até ${prazo} dias úteis`;
}

let relogioAviso;
function avisar(msg, link = '') {
  const a = $('#aviso'); a.innerHTML = esc(msg) + link; a.classList.add('on');
  clearTimeout(relogioAviso); relogioAviso = setTimeout(() => a.classList.remove('on'), 3200);
}

/* ---------- Vendas, no formato da gestão: uma linha por produto ---------- */
function criarVendas(p) {
  const taxaTotal = Math.round(p.total * REGRAS.taxaExemplo);
  const base = somar(p.itens); let resta = taxaTotal;
  return p.itens.map((i, n) => {
    const taxa = n === p.itens.length - 1 ? resta : Math.round(taxaTotal * i.q * i.preco / base);
    resta -= taxa;
    return { data: new Date().toISOString(), produto: i.id, q: i.q, preco: i.preco, taxa };
  });
}
function aprovar(p) {
  if (p.situacao !== 'aguardando') return;
  p.itens.forEach((i) => { i.encomenda = encomendar(i.id, i.q); S.estoque[i.id] -= i.q; });
  p.vendas = criarVendas(p);
  p.situacao = p.itens.some((i) => i.encomenda) ? 'producao' : 'separacao';
  S.sacola = {};
}
function cancelar(p) {
  if (p.vendas?.length) p.itens.forEach((i) => { S.estoque[i.id] += i.q; });
  p.vendas = []; p.situacao = 'cancelado';
}
const NOMES = { aguardando: 'Aguardando pagamento', producao: 'Em produção', separacao: 'Em separação', despachado: 'Postado nos Correios', entregue: 'Entregue', cancelado: 'Cancelado' };
const caminho = (p) => ['aguardando', ...(p.itens.some((i) => i.encomenda) ? ['producao'] : []), 'separacao', 'despachado', 'entregue'];
const proxima = (p) => { const c = caminho(p); return c[c.indexOf(p.situacao) + 1]; };

/* ---------- Pedaços ---------- */
const cartao = (p) => `<li class="vela" data-colecao="${p.colecao}">
  <a href="#vela-${p.id}"><div class="foto"><img src="img/${p.id}.jpg" width="720" height="900" loading="lazy" alt="${esc(p.alt)}"></div>
  <h3>${esc(p.nome)}</h3>${p.notas ? `<p class="notas">${esc(p.notas)}</p>` : ''}
  <p class="preco">${R(p.preco)}</p><p class="estado">${pronta(p.id) ? 'Pronta entrega' : 'Por encomenda'}</p></a>
  <button class="botao vazado" data-levar="${p.id}" aria-label="Levar ${esc(p.nome)}">Levar</button></li>`;
const seletor = (id, q, nome) => `<span class="qtd" role="group" aria-label="Quantidade de ${esc(nome)}"><button type="button" data-menos="${id}" aria-label="Diminuir">−</button><output>${q}</output><button type="button" data-mais="${id}" aria-label="Aumentar">+</button></span>`;
const contas = (itens, entrega) => `<dl class="contas"><dt>Velas</dt><dd>${R(somar(itens))}</dd>${entrega ? `<dt>${esc(entrega.nome)}</dt><dd>${R(entrega.preco)}</dd><dt class="soma">Total</dt><dd class="soma">${R(somar(itens) + entrega.preco)}</dd>` : ''}</dl>`;

const fretes = () => FRETE(S.cliente.cep, contar(itensSacola()));
const chegada = (f) => `Até ${f.dias} dias úteis depois da postagem`;

/* ---------- Telas ---------- */
const T = {};
T.inicio = () => `
  <section class="abertura"><div>
    <h1 tabindex="-1">Acender marca o início de um tempo que é seu.</h1>
    <p>Velas aromáticas feitas à mão, com blend de cera de coco 100% vegetal e essência premium.</p>
    <a class="botao" href="#velas">Ver as velas</a>
  </div></section>
  <nav class="miolo atalhos" id="velas" aria-label="Coleções">${COLECOES.map((c) => `<a data-colecao="${c.id}" href="#${c.id}">${c.nome}</a>`).join('')}</nav>
  ${COLECOES.map((c) => `<section id="${c.id}" data-colecao="${c.id}">
    <div class="faixa-colecao"><div class="miolo"><h2>${c.nome}</h2><div><p class="fala">${c.frase}</p><p>${c.texto}</p></div></div></div>
    <ul class="grade miolo">${PRODUTOS.filter((p) => p.colecao === c.id).map(cartao).join('')}</ul></section>`).join('')}`;

T.vela = (id) => {
  const p = vela(id), c = colecao(p.colecao);
  return `<article class="miolo detalhe" data-colecao="${p.colecao}">
    <div class="foto"><img src="img/${p.id}.jpg" width="720" height="900" alt="${esc(p.alt)}"></div>
    <div><a class="da-colecao" href="#${c.id}">Coleção ${c.nome}</a><h1 tabindex="-1">${esc(p.nome)}</h1>
      ${p.notas ? `<p class="notas">${esc(p.notas)}</p>` : ''}${p.frase ? `<p class="frase">${esc(p.frase)}</p>` : ''}
      <p class="preco">${R(p.preco)}</p><p class="estado">${disponibilidade(id, qtdDetalhe)}</p>
      <div class="acoes">${seletor(id, qtdDetalhe, p.nome)}<button class="botao" data-levar="${id}" data-q="${qtdDetalhe}">Levar</button></div>
      <dl class="ficha"><dt>Peso líquido</dt><dd>100 g</dd><dt>Cera</dt><dd>Blend de cera de coco 100% vegetal</dd><dt>Aroma</dt><dd>Essência premium</dd><dt>Ao usar</dt><dd>Não deixe a vela acesa sem alguém por perto. Mantenha longe de crianças, animais e tecidos.</dd></dl>
    </div></article>`;
};

T.sacola = () => {
  const itens = itensSacola();
  if (!itens.length) return `<section class="miolo estreito"><h1 tabindex="-1">Sua sacola</h1><p class="fala" style="margin-top:18px">Nada aqui ainda. Sem pressa.</p><div class="acoes"><a class="botao" href="#velas">Ver as velas</a></div></section>`;
  return `<section class="miolo estreito"><h1 tabindex="-1">Sua sacola</h1>
    <ul class="linhas">${itens.map(({ id, q }) => { const p = vela(id); return `<li><img src="img/${id}.jpg" alt="" width="92" height="115">
      <div><h2>${esc(p.nome)}</h2><p class="estado">${disponibilidade(id, q)}</p><div class="controle">${seletor(id, q, p.nome)}<button class="texto" data-tirar="${id}" aria-label="Tirar ${esc(p.nome)}">Tirar</button></div></div>
      <p class="valor">${R(q * p.preco)}</p></li>`; }).join('')}</ul>
    <div style="margin-top:22px">${contas(itens)}</div>
    <div class="frete"><label for="c-cep">Calcular o frete dos Correios</label><input id="c-cep" name="cep" inputmode="numeric" maxlength="9" autocomplete="postal-code" placeholder="CEP" value="${esc(S.cliente.cep)}">
      ${fretes().length ? `<dl class="contas">${fretes().map((f) => `<dt>${f.nome}<br><span class="mudo pequeno">${chegada(f)}</span></dt><dd>${R(f.preco)}</dd>`).join('')}</dl><p class="mudo pequeno">Valores simulados.</p>` : ''}</div>
    <div class="acoes"><a class="botao" href="#finalizar">Fechar pedido</a><a href="#velas">Continuar escolhendo</a></div></section>`;
};

const CAMPOS = [['nome', 'Nome completo', '', 'name'], ['email', 'E-mail', 'm', 'email'], ['contato', 'Celular ou @ do Instagram', 'm', 'off']];
const ENDERECO = [['cep', 'CEP', 'p', 'postal-code'], ['rua', 'Rua e número', 'g', 'street-address'], ['complemento', 'Complemento (opcional)', 'p', 'address-line2'], ['cidade', 'Cidade', 'p', 'address-level2'], ['uf', 'Estado', 'p', 'address-level1']];
const desenharCampos = (lista) => `<div class="campos">${lista.map(([n, rotulo, tam, auto]) => `<label class="${tam}"><span>${rotulo}</span><input id="c-${n}" name="${n}" autocomplete="${auto}" value="${esc(S.cliente[n])}"${n === 'email' ? ' type="email"' : ''}${n === 'cep' ? ' inputmode="numeric" maxlength="9"' : ''}${n === 'uf' ? ' maxlength="2"' : ''}${erros[n] ? ` aria-invalid="true" aria-describedby="e-${n}"` : ''}>${erros[n] ? `<small id="e-${n}">${erros[n]}</small>` : ''}</label>`).join('')}</div>`;
const escolha = (grupo, valor, titulo, detalhe, lado, marcado) => `<label class="escolha"><input type="radio" name="${grupo}" value="${valor}"${marcado ? ' checked' : ''}><span>${titulo}<small>${detalhe}</small></span><span>${lado}</span></label>`;

T.finalizar = () => {
  const itens = itensSacola(); if (!itens.length) return T.sacola();
  const opcoes = fretes(), e = opcoes.find((x) => x.id === S.entrega) || opcoes[0];
  const temEncomenda = itens.some((i) => encomendar(i.id, i.q));
  return `<form class="miolo fechar" id="f-pedido" novalidate><div>
      <h1 tabindex="-1">Fechar pedido</h1>
      <p class="nota">Isto é um teste. Use dados inventados. <button type="button" class="texto" data-exemplo>Preencher com um exemplo</button></p>
      <fieldset><legend>Seus dados</legend>${desenharCampos(CAMPOS)}</fieldset>
      <fieldset><legend>Endereço</legend>${desenharCampos(ENDERECO)}</fieldset>
      <fieldset><legend>Entrega pelos Correios</legend>${opcoes.length ? opcoes.map((x) => escolha('entrega', x.id, x.nome, chegada(x), R(x.preco), x.id === e.id)).join('') + '<p class="mudo pequeno" style="margin-top:10px">Frete simulado, só para testar.</p>' : '<p class="mudo">Digite o CEP acima para ver o frete.</p>'}
        ${temEncomenda ? `<p class="nota">Há vela por encomenda na sacola. O pedido segue completo, depois da produção de até ${prazo} dias úteis.</p>` : ''}</fieldset>
      <fieldset><legend>Pagamento</legend>${escolha('pagamento', 'Pix', 'Pix', 'Código gerado na próxima tela', '', S.pagamento === 'Pix')}${escolha('pagamento', 'Cartão de crédito', 'Cartão de crédito', 'Os dados do cartão são digitados só no Mercado Pago', '', S.pagamento !== 'Pix')}</fieldset>
    </div>
    <aside><h2>Resumo</h2><ul>${itens.map((i) => `<li><span>${i.q} × ${esc(vela(i.id).nome)}</span><span>${R(i.q * vela(i.id).preco)}</span></li>`).join('')}</ul>
      ${contas(itens, e)}<button class="botao" style="width:100%;margin-top:24px">Ir para o pagamento</button>
      <p class="pequeno mudo" style="margin-top:14px">Você pode desistir em até 7 dias depois de receber. <a href="#politicas">Entrega e trocas</a></p></aside></form>`;
};

const acharPedido = (n) => S.pedidos.find((p) => p.numero === Number(n));
T.pagar = (n) => {
  const p = acharPedido(n); if (!p) return naoAchei();
  if (p.situacao !== 'aguardando') return T.pedido(n);
  return `<section class="miolo estreito"><div class="simulado"><h1 tabindex="-1">Pagamento simulado</h1>
    <p style="margin-top:14px">Na loja real, aqui abre a página segura do Mercado Pago, já com o valor do pedido, e o dinheiro cai na conta da Affage.</p>
    <p class="total">${R(p.total)}</p><p>Pedido ${p.numero}, ${p.pagamento}</p>
    ${p.recusado ? '<p class="falta" role="alert" style="margin-top:14px">O pagamento foi recusado. Nada foi cobrado e o estoque não mudou. Você pode tentar de novo.</p>' : ''}
    <div class="acoes"><button class="botao" data-aprovar="${n}">Simular pagamento aprovado</button><button class="botao vazado" data-recusar="${n}">Simular recusa</button></div></div></section>`;
};
T.pedido = (n) => {
  const p = acharPedido(n); if (!p) return naoAchei();
  const c = caminho(p), aqui = c.indexOf(p.situacao);
  const titulo = p.situacao === 'cancelado' ? 'Pedido cancelado' : p.situacao === 'aguardando' ? 'Falta o pagamento' : 'Pedido confirmado';
  return `<section class="miolo fechar"><div><h1 tabindex="-1">${titulo}</h1>
      <p class="fala" style="margin-top:14px">Pedido ${p.numero}, de ${dataBR(p.data)}</p>
      ${p.situacao === 'cancelado' ? '<p style="margin-top:18px">O valor é devolvido pelo mesmo meio de pagamento.</p>' : `<ol class="passos">${c.map((s, i) => `<li class="${i <= aqui && p.situacao !== 'aguardando' ? 'feito' : ''}"${i === aqui ? ' aria-current="step"' : ''}>${s === 'aguardando' ? (aqui > 0 ? 'Pagamento aprovado' : NOMES[s]) : NOMES[s]}</li>`).join('')}</ol>`}
      <div class="acoes">${p.situacao === 'aguardando' ? `<a class="botao" href="#pagar-${n}">Ir para o pagamento</a>` : '<a class="botao" href="#bastidores">Ver o que mudou na gestão</a>'}<a href="#velas">Voltar às velas</a></div></div>
    <aside><h2>Seu pedido</h2><ul>${p.itens.map((i) => `<li><span>${i.q} × ${esc(vela(i.id)?.nome)}</span><span>${R(i.q * i.preco)}</span></li>`).join('')}</ul>${contas(p.itens, p.entrega)}
      <p class="pequeno" style="margin-top:18px">${esc(p.cliente.nome)}<br>${`${esc(p.cliente.rua)}${p.cliente.complemento ? ', ' + esc(p.cliente.complemento) : ''}<br>${esc(p.cliente.cidade)}, ${esc(p.cliente.uf)}, ${esc(p.cliente.cep)}`}</p></aside></section>`;
};

T.bastidores = () => {
  const vendas = S.pedidos.flatMap((p) => (p.vendas || []).map((v) => ({ ...v, p })));
  const pagos = S.pedidos.filter((p) => p.vendas?.length);
  const bruto = vendas.reduce((s, v) => s + v.q * v.preco, 0), taxas = vendas.reduce((s, v) => s + v.taxa, 0), fretes = pagos.reduce((s, p) => s + p.entrega.preco, 0);
  const botaoProximo = { separacao: 'Produção terminada', despachado: 'Marcar como postado', entregue: 'Marcar como entregue' };
  return `<div class="bastidores"><section class="miolo"><h1 tabindex="-1">Bastidores</h1>
    <p style="max-width:64ch;margin-top:14px">Na loja real, só quem administra vê esta parte. Ela mostra o que cada pedido pago faria no sistema de gestão. O estoque inicial, os fretes, o prazo de encomenda e a taxa de ${REGRAS.taxaExemplo * 100}% são exemplos.</p>
    <dl class="numeros"><div><dt>Pedidos pagos</dt><dd>${pagos.length}</dd></div><div><dt>Velas vendidas</dt><dd>${contar(vendas)}</dd></div><div><dt>Taxas (exemplo)</dt><dd>${R(taxas)}</dd></div><div><dt>Recebido pelas velas</dt><dd>${R(bruto - taxas)}</dd></div></dl>
    <section class="bloco"><h2>Pedidos</h2>${S.pedidos.length ? S.pedidos.slice().reverse().map((p) => `<article class="pedido-adm"><div><h3>Pedido ${p.numero}: ${NOMES[p.situacao].toLowerCase()}</h3><p>${esc(p.cliente.nome)}, ${p.itens.map((i) => `${i.q} ${esc(vela(i.id)?.nome)}${i.encomenda ? ` (${i.encomenda} por encomenda)` : ''}`).join(', ')}</p><p class="mudo">${esc(p.entrega.nome)}, ${p.pagamento}</p></div><p>${R(p.total)}</p>
      <div class="acoes">${proxima(p) && p.situacao !== 'aguardando' && p.situacao !== 'cancelado' ? `<button class="botao" data-avancar="${p.numero}">${botaoProximo[proxima(p)]}</button>` : ''}<a href="#pedido-${p.numero}">Ver como cliente</a>${p.situacao === 'cancelado' ? '' : `<button class="texto" data-cancelar="${p.numero}">${p.vendas?.length ? 'Cancelar e devolver o valor' : 'Cancelar'}</button>`}</div></article>`).join('')
      : '<p>Nenhum pedido ainda. Faça uma compra de teste e volte aqui.</p><div class="acoes"><a class="botao" href="#velas">Fazer uma compra de teste</a></div>'}</section>
    ${vendas.length ? `<section class="bloco"><h2>O que entra em Vendas</h2><p>Uma linha por vela, com o canal Loja. O custo e o lucro o sistema de gestão já calcula sozinho.${fretes ? ` O frete cobrado (${R(fretes)}) fica separado, porque é repassado aos Correios.` : ''}</p>
      <div class="rolar"><table class="stack"><thead><tr><th>Data</th><th>Produto</th><th class="d">Qtd.</th><th class="d">Preço</th><th class="d">Taxa</th><th class="d">Recebido</th><th>Pagamento</th></tr></thead><tbody>${vendas.map((v) => `<tr><td data-l="Data">${dataBR(v.data)}</td><td data-l="Produto">${esc(vela(v.produto)?.nome)}</td><td data-l="Qtd." class="d">${v.q}</td><td data-l="Preço" class="d">${R(v.preco)}</td><td data-l="Taxa" class="d">${R(v.taxa)}</td><td data-l="Recebido" class="d">${R(v.q * v.preco - v.taxa)}</td><td data-l="Pagamento">${v.p.pagamento}</td></tr>`).join('')}</tbody></table></div></section>` : ''}
    <section class="bloco"><h2>Estoque</h2><p>Vela sem estoque continua à venda por encomenda. O número negativo é o que falta produzir.</p>
      <div class="rolar"><table><thead><tr><th>Vela</th><th class="d">Antes</th><th class="d">Agora</th></tr></thead><tbody>${PRODUTOS.map((p) => { const n = S.estoque[p.id]; return `<tr><td>${esc(p.nome)}</td><td class="d">${p.estoque}</td><td class="d">${n < 0 ? `<span class="falta">${n} (produzir ${-n})</span>` : n}</td></tr>`; }).join('')}</tbody></table></div></section>
    <div class="acoes"><button class="botao vazado" data-zerar>${zerando ? 'Apagar os pedidos de teste mesmo' : 'Recomeçar a simulação'}</button></div></section></div>`;
};

T.politicas = () => `<section class="miolo estreito lei"><h1 tabindex="-1">Entrega e trocas</h1>
  <p class="nota">Texto de partida, para você revisar antes de a loja abrir.</p>
  <h2>Entrega</h2><p>Velas à pronta entrega são postadas depois da confirmação do pagamento, no prazo que você definir aqui. Velas por encomenda são feitas em até ${prazo} dias úteis e então seguem para o endereço.</p><p>A entrega é feita pelos Correios. O frete aparece na sacola, com o CEP, antes de qualquer pagamento. O código de rastreio é enviado quando o pedido é postado.</p>
  <h2>Desistência</h2><p>Você pode desistir da compra em até 7 dias depois de receber, sem precisar explicar. Escreva pelo Instagram ou pelo e-mail com o número do pedido. O valor é devolvido, incluindo o frete.</p>
  <h2>Vela com defeito ou quebrada no transporte</h2><p>Mande uma foto e o número do pedido. A Affage combina a troca ou a devolução do valor.</p>
  <h2>Seus dados</h2><p>Nome, contato e endereço servem para entregar o pedido e falar sobre ele. Os dados do cartão são digitados no Mercado Pago e não passam pela Affage.</p></section>`;
const naoAchei = () => '<section class="miolo estreito"><h1 tabindex="-1">Esta página não existe</h1><p style="margin-top:14px">O endereço pode ter mudado, ou o pedido foi feito em outro aparelho.</p><div class="acoes"><a class="botao" href="#velas">Ver as velas</a></div></section>';

/* ---------- Navegação ---------- */
function rota() {
  const h = location.hash.slice(1);
  if (!h || h === 'inicio') return ['inicio'];
  if (h === 'velas' || colecao(h)) return ['inicio', null, h];
  const m = h.match(/^(vela|pagar|pedido)-(.+)$/);
  if (m && (m[1] !== 'vela' || vela(m[2]))) return [m[1], m[2]];
  return ['sacola', 'finalizar', 'bastidores', 'politicas'].includes(h) ? [h] : ['nada'];
}
function desenhar() {
  const [tela, arg] = rota();
  $('#conteudo').innerHTML = (T[tela] || naoAchei)(arg);
  const n = contar(itensSacola());
  $('#conta').textContent = n; $('.ver-sacola').setAttribute('aria-label', `Sacola, ${plural(n, 'vela', 'velas')}`);
}
// Redesenha sem perder o foco do botão ou campo em uso
function redesenhar() {
  const a = document.activeElement; let sel = '';
  if (a?.id) sel = '#' + CSS.escape(a.id);
  else if (a?.name) sel = `[name="${a.name}"][value="${a.value}"]`;
  else { const d = [...(a?.attributes || [])].find((x) => /^data-(mais|menos|avancar|zerar|exemplo|levar)$/.test(x.name)); if (d) sel = `[${d.name}="${d.value}"]`; }
  desenhar(); if (!sel) return;
  const alvo = $(sel, $('#conteudo')); alvo?.focus({ preventScroll: true });
  if (alvo?.name === 'cep') alvo.setSelectionRange(alvo.value.length, alvo.value.length);
}
function navegar() {
  $('#aviso').classList.remove('on');
  qtdDetalhe = 1; erros = {}; zerando = false; desenhar();
  const ancora = rota()[2];
  if (ancora) document.getElementById(ancora)?.scrollIntoView();
  else { scrollTo({ top: 0, behavior: 'instant' }); $('h1', $('#conteudo'))?.focus({ preventScroll: true }); }
}
const ir = (h) => { if (location.hash === '#' + h) navegar(); else location.hash = h; };

/* ---------- Ações ---------- */
document.addEventListener('click', (ev) => {
  if (ev.target.closest('#pular')) { ev.preventDefault(); $('#conteudo').focus(); return; }
  const link = ev.target.closest('a[href^="#"]');
  if (link && link.getAttribute('href') === location.hash) { ev.preventDefault(); navegar(); return; }
  const b = ev.target.closest('button'); if (!b) return;
  const d = b.dataset, naVela = rota()[0] === 'vela';
  if (d.levar) { const q = Number(d.q) || 1; S.sacola[d.levar] = (S.sacola[d.levar] || 0) + q; avisar(`${vela(d.levar).nome} na sacola.`, ' <a href="#sacola">Ver sacola</a>'); }
  else if (d.mais) { if (naVela) qtdDetalhe++; else S.sacola[d.mais]++; }
  else if (d.menos) { if (naVela) qtdDetalhe = Math.max(1, qtdDetalhe - 1); else if (--S.sacola[d.menos] < 1) delete S.sacola[d.menos]; }
  else if (d.tirar) delete S.sacola[d.tirar];
  else if ('exemplo' in d) { S.cliente = { nome: 'Cliente de Teste', email: 'cliente@exemplo.com', contato: '@cliente.teste', cep: '01000-000', rua: 'Rua de Exemplo, 100', complemento: '', cidade: 'São Paulo', uf: 'SP' }; erros = {}; }
  else if (d.aprovar) { const p = acharPedido(d.aprovar); aprovar(p); guardar(); ir('pedido-' + p.numero); return; }
  else if (d.recusar) acharPedido(d.recusar).recusado = true;
  else if (d.avancar) { const p = acharPedido(d.avancar); p.situacao = proxima(p); avisar(`Pedido ${p.numero}: ${NOMES[p.situacao].toLowerCase()}.`); }
  else if (d.cancelar) { const p = acharPedido(d.cancelar); cancelar(p); avisar(`Pedido ${p.numero} cancelado. O estoque voltou.`); }
  else if ('zerar' in d) { if (zerando) { S = novo(); zerando = false; avisar('Simulação recomeçada.'); } else zerando = true; }
  else return;
  guardar(); redesenhar();
});
document.addEventListener('input', (ev) => {
  const el = ev.target; if (!el.closest('#f-pedido, .frete') || el.type === 'radio') return;
  if (el.name === 'cep') { const n = el.value.replace(/\D/g, '').slice(0, 8); el.value = n.length > 5 ? n.slice(0, 5) + '-' + n.slice(5) : n; }
  if (el.name === 'uf') el.value = el.value.toUpperCase();
  const tinha = fretes().length;
  S.cliente[el.name] = el.value; guardar();
  if (el.name === 'cep' && fretes().length !== tinha) { delete erros.cep; redesenhar(); }
});
document.addEventListener('change', (ev) => {
  const el = ev.target; if (el.type !== 'radio' || !el.closest('#f-pedido')) return;
  S[el.name] = el.value; guardar(); redesenhar();
});
document.addEventListener('submit', (ev) => {
  ev.preventDefault(); if (ev.target.id !== 'f-pedido') return;
  const c = S.cliente, v = (n) => (c[n] || '').trim(); erros = {};
  if (!v('nome')) erros.nome = 'Escreva o nome de quem recebe.';
  if (!/^\S+@\S+\.\S+$/.test(v('email'))) erros.email = 'Confira o e-mail. Ele precisa de @ e domínio.';
  if (!v('contato')) erros.contato = 'Deixe um contato para falar da entrega.';
    if (v('cep').replace(/\D/g, '').length !== 8) erros.cep = 'O CEP tem 8 números.';
  if (!v('rua')) erros.rua = 'Escreva a rua e o número.';
  if (!v('cidade')) erros.cidade = 'Escreva a cidade.';
  if (!/^[A-Z]{2}$/.test(v('uf'))) erros.uf = 'Use a sigla, como SP.';
  const primeiro = Object.keys(erros)[0];
  if (primeiro) { desenhar(); $('#c-' + primeiro).focus(); return; }
  const itens = itensSacola().map((i) => ({ ...i, preco: vela(i.id).preco, encomenda: encomendar(i.id, i.q) }));
  const entrega = fretes().find((x) => x.id === S.entrega) || fretes()[0];
  // Voltou do pagamento e refez o pedido: o que ficou em aberto sai de cena
  S.pedidos = S.pedidos.filter((p) => p.situacao !== 'aguardando');
  const numero = Math.max(1000, ...S.pedidos.map((p) => p.numero)) + 1;
  S.pedidos.push({ numero, data: new Date().toISOString(), itens, entrega: { ...entrega }, total: somar(itens) + entrega.preco, pagamento: S.pagamento, cliente: { ...c }, situacao: 'aguardando', vendas: [] });
  guardar(); ir('pagar-' + numero);
});
addEventListener('hashchange', navegar);
navegar();
}
