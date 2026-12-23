/* Loja Affage, protótipo navegável: a parte do cliente.
   A conta do cliente está em conta.js; a administração simulada, em bastidores.js; os textos e exemplos, em produtos.js.
   Tudo fica no navegador de quem abriu (localStorage). Não fala com o sistema de
   gestão nem com o Mercado Pago. Valores em centavos. */
window.Loja = (() => {
const PRODUTOS = window.AFFAGE_PRODUTOS, COLECOES = window.AFFAGE_COLECOES;
const CHAVE = 'affage-loja-prototipo-v1';
const $ = (s, el = document) => el.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const R = (centavos) => moeda.format(centavos / 100);
const dois = (n) => String(n).padStart(2, '0');
const local = (d) => `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}T${dois(d.getHours())}:${dois(d.getMinutes())}`;
const dataBR = (d) => new Date(d).toLocaleDateString('pt-BR');
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const uteis = (n) => plural(n, 'dia útil', 'dias úteis');
const vela = (id) => PRODUTOS.find((p) => p.id === id);
const colecao = (id) => COLECOES.find((c) => c.id === id);

/* ---------- Estado ---------- */
const dia = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return local(d).slice(0, 10) + 'T00:00'; };
const novo = () => ({ sacola: {}, pedidos: [], estoque: Object.fromEntries(PRODUTOS.map((p) => [p.id, p.estoque])), cliente: {}, entrega: 'pac', pagamento: 'Pix', hoje: '', contas: {}, logado: '', troca: '', ...window.AFFAGE_PADRAO(dia) });
function carregar() {
  try {
    const s = { ...novo(), ...JSON.parse(localStorage.getItem(CHAVE) || '{}') };
    for (const p of PRODUTOS) if (!Number.isFinite(s.estoque[p.id])) s.estoque[p.id] = p.estoque;
    return s;
  } catch { return novo(); }
}
let S = carregar();
let qtdDetalhe = 1, erros = {}, busca = '';
// Devolve false se não couber (foto grande demais, por exemplo)
const guardar = () => { try { localStorage.setItem(CHAVE, JSON.stringify(S)); return true; } catch { return false; } };

/* ---------- Data, preço e promoção ---------- */
const agora = () => (S.hoje ? new Date(S.hoje) : new Date());
const situacao = (x) => {   // vale para promoção e banner
  if (!x.ativo) return 'pausada';
  const t = local(agora());
  if (x.inicio && t < x.inicio) return 'agendada';
  if (x.fim && t >= x.fim) return 'encerrada';
  return 'no ar';
};
const noAr = (x) => situacao(x) === 'no ar';
const kit = (id) => S.kits.find((k) => k.id === id);
// Uma vela ou um kit, no mesmo formato
function item(id) {
  const p = vela(id); if (p) return { ...p, velas: { [id]: 1 }, link: 'vela-' + id };
  const k = kit(id); if (!k) return null;
  const velas = Object.fromEntries(Object.entries(k.velas).filter(([v, q]) => vela(v) && q > 0));
  return { ...k, velas, ehKit: true, link: id, preco: Object.entries(velas).reduce((s, [v, q]) => s + vela(v).preco * q, 0) };
}
const aplicar = (base, tipo, valor) => Math.max(100, tipo === 'pct' ? Math.round(base * (1 - valor / 100)) : tipo === 'reais' ? base - valor : valor);
/* Promoções não se somam: vale o menor preço no ar. Um kit nunca custa mais do que as velas dele separadas. */
function preco(id) {
  const i = item(id), cheio = i.preco; let valor = cheio, promo = null;
  if (i.ehKit) {
    if (i.valor) valor = Math.min(cheio, aplicar(cheio, i.tipo, i.valor));
    valor = Math.min(valor, Object.entries(i.velas).reduce((s, [v, q]) => s + preco(v).valor * q, 0));
  }
  const base = valor;
  for (const p of S.promocoes) {
    const serve = p.alvo === 'item:' + id || (!i.ehKit && (p.alvo === 'todas' || p.alvo === 'colecao:' + i.colecao));
    if (!serve || !noAr(p)) continue;
    const v = aplicar(base, p.tipo, p.valor);
    if (v < valor) { valor = v; promo = p; }
  }
  return { cheio, valor, promo };
}

/* ---------- Estoque e prazo ---------- */
const itensSacola = () => Object.entries(S.sacola).filter(([id]) => item(id)).map(([id, q]) => ({ id, q }));
const contar = (itens) => itens.reduce((n, i) => n + i.q, 0);
const contarVelas = (itens) => itens.reduce((n, i) => n + i.q * Object.values(item(i.id).velas).reduce((a, b) => a + b, 0), 0);
const somar = (itens) => itens.reduce((n, i) => n + i.q * (i.preco ?? preco(i.id).valor), 0);
// Reparte o estoque pela sacola inteira: a mesma vela pode estar sozinha e em um kit
function comFalta(itens) {
  const resta = { ...S.estoque };
  return itens.map((i) => {
    let falta = 0;
    for (const [v, q] of Object.entries(item(i.id).velas)) {
      const tem = Math.max(0, resta[v]), quer = q * i.q;
      falta += Math.max(0, quer - tem); resta[v] = tem - Math.min(tem, quer);
    }
    return { ...i, falta };
  });
}
const FERIADOS = ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25'];   // nacionais de data fixa
function somarUteis(de, n) {
  const d = new Date(de);
  while (n > 0) { d.setDate(d.getDate() + 1); if (d.getDay() % 6 && !FERIADOS.includes(local(d).slice(5, 10))) n--; }
  return d;
}
const preparo = (falta) => (falta ? S.envio.confeccao : 0) + S.envio.postagem;
function disponibilidade(falta, total) {
  const { confeccao, postagem } = S.envio;
  if (!falta) return `Pronta entrega: postada em até ${uteis(postagem)}`;
  return `${falta === total ? 'Por encomenda' : `${plural(falta, 'vela', 'velas')} por encomenda`}: confecção em até ${uteis(confeccao)}, mais ${uteis(postagem)} para postar`;
}
const pacote = (itens) => window.AFFAGE_PACOTE(contarVelas(itens), S.envio);
function fretes(itens = itensSacola()) {
  if (!itens.length) return [];
  const prep = preparo(comFalta(itens).some((i) => i.falta));
  return window.AFFAGE_FRETE(S.cliente.cep, pacote(itens)).map((f) => ({ ...f, prazo: prep + f.dias, previsao: somarUteis(agora(), prep + f.dias).toISOString() }));
}
const chegada = (f) => `Chega até ${dataBR(f.previsao)} (${uteis(f.prazo)})`;
function passoAPasso(falta, dias) {
  const { confeccao, postagem } = S.envio;
  return `${falta ? `confecção em até ${uteis(confeccao)}, ` : ''}postagem em até ${uteis(postagem)} e Correios em até ${uteis(dias)}`;
}

/* ---------- Pedido e vendas, no formato da gestão: uma linha por vela ----------
   preço cheio na coluna de preço; promoção e desconto do kit na coluna de desconto */
function repartir(total, pesos) {
  const soma = pesos.reduce((a, b) => a + b, 0); let resta = total;
  return pesos.map((p, n) => { const v = n === pesos.length - 1 ? resta : Math.round(total * p / soma); resta -= v; return v; });
}
function criarVendas(p) {
  const linhas = p.itens.flatMap((i) => {
    const partes = Object.entries(i.velas || { [i.id]: 1 }).map(([v, q]) => ({ produto: v, q: q * i.q, preco: i.cheios?.[v] ?? i.preco, kit: i.ehKit ? i.nome : '' }));
    const bruto = partes.map((x) => x.q * x.preco);
    const desc = repartir(bruto.reduce((a, b) => a + b, 0) - i.preco * i.q, bruto);
    return partes.map((x, n) => ({ ...x, desconto: desc[n], data: agora().toISOString() }));
  });
  const taxas = repartir(Math.round(p.total * window.AFFAGE_TAXA_EXEMPLO), linhas.map((l) => l.q * l.preco - l.desconto));
  return linhas.map((l, n) => ({ ...l, taxa: taxas[n] }));
}
function aprovar(p) {
  if (p.situacao !== 'aguardando') return;
  const falta = comFalta(p.itens.filter((i) => item(i.id)));
  p.itens.forEach((i) => { i.encomenda = falta.find((f) => f.id === i.id)?.falta || 0; });
  p.vendas = criarVendas(p);
  p.vendas.forEach((v) => { S.estoque[v.produto] -= v.q; });
  const temFalta = p.itens.some((i) => i.encomenda);
  p.previsao = somarUteis(agora(), preparo(temFalta) + p.entrega.dias).toISOString();
  p.passos = passoAPasso(temFalta, p.entrega.dias);
  p.situacao = temFalta ? 'producao' : 'separacao';
  S.sacola = {};
}
const NOMES = { aguardando: 'Aguardando pagamento', producao: 'Em produção', separacao: 'Em separação', despachado: 'Postado nos Correios', entregue: 'Entregue', cancelado: 'Cancelado' };
const caminho = (p) => ['aguardando', ...(p.itens.some((i) => i.encomenda) ? ['producao'] : []), 'separacao', 'despachado', 'entregue'];
const acharPedido = (n) => S.pedidos.find((p) => p.numero === Number(n));
const nomeItem = (i) => i.nome || item(i.id)?.nome || 'Produto retirado';

/* ---------- Pedaços ---------- */
const fonte = (f) => (String(f).startsWith('data:') ? f : `img/${f}.jpg`);
function foto(i, grande) {
  const tam = grande ? '' : ' loading="lazy"';
  if (!i.ehKit) return `<div class="foto"><img src="img/${i.id}.jpg" width="720" height="900"${tam} alt="${esc(i.alt)}"></div>`;
  if (i.foto) return `<div class="foto"><img src="${esc(fonte(i.foto))}" width="720" height="900"${tam} alt="${esc(i.nome)}"></div>`;
  const ids = Object.keys(i.velas).slice(0, 4);
  return `<div class="foto mosaico n${ids.length}">${ids.map((v) => `<img src="img/${v}.jpg" width="720" height="900"${tam} alt="${esc(vela(v).nome)}">`).join('')}</div>`;
}
const mini = (id) => { const i = item(id); return i.ehKit ? (i.foto ? fonte(i.foto) : `img/${Object.keys(i.velas)[0]}.jpg`) : `img/${id}.jpg`; };
function precoHTML(id, comPrazo) {
  const { cheio, valor, promo } = preco(id);
  return `<p class="preco">${valor < cheio ? `<span class="oculto">De </span><s>${R(cheio)}</s> <span class="oculto">por </span><b>${R(valor)}</b>` : R(valor)}</p>${promo && comPrazo ? `<p class="estado">Preço promocional até ${dataBR(new Date(new Date(promo.fim) - 1))}</p>` : ''}`;
}
const composicao = (i) => Object.entries(i.velas).map(([v, q]) => (q > 1 ? `${q} ` : '') + vela(v).nome).join(', ');
function cartao(id) {
  const i = item(id), falta = comFalta([{ id, q: 1 }])[0].falta;
  return `<li class="vela" data-colecao="${i.colecao || 'kits'}">
  <a href="#${i.link}">${foto(i)}<h3>${esc(i.nome)}</h3>${i.ehKit ? `<p class="estado">${esc(composicao(i))}</p>` : i.notas ? `<p class="notas">${esc(i.notas)}</p>` : ''}
  ${precoHTML(id)}<p class="estado">${falta ? 'Por encomenda' : 'Pronta entrega'}</p></a>
  <button class="botao vazado" data-comprar="${id}" aria-label="Comprar ${esc(i.nome)}">Comprar</button></li>`;
}
const grade = (ids) => `<ul class="grade">${ids.map(cartao).join('')}</ul>`;
const seletor = (id, q, nome) => `<span class="qtd" role="group" aria-label="Quantidade de ${esc(nome)}"><button type="button" data-menos="${id}" aria-label="Diminuir">−</button><output>${q}</output><button type="button" data-mais="${id}" aria-label="Aumentar">+</button></span>`;
const contas = (itens, entrega) => `<dl class="contas"><dt>Produtos</dt><dd>${R(somar(itens))}</dd>${entrega ? `<dt>${esc(entrega.nome)}</dt><dd>${R(entrega.preco)}</dd><dt class="soma">Total</dt><dd class="soma">${R(somar(itens) + entrega.preco)}</dd>` : ''}</dl>`;
const kitsNoAr = () => S.kits.filter((k) => k.ativo && Object.keys(item(k.id).velas).length);

/* ---------- Telas ---------- */
const T = {};
function banner(b, n, total) {
  const Tag = n ? 'h2' : 'h1';
  return `<section class="banner ${b.modelo === 'inteira' ? 'inteira' : 'dividido'}" data-cor="${esc(b.cor)}" aria-label="Destaque ${n + 1} de ${total}">
    <img src="${esc(fonte(b.foto))}" alt=""><div><${Tag} class="titulo"${n ? '' : ' tabindex="-1"'}>${esc(b.titulo)}</${Tag}>${b.texto ? `<p>${esc(b.texto)}</p>` : ''}${b.botao ? `<a class="botao" href="#${esc(b.destino)}">${esc(b.botao)}</a>` : ''}</div></section>`;
}
T.inicio = () => {
  const bs = S.banners.filter(noAr), dest = S.destaques.filter(vela), ks = kitsNoAr();
  const promos = PRODUTOS.filter((p) => preco(p.id).promo).map((p) => p.id);
  return `${bs.length ? `<div class="carrossel"><div class="banners" tabindex="${bs.length > 1 ? 0 : -1}" role="group" aria-label="Destaques da loja">${bs.map((b, n) => banner(b, n, bs.length)).join('')}</div>
    ${bs.length > 1 ? `<div class="setas"><button type="button" data-seta="-1" aria-label="Destaque anterior">‹</button><span id="posicao">1 de ${bs.length}</span><button type="button" data-seta="1" aria-label="Próximo destaque">›</button></div>` : ''}</div>`
    : '<div class="miolo" style="padding-bottom:0"><h1 tabindex="-1">Velas aromáticas</h1></div>'}
  ${dest.length ? `<section class="miolo"><div class="cabeca"><h2>Em destaque</h2><a href="#velas">Ver todas as velas</a></div>${grade(dest)}</section>` : ''}
  ${promos.length ? `<section class="promo"><div class="miolo"><div class="cabeca"><h2>Com preço promocional</h2></div>${grade(promos.slice(0, 8))}</div></section>` : ''}
  <section class="colecoes" aria-label="Coleções">${COLECOES.map((c) => { const ps = PRODUTOS.filter((p) => p.colecao === c.id); return `<a href="#${c.id}" data-colecao="${c.id}"><img src="img/${ps[ps.length - 1].id}.jpg" alt="" width="720" height="900" loading="lazy"><div><h2>${c.nome}</h2><p class="fala">${c.frase}</p><p>${plural(ps.length, 'vela', 'velas')}</p></div></a>`; }).join('')}</section>
  ${ks.length ? `<section class="miolo"><div class="cabeca"><h2>Kits</h2><a href="#kits">Ver todos os kits</a></div>${grade(ks.slice(0, 4).map((k) => k.id))}</section>` : ''}`;
};
T.colecao = (id) => {
  const c = colecao(id);
  return `<div class="faixa-colecao" data-colecao="${id}"><div class="miolo"><h1 tabindex="-1">${c.nome}</h1><div><p class="fala">${c.frase}</p><p>${c.texto}</p></div></div></div>
    <section class="miolo">${grade(PRODUTOS.filter((p) => p.colecao === id).map((p) => p.id))}</section>`;
};
T.kits = () => `<section class="miolo"><h1 tabindex="-1">Kits</h1><p class="chamada">Velas que combinam entre si, para presentear ou para ter em casa.</p>
  ${kitsNoAr().length ? grade(kitsNoAr().map((k) => k.id)) : '<p>Nenhum kit por enquanto.</p>'}</section>`;
const semAcento = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function resultado() {
  const q = semAcento(busca).trim();
  const ids = PRODUTOS.filter((p) => semAcento([p.nome, p.notas, colecao(p.colecao).nome].join(' ')).includes(q)).map((p) => p.id);
  return `<p class="mudo" role="status" style="margin-bottom:22px">${ids.length ? plural(ids.length, 'vela', 'velas') : 'Nenhuma vela com esse nome ou aroma. Tente outra palavra.'}</p>${grade(ids)}`;
}
T.velas = () => `<section class="miolo"><h1 tabindex="-1">Todas as velas</h1>
  <label class="busca"><span>Buscar por nome ou aroma</span><input id="busca" type="search" autocomplete="off" value="${esc(busca)}"></label><div id="resultado">${resultado()}</div></section>`;

T.vela = (id) => {
  const i = item(id), c = colecao(i.colecao), un = contarVelas([{ id, q: qtdDetalhe }]);
  const itens = [{ id, q: qtdDetalhe }], falta = comFalta(itens)[0].falta, f = fretes(itens);
  return `<article class="miolo detalhe" data-colecao="${i.colecao || 'kits'}">${foto(i, true)}
    <div>${c ? `<a class="da-colecao" href="#${c.id}">Coleção ${c.nome}</a>` : '<a class="da-colecao" href="#kits">Kits</a>'}<h1 tabindex="-1">${esc(i.nome)}</h1>
      ${i.notas ? `<p class="notas">${esc(i.notas)}</p>` : ''}${i.frase || i.texto ? `<p class="frase">${esc(i.frase || i.texto)}</p>` : ''}
      ${precoHTML(id, true)}
      <div class="acoes">${seletor(id, qtdDetalhe, i.nome)}<button class="botao" data-comprar="${id}" data-q="${qtdDetalhe}">Comprar</button></div>
      <div class="frete"><p><b>${disponibilidade(falta, un)}</b></p><label for="c-cep">Ver o prazo e o frete para o seu CEP</label><input id="c-cep" name="cep" inputmode="numeric" maxlength="9" autocomplete="postal-code" placeholder="CEP" value="${esc(S.cliente.cep)}">${listaFretes(f)}</div>
      <dl class="ficha">${i.ehKit ? `<dt>No kit</dt><dd>${Object.entries(i.velas).map(([v, q]) => `<a href="#vela-${v}">${q > 1 ? q + ' ' : ''}${esc(vela(v).nome)}</a>`).join('<br>')}</dd>` : ''}<dt>Peso líquido</dt><dd>${i.ehKit ? '100 g cada vela' : '100 g'}</dd><dt>Cera</dt><dd>Blend de cera de coco 100% vegetal</dd><dt>Aroma</dt><dd>Essência premium</dd><dt>Ao usar</dt><dd>Não deixe a vela acesa sem alguém por perto. Mantenha longe de crianças, animais e tecidos.</dd></dl>
    </div></article>`;
};
T.kit = (id) => T.vela(id);
const listaFretes = (fs) => (fs.length ? `<dl class="contas">${fs.map((f) => `<dt>${f.nome}<br><span class="mudo pequeno">${chegada(f)}</span></dt><dd>${R(f.preco)}</dd>`).join('')}</dl><p class="mudo pequeno">Frete e prazo dos Correios simulados.</p>` : '');

T.sacola = () => {
  const itens = comFalta(itensSacola());
  if (!itens.length) return `<section class="miolo estreito"><h1 tabindex="-1">Sua sacola</h1><p class="fala" style="margin-top:18px">Nada aqui ainda. Sem pressa.</p><div class="acoes"><a class="botao" href="#velas">Ver as velas</a></div></section>`;
  const f = fretes(itens), temFalta = itens.some((i) => i.falta) && itens.some((i) => !i.falta);
  return `<section class="miolo estreito"><h1 tabindex="-1">Sua sacola</h1>
    <ul class="linhas">${itens.map(({ id, q, falta }) => { const i = item(id), pr = preco(id); return `<li><img src="${esc(mini(id))}" alt="" width="92" height="115">
      <div><h2><a href="#${i.link}">${esc(i.nome)}</a></h2>${i.ehKit ? `<p class="estado">${esc(composicao(i))}</p>` : ''}<p class="estado">${disponibilidade(falta, contarVelas([{ id, q }]))}</p><div class="controle">${seletor(id, q, i.nome)}<button class="texto" data-tirar="${id}" aria-label="Tirar ${esc(i.nome)}">Tirar</button></div></div>
      <p class="valor">${pr.valor < pr.cheio ? `<s>${R(q * pr.cheio)}</s><br>` : ''}${R(q * pr.valor)}</p></li>`; }).join('')}</ul>
    <div style="margin-top:22px">${contas(itens)}</div>
    ${temFalta ? '<p class="nota">O pedido segue completo, quando a última vela por encomenda ficar pronta. Para receber antes as de pronta entrega, faça um pedido separado.</p>' : ''}
    <div class="frete"><label for="c-cep">Calcular o frete dos Correios</label><input id="c-cep" name="cep" inputmode="numeric" maxlength="9" autocomplete="postal-code" placeholder="CEP" value="${esc(S.cliente.cep)}">${listaFretes(f)}</div>
    <div class="acoes"><a class="botao" href="#finalizar">Fechar pedido</a><a href="#velas">Continuar escolhendo</a></div></section>`;
};

const CAMPOS = [['nome', 'Nome completo', '', 'name'], ['email', 'E-mail', 'm', 'email'], ['contato', 'Celular ou @ do Instagram', 'm', 'off']];
const ENDERECO = [['cep', 'CEP', 'p', 'postal-code'], ['rua', 'Rua e número', 'g', 'street-address'], ['complemento', 'Complemento (opcional)', 'p', 'address-line2'], ['cidade', 'Cidade', 'p', 'address-level2'], ['uf', 'Estado', 'p', 'address-level1']];
const desenharCampos = (lista) => `<div class="campos">${lista.map(([n, rotulo, tam, auto]) => `<label class="${tam}"><span>${rotulo}</span><input id="c-${n}" name="${n}" autocomplete="${auto}" value="${esc(S.cliente[n])}"${n === 'email' ? ' type="email"' : ''}${n === 'cep' ? ' inputmode="numeric" maxlength="9"' : ''}${n === 'uf' ? ' maxlength="2"' : ''}${erros[n] ? ` aria-invalid="true" aria-describedby="e-${n}"` : ''}>${erros[n] ? `<small id="e-${n}">${erros[n]}</small>` : ''}</label>`).join('')}</div>`;
const escolha = (grupo, valor, titulo, detalhe, lado, marcado) => `<label class="escolha"><input type="radio" name="${grupo}" value="${valor}"${marcado ? ' checked' : ''}><span>${titulo}<small>${detalhe}</small></span><span>${lado}</span></label>`;

T.finalizar = () => {
  const itens = comFalta(itensSacola()); if (!itens.length) return T.sacola();
  const opcoes = fretes(itens), e = opcoes.find((x) => x.id === S.entrega) || opcoes[0], temFalta = itens.some((i) => i.falta);
  return `<form class="miolo fechar" id="f-pedido" novalidate><div>
      <h1 tabindex="-1">Fechar pedido</h1>
      <p class="nota">Isto é um teste. Use dados inventados. <button type="button" class="texto" data-exemplo>Preencher com um exemplo</button></p>
      ${S.logado ? '' : '<p style="margin-top:22px">Já tem conta? <a href="#entrar" data-depois="finalizar">Entrar</a>. Ou siga sem conta.</p>'}
      <fieldset><legend>Seus dados</legend>${desenharCampos(CAMPOS)}</fieldset>
      <fieldset><legend>Endereço</legend>${desenharCampos(ENDERECO)}</fieldset>
      <fieldset><legend>Entrega pelos Correios</legend>${opcoes.length ? opcoes.map((x) => escolha('entrega', x.id, x.nome, chegada(x), R(x.preco), x.id === e.id)).join('') + `<p class="nota">O prazo soma ${passoAPasso(temFalta, e.dias)}. A data é uma estimativa para pagamento hoje.</p><p class="mudo pequeno" style="margin-top:10px">Frete simulado, só para testar.</p>` : '<p class="mudo">Digite o CEP acima para ver o frete e o prazo.</p>'}</fieldset>
      <fieldset><legend>Pagamento</legend>${escolha('pagamento', 'Pix', 'Pix', 'Código gerado na próxima tela', '', S.pagamento === 'Pix')}${escolha('pagamento', 'Cartão de crédito', 'Cartão de crédito', 'Os dados do cartão são digitados só no Mercado Pago', '', S.pagamento !== 'Pix')}</fieldset>
    </div>
    <aside><h2>Resumo</h2><ul>${itens.map((i) => `<li><span>${i.q} × ${esc(item(i.id).nome)}</span><span>${R(i.q * preco(i.id).valor)}</span></li>`).join('')}</ul>
      ${contas(itens, e)}${e ? `<p class="pequeno" style="margin-top:14px">${chegada(e)}</p>` : ''}<button class="botao" style="width:100%;margin-top:22px">Ir para o pagamento</button>
      <p class="pequeno mudo" style="margin-top:14px">Você pode desistir em até 7 dias depois de receber. <a href="#politicas">Entrega e trocas</a></p></aside></form>`;
};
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
      ${p.situacao === 'cancelado' ? '<p style="margin-top:18px">O valor é devolvido pelo mesmo meio de pagamento.</p>' : `${p.previsao && p.situacao !== 'aguardando' ? `<p class="nota"><b>Previsão de entrega: até ${dataBR(p.previsao)}.</b><br>O prazo soma ${esc(p.passos)}.</p>` : ''}<ol class="passos">${c.map((s, i) => `<li class="${i <= aqui && p.situacao !== 'aguardando' ? 'feito' : ''}"${i === aqui ? ' aria-current="step"' : ''}>${s === 'aguardando' ? (aqui > 0 ? 'Pagamento aprovado' : NOMES[s]) : NOMES[s]}</li>`).join('')}</ol>`}
      <div class="acoes">${p.situacao === 'aguardando' ? `<a class="botao" href="#pagar-${n}">Ir para o pagamento</a>` : '<a class="botao" href="#bastidores">Ver o que mudou na gestão</a>'}<a href="#velas">Voltar às velas</a></div>${p.conta || S.logado ? '' : '<p style="margin-top:20px"><a href="#criar-conta">Criar conta</a> para acompanhar os próximos pedidos em um só lugar.</p>'}</div>
    <aside><h2>Seu pedido</h2><ul>${p.itens.map((i) => `<li><span>${i.q} × ${esc(nomeItem(i))}</span><span>${R(i.q * i.preco)}</span></li>`).join('')}</ul>${contas(p.itens, p.entrega)}
      <p class="pequeno" style="margin-top:18px">${esc(p.cliente.nome)}<br>${esc(p.cliente.rua)}${p.cliente.complemento ? ', ' + esc(p.cliente.complemento) : ''}<br>${esc(p.cliente.cidade)}, ${esc(p.cliente.uf)}, ${esc(p.cliente.cep)}</p></aside></section>`;
};
T.politicas = () => `<section class="miolo estreito lei"><h1 tabindex="-1">Entrega e trocas</h1>
  <p class="nota">Texto de partida, para você revisar antes de a loja abrir.</p>
  <h2>Prazo de entrega</h2><p>O prazo começa na confirmação do pagamento. Velas à pronta entrega são postadas em até ${uteis(S.envio.postagem)}. Velas por encomenda são feitas em até ${uteis(S.envio.confeccao)} e postadas em até ${uteis(S.envio.postagem)} depois de prontas. A esse tempo se soma o prazo dos Correios.</p><p>O frete e a data prevista aparecem na sacola, com o CEP, antes de qualquer pagamento. O código de rastreio é enviado quando o pedido é postado.</p><p>Quando o pedido junta velas prontas e por encomenda, ele segue completo, de uma vez.</p>
  <h2>Desistência</h2><p>Você pode desistir da compra em até 7 dias depois de receber, sem precisar explicar. Escreva pelo Instagram ou pelo e-mail com o número do pedido. O valor é devolvido, incluindo o frete.</p>
  <h2>Vela com defeito ou quebrada no transporte</h2><p>Mande uma foto e o número do pedido. A Affage combina a troca ou a devolução do valor.</p>
  <h2>Seus dados</h2><p>Nome, contato e endereço servem para entregar o pedido e falar sobre ele. Os dados do cartão são digitados no Mercado Pago e não passam pela Affage.</p></section>`;
const naoAchei = () => '<section class="miolo estreito"><h1 tabindex="-1">Esta página não existe</h1><p style="margin-top:14px">O endereço pode ter mudado, ou o pedido foi feito em outro aparelho.</p><div class="acoes"><a class="botao" href="#velas">Ver as velas</a></div></section>';

/* ---------- Navegação ---------- */
function rota() {
  const h = location.hash.slice(1);
  if (!h || h === 'inicio') return ['inicio'];
  if (colecao(h)) return ['colecao', h];
  if (kit(h)) return ['kit', h];
  const m = h.match(/^(vela|pagar|pedido|bastidores)-(.+)$/);
  if (m && (m[1] !== 'vela' || vela(m[2]))) return [m[1], m[2]];
  return ['velas', 'kits', 'sacola', 'finalizar', 'bastidores', 'politicas', 'entrar', 'criar-conta', 'recuperar-senha', 'nova-senha', 'conta'].includes(h) ? [h] : ['nada'];
}
function desenhar() {
  const [tela, arg] = rota(), velho = $('.banners')?.scrollLeft || 0;
  $('#conteudo').innerHTML = (T[tela] || naoAchei)(arg);
  const trilho = $('.banners'); if (trilho) { trilho.scrollLeft = velho; trilho.addEventListener('scroll', posicao, { passive: true }); posicao(); }
  const n = contar(itensSacola());
  $('#conta').textContent = n; $('.ver-sacola').setAttribute('aria-label', `Sacola, ${plural(n, 'item', 'itens')}`);
  const quem = S.contas[S.logado], c = $('.ver-conta');
  c.textContent = quem ? 'Minha conta' : 'Entrar'; c.hash = quem ? 'conta' : 'entrar';
  $('#tira').textContent = S.hoje ? `Protótipo: vendo a loja em ${dataBR(S.hoje)}.` : 'Protótipo: nenhum pagamento é real.';
  const aqui = tela === 'vela' ? vela(arg).colecao : tela === 'kit' ? 'kits' : location.hash.slice(1);
  document.querySelectorAll('.topo nav a').forEach((a) => (a.hash === '#' + aqui ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  if (tela === 'velas' || tela === 'colecao' || tela === 'vela') $('#abrir-velas').setAttribute('aria-current', 'true'); else $('#abrir-velas').removeAttribute('aria-current');
}
// Menu "Velas": abre e fecha a lista de coleções
function menuVelas(abrir) { $('#lista-velas').hidden = !abrir; $('#abrir-velas').setAttribute('aria-expanded', String(abrir)); }
function posicao() {
  const t = $('.banners'), p = $('#posicao'); if (!t || !p) return;
  p.textContent = `${Math.round(t.scrollLeft / t.clientWidth) + 1} de ${t.children.length}`;
}
// Redesenha sem perder o foco do botão ou campo em uso
function redesenhar() {
  const a = document.activeElement; let sel = '';
  if (a?.id) sel = '#' + CSS.escape(a.id);
  else if (a?.name && a.type === 'radio') sel = `[name="${a.name}"][value="${a.value}"]`;
  else { const d = [...(a?.attributes || [])].find((x) => /^data-(?!q$)/.test(x.name)); if (d) sel = `[${d.name}="${CSS.escape(d.value)}"]`; }
  desenhar(); if (!sel) return;
  const alvo = $(sel, $('#conteudo')); alvo?.focus({ preventScroll: true });
  if (alvo?.name === 'cep') alvo.setSelectionRange(alvo.value.length, alvo.value.length);
}
const aoNavegar = [];
function navegar() {
  $('#aviso').classList.remove('on'); menuVelas(false);
  qtdDetalhe = 1; erros = {}; aoNavegar.forEach((f) => f()); desenhar();
  scrollTo({ top: 0, behavior: 'instant' }); $('h1', $('#conteudo'))?.focus({ preventScroll: true });
}
const ir = (h) => { if (location.hash === '#' + h) navegar(); else location.hash = h; };
let relogioAviso;
function avisar(msg, link = '') {
  const a = $('#aviso'); a.innerHTML = esc(msg) + link; a.classList.add('on');
  clearTimeout(relogioAviso); relogioAviso = setTimeout(() => a.classList.remove('on'), 4000);
}

/* ---------- Ações ---------- */
document.addEventListener('click', (ev) => {
  if (ev.target.closest('#abrir-velas')) { menuVelas($('#lista-velas').hidden); return; }
  if (!ev.target.closest('.menu')) menuVelas(false);
  if (ev.target.closest('#pular')) { ev.preventDefault(); $('#conteudo').focus(); return; }
  const link = ev.target.closest('a[href^="#"]');
  if (link && link.getAttribute('href') === location.hash) { ev.preventDefault(); navegar(); return; }
  const b = ev.target.closest('button'); if (!b) return;
  const d = b.dataset, detalhe = ['vela', 'kit'].includes(rota()[0]);
  if (d.comprar) { S.sacola[d.comprar] = (S.sacola[d.comprar] || 0) + (Number(d.q) || 1); avisar(`${item(d.comprar).nome} na sacola.`, ' <a href="#sacola">Ver sacola</a>'); }
  else if (d.mais) { if (detalhe) qtdDetalhe = Math.min(20, qtdDetalhe + 1); else S.sacola[d.mais]++; }
  else if (d.menos) { if (detalhe) qtdDetalhe = Math.max(1, qtdDetalhe - 1); else if (--S.sacola[d.menos] < 1) delete S.sacola[d.menos]; }
  else if (d.tirar) delete S.sacola[d.tirar];
  else if (d.seta) { const t = $('.banners'); t.scrollTo({ left: (Math.round(t.scrollLeft / t.clientWidth) + Number(d.seta) + t.children.length) % t.children.length * t.clientWidth, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'instant' : 'smooth' }); return; }
  else if ('exemplo' in d) { S.cliente = { nome: S.contas[S.logado]?.nome || 'Cliente de Teste', email: S.logado || 'cliente@exemplo.com', contato: '@cliente.teste', cep: '01000-000', rua: 'Rua de Exemplo, 100', complemento: '', cidade: 'São Paulo', uf: 'SP' }; erros = {}; }
  else if (d.aprovar) { const p = acharPedido(d.aprovar); aprovar(p); guardar(); ir('pedido-' + p.numero); return; }
  else if (d.recusar) acharPedido(d.recusar).recusado = true;
  else return;
  guardar(); redesenhar();
});
document.addEventListener('input', (ev) => {
  const el = ev.target;
  if (el.id === 'busca') { busca = el.value; $('#resultado').innerHTML = resultado(); return; }
  if (!el.closest('#f-pedido, .frete') || el.type === 'radio') return;
  if (el.name === 'cep') { const n = el.value.replace(/\D/g, '').slice(0, 8); el.value = n.length > 5 ? n.slice(0, 5) + '-' + n.slice(5) : n; }
  if (el.name === 'uf') el.value = el.value.toUpperCase();
  const cheio = (c) => String(c || '').replace(/\D/g, '').length === 8, tinha = cheio(S.cliente.cep);
  S.cliente[el.name] = el.value; guardar();
  if (el.name === 'cep' && (cheio(el.value) || tinha)) { delete erros.cep; redesenhar(); }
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
  // O pedido guarda preço, composição do kit e pacote do momento: mudar depois não o altera
  const itens = comFalta(itensSacola()).map(({ id, q, falta }) => { const i = item(id); return { id, q, nome: i.nome, ehKit: !!i.ehKit, preco: preco(id).valor, velas: i.velas, cheios: Object.fromEntries(Object.keys(i.velas).map((x) => [x, vela(x).preco])), encomenda: falta }; });
  const entrega = fretes().find((x) => x.id === S.entrega) || fretes()[0];
  // Voltou do pagamento e refez o pedido: o que ficou em aberto sai de cena
  S.pedidos = S.pedidos.filter((p) => p.situacao !== 'aguardando');
  const numero = Math.max(1000, ...S.pedidos.map((p) => p.numero)) + 1;
  S.pedidos.push({ numero, data: agora().toISOString(), itens, entrega, pacote: pacote(itensSacola()), total: somar(itens) + entrega.preco, pagamento: S.pagamento, cliente: { ...c }, conta: S.logado, situacao: 'aguardando', vendas: [] });
  if (S.contas[S.logado]) S.contas[S.logado].entrega = { contato: c.contato, cep: c.cep, rua: c.rua, complemento: c.complemento, cidade: c.cidade, uf: c.uf };
  guardar(); ir('pagar-' + numero);
});
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape' && !$('#lista-velas').hidden) { menuVelas(false); $('#abrir-velas').focus(); }
});
document.addEventListener('focusin', (ev) => { if (!ev.target.closest('.menu')) menuVelas(false); });
addEventListener('hashchange', navegar);
// Promoção ou banner que começa ou termina com a página aberta entra sozinho
const retrato = () => JSON.stringify([S.promocoes.map(situacao), S.banners.map(situacao)]);
let ultimo = retrato();
setInterval(() => { const r = retrato(); if (r !== ultimo) { ultimo = r; if (rota()[0] !== 'bastidores') redesenhar(); } }, 20000);

return { get S() { return S; }, recomecar() { S = novo(); guardar(); }, T, $, esc, R, local, dataBR, plural, uteis, vela, colecao, kit, item, preco, situacao, agora, contar, NOMES, caminho, acharPedido, nomeItem, fonte, foto, composicao, guardar, desenhar, redesenhar, navegar, aoNavegar, avisar, aplicar, PRODUTOS, COLECOES };
})();
