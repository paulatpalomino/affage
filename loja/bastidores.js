/* Bastidores: a administração simulada. Pedidos, promoções, kits, banners, destaques e envio.
   Na loja real estas telas ficam no sistema de gestão, com o mesmo login. */
{
const L = window.Loja, { $, esc, R, local, dataBR, plural, vela, item, preco, situacao, T, PRODUTOS, COLECOES } = L;
let edita = null, apagando = '', zerando = false, erro = '', fotoNova = null;
const limpar = () => { edita = null; apagando = ''; zerando = false; erro = ''; fotoNova = null; };
L.aoNavegar.push(limpar);

const ABAS = [['', 'Pedidos'], ['promocoes', 'Promoções'], ['kits', 'Kits'], ['banners', 'Banners'], ['destaques', 'Destaques'], ['envio', 'Prazos e envio']];
const quando = (s) => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}, ${s.slice(11, 13)}h${s.slice(14, 16)}` : '');
const numero = (t) => Number(String(t).trim().replace(/[R$\s]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
const virgula = (c) => (c / 100).toFixed(2).replace('.', ',');
const op = (v, nome, atual) => `<option value="${esc(v)}"${v === atual ? ' selected' : ''}>${esc(nome)}</option>`;
const entrada = (rotulo, nome, valor, tam = 'm', extra = '') => `<label class="${tam}"><span>${rotulo}</span><input id="a-${nome}" name="${nome}" value="${esc(valor)}" ${extra}></label>`;
const lista = (rotulo, nome, opcoes, tam = 'm') => `<label class="${tam}"><span>${rotulo}</span><select id="a-${nome}" name="${nome}">${opcoes}</select></label>`;
const selo = (x) => `<span class="selo" data-s="${situacao(x)}">${situacao(x)}</span>`;
const periodo = (x) => (x.inicio || x.fim ? `${x.inicio ? `De ${quando(x.inicio)}` : 'Desde já'}${x.fim ? ` até ${quando(x.fim)}` : ', sem data para sair'}` : 'Sempre');
const botoes = (tipo, x) => `<div class="acoes"><button class="botao vazado" data-editar="${tipo}:${x.id}">Editar</button><button class="texto" data-ligar="${tipo}:${x.id}">${x.ativo ? 'Pausar' : 'Ativar'}</button><button class="texto" data-apagar="${tipo}:${x.id}">${apagando === `${tipo}:${x.id}` ? 'Confirmar exclusão' : 'Excluir'}</button></div>`;
const fim = `<div class="acoes"><button class="botao">Salvar</button><button type="button" class="texto" data-cancelar-edicao>Cancelar</button></div>`;
const mostraErro = () => `<p class="falta" id="a-erro" role="alert">${esc(erro)}</p>`;
const novoBotao = (tipo, texto) => (edita ? '' : `<div class="acoes"><button class="botao" data-editar="${tipo}:novo">${texto}</button></div>`);
const fotos = (atual, vazio) => (vazio ? op('', vazio, atual) : '') + Object.entries(window.AFFAGE_FOTOS).map(([v, n]) => op(v, n, atual)).join('') + PRODUTOS.map((p) => op(p.id, p.nome, atual)).join('') + (String(atual).startsWith('data:') ? op(atual, 'Foto enviada por você', atual) : '');
const campoFoto = (atual, vazio) => `${lista('Foto', 'foto', fotos(atual, vazio))}<label class="m"><span>Ou envie uma foto</span><input id="a-arquivo" type="file" accept="image/*"></label>`;

const A = {};
/* ---------- Pedidos ---------- */
A[''] = () => {
  const S = L.S, vendas = S.pedidos.flatMap((p) => (p.vendas || []).map((v) => ({ desconto: 0, kit: '', ...v, p })));
  const pagos = S.pedidos.filter((p) => p.vendas?.length);
  const soma = (f) => vendas.reduce((s, v) => s + f(v), 0), fretes = pagos.reduce((s, p) => s + p.entrega.preco, 0);
  const proximo = { separacao: 'Produção terminada', despachado: 'Marcar como postado', entregue: 'Marcar como entregue' };
  return `<dl class="numeros"><div><dt>Pedidos pagos</dt><dd>${pagos.length}</dd></div><div><dt>Velas vendidas</dt><dd>${L.contar(vendas)}</dd></div><div><dt>Descontos</dt><dd>${R(soma((v) => v.desconto))}</dd></div><div><dt>Recebido pelas velas</dt><dd>${R(soma((v) => v.q * v.preco - v.desconto - v.taxa))}</dd></div></dl>
    <section class="bloco"><h2>Pedidos</h2>${S.pedidos.length ? S.pedidos.slice().reverse().map((p) => { const c = L.caminho(p), prox = !['aguardando', 'cancelado'].includes(p.situacao) && c[c.indexOf(p.situacao) + 1]; return `<article class="cartao-adm"><div><h3>Pedido ${p.numero}: ${L.NOMES[p.situacao].toLowerCase()}</h3><p>${esc(p.cliente.nome)}: ${p.itens.map((i) => `${i.q} ${esc(L.nomeItem(i))}${i.encomenda ? ` (${plural(i.encomenda, 'vela', 'velas')} por encomenda)` : ''}`).join(', ')}</p><p class="mudo">${esc(p.entrega.nome)}, ${p.pagamento}${p.previsao ? `. Entrega prevista até ${dataBR(p.previsao)}` : ''}</p>${p.pacote ? `<p class="mudo">Pacote estimado: ${(p.pacote.peso / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} kg, ${p.pacote.caixa.c} × ${p.pacote.caixa.l} × ${p.pacote.caixa.a} cm${p.pacote.volumes > 1 ? `, ${p.pacote.volumes} volumes` : ''}</p>` : ''}</div><p>${R(p.total)}</p>
      <div class="acoes">${prox ? `<button class="botao" data-avancar="${p.numero}">${proximo[prox]}</button>` : ''}<a href="#pedido-${p.numero}">Ver como cliente</a>${p.situacao === 'cancelado' ? '' : `<button class="texto" data-cancelar="${p.numero}">${p.vendas?.length ? 'Cancelar e devolver o valor' : 'Cancelar'}</button>`}</div></article>`; }).join('')
      : '<p>Nenhum pedido ainda. Faça uma compra de teste e volte aqui.</p><div class="acoes"><a class="botao" href="#velas">Fazer uma compra de teste</a></div>'}</section>
    ${vendas.length ? `<section class="bloco"><h2>O que entra em Vendas</h2><p>Uma linha por vela, com o canal Loja. O kit é aberto em velas, e o desconto dele é repartido entre elas. O custo e o lucro o sistema de gestão já calcula sozinho.${fretes ? ` O frete cobrado (${R(fretes)}) fica separado, porque é repassado aos Correios.` : ''} A taxa de ${window.AFFAGE_TAXA_EXEMPLO * 100}% é um exemplo.</p>
      <div class="rolar"><table class="stack"><thead><tr><th>Produto</th><th class="d">Qtd.</th><th class="d">Preço</th><th class="d">Desconto</th><th class="d">Taxa</th><th class="d">Recebido</th><th>Pagamento</th></tr></thead><tbody>${vendas.map((v) => `<tr><td data-l="Produto"><span>${esc(vela(v.produto)?.nome)}${v.kit ? `<br><small class="mudo">${esc(v.kit)}</small>` : ''}</span></td><td data-l="Qtd." class="d">${v.q}</td><td data-l="Preço" class="d">${R(v.preco)}</td><td data-l="Desconto" class="d">${v.desconto ? R(v.desconto) : '–'}</td><td data-l="Taxa" class="d">${R(v.taxa)}</td><td data-l="Recebido" class="d">${R(v.q * v.preco - v.desconto - v.taxa)}</td><td data-l="Pagamento">${v.p.pagamento}</td></tr>`).join('')}</tbody></table></div></section>` : ''}
    <section class="bloco"><h2>Estoque</h2><p>Vela sem estoque continua à venda por encomenda. O número negativo é o que falta produzir. O kit não tem estoque próprio: usa o das velas dele.</p>
      <div class="rolar"><table><thead><tr><th>Vela</th><th class="d">Antes</th><th class="d">Agora</th></tr></thead><tbody>${PRODUTOS.map((p) => { const n = S.estoque[p.id]; return `<tr><td>${esc(p.nome)}</td><td class="d">${p.estoque}</td><td class="d">${n < 0 ? `<span class="falta">${n} (produzir ${-n})</span>` : n}</td></tr>`; }).join('')}</tbody></table></div></section>
    <div class="acoes"><button class="botao vazado" data-zerar>${zerando ? 'Confirmar: apagar tudo o que testei' : 'Recomeçar a simulação'}</button></div>`;
};

/* ---------- Promoções ---------- */
const nomeAlvo = (a) => (a === 'todas' ? 'Todas as velas' : a.startsWith('colecao:') ? `Coleção ${L.colecao(a.slice(8))?.nome}` : item(a.slice(5))?.nome || 'Produto retirado');
A.promocoes = () => {
  const S = L.S, p = edita && (S.promocoes.find((x) => x.id === edita.id) || { nome: '', alvo: 'todas', tipo: 'pct', valor: 10, inicio: '', fim: '' });
  return `<section class="bloco"><h2>Promoções</h2><p>O preço muda sozinho no início e volta ao normal no fim. Promoções não se somam: se houver duas no ar, vale o menor preço.</p>${novoBotao('promocoes', 'Criar promoção')}
    ${p ? `<form class="form-adm" id="f-promocoes" novalidate><h3>${edita.id === 'novo' ? 'Nova promoção' : 'Editar promoção'}</h3><div class="campos">
      ${entrada('Nome, só para você', 'nome', p.nome, '')}
      ${lista('Vale para', 'alvo', op('todas', 'Todas as velas', p.alvo) + `<optgroup label="Coleções">${COLECOES.map((c) => op('colecao:' + c.id, c.nome, p.alvo)).join('')}</optgroup><optgroup label="Uma vela">${PRODUTOS.map((x) => op('item:' + x.id, x.nome, p.alvo)).join('')}</optgroup><optgroup label="Um kit">${S.kits.map((x) => op('item:' + x.id, x.nome, p.alvo)).join('')}</optgroup>`, '')}
      ${lista('Tipo', 'tipo', op('pct', 'Desconto em %', p.tipo) + op('preco', 'Preço final em R$', p.tipo))}
      ${entrada('Valor', 'valor', p.tipo === 'pct' ? p.valor : virgula(p.valor), 'm', 'inputmode="decimal"')}
      ${entrada('Começa em', 'inicio', p.inicio, 'm', 'type="datetime-local"')}${entrada('Termina em', 'fim', p.fim, 'm', 'type="datetime-local"')}</div>${mostraErro()}${fim}</form>` : ''}
    ${S.promocoes.length ? S.promocoes.map((x) => `<article class="cartao-adm"><div><h3>${esc(x.nome)}</h3><p>${esc(nomeAlvo(x.alvo))}, ${x.tipo === 'pct' ? `${x.valor}% de desconto` : `por ${R(x.valor)}`}</p><p class="mudo">${periodo(x)}</p></div>${selo(x)}${botoes('promocoes', x)}</article>`).join('') : '<p>Nenhuma promoção criada.</p>'}</section>`;
};

/* ---------- Kits ---------- */
const lerKit = (f) => { const d = new FormData(f), velas = {}; PRODUTOS.forEach((p) => { const q = Math.floor(numero(d.get('q:' + p.id))) || 0; if (q > 0) velas[p.id] = q; }); return { velas, tipo: d.get('tipo'), valor: d.get('tipo') === 'pct' ? numero(d.get('valor')) || 0 : Math.round((numero(d.get('valor')) || 0) * 100) }; };
function contaKit({ velas, tipo, valor }) {
  const cheio = Object.entries(velas).reduce((s, [v, q]) => s + vela(v).preco * q, 0), n = Object.values(velas).reduce((a, b) => a + b, 0);
  if (!n) return 'Escolha as velas para ver o preço.';
  const v = valor ? Math.min(cheio, L.aplicar(cheio, tipo, valor)) : cheio;
  return `${plural(n, 'vela', 'velas')}. Separadas: ${R(cheio)}. <b>No kit: ${R(v)}</b>`;
}
A.kits = () => {
  const S = L.S, k = edita && (S.kits.find((x) => x.id === edita.id) || { nome: '', texto: '', velas: {}, tipo: 'pct', valor: 0, foto: '' });
  return `<section class="bloco"><h2>Kits</h2><p>Escolha as velas e, se quiser, um desconto. O estoque e o prazo vêm das velas do kit.</p>${novoBotao('kits', 'Criar kit')}
    ${k ? `<form class="form-adm" id="f-kits" novalidate><h3>${edita.id === 'novo' ? 'Novo kit' : 'Editar kit'}</h3><div class="campos">${entrada('Nome do kit', 'nome', k.nome, '')}${entrada('Descrição curta', 'texto', k.texto, '')}</div>
      <fieldset class="quantas"><legend>Quantas de cada vela</legend>${PRODUTOS.map((p) => `<label><input name="q:${p.id}" type="number" min="0" max="12" value="${k.velas[p.id] || 0}"><span>${esc(p.nome)}</span></label>`).join('')}</fieldset>
      <div class="campos">${lista('Desconto', 'tipo', op('pct', 'Em %', k.tipo) + op('reais', 'Em R$', k.tipo))}${entrada('Valor do desconto (0 = sem desconto)', 'valor', k.tipo === 'pct' ? k.valor : virgula(k.valor), 'm', 'inputmode="decimal"')}${campoFoto(k.foto, 'Montar com as fotos das velas')}</div>
      <p class="nota" id="conta-kit" aria-live="polite">${contaKit(k)}</p>${mostraErro()}${fim}</form>` : ''}
    ${S.kits.length ? S.kits.map((x) => { const i = item(x.id), pr = preco(x.id); return `<article class="cartao-adm com-foto">${L.foto(i)}<div><h3>${esc(x.nome)}</h3><p>${esc(L.composicao(i))}</p><p class="mudo">${pr.valor < pr.cheio ? `De ${R(pr.cheio)} por ${R(pr.valor)}` : R(pr.valor)}</p></div>${selo(x)}${botoes('kits', x)}</article>`; }).join('') : '<p>Nenhum kit criado.</p>'}</section>`;
};

/* ---------- Banners ---------- */
const CORES = { cafe: 'Café escuro', areia: 'Areia', 'memorias-afetivas': 'Vinho (Memórias Afetivas)', 'janela-aberta': 'Verde (Janela Aberta)', sensacoes: 'Terra (Sensações)' };
const destinos = (a) => op('velas', 'Todas as velas', a) + op('kits', 'Página de kits', a) + `<optgroup label="Coleções">${COLECOES.map((c) => op(c.id, c.nome, a)).join('')}</optgroup><optgroup label="Kits">${L.S.kits.map((k) => op(k.id, k.nome, a)).join('')}</optgroup><optgroup label="Velas">${PRODUTOS.map((p) => op('vela-' + p.id, p.nome, a)).join('')}</optgroup>`;
A.banners = () => {
  const S = L.S, b = edita && (S.banners.find((x) => x.id === edita.id) || { modelo: 'dividido', titulo: '', texto: '', botao: 'Ver as velas', destino: 'velas', foto: 'trio', cor: 'cafe', inicio: '', fim: '' });
  return `<section class="bloco"><h2>Banners da página inicial</h2><p>Aparecem no topo, nesta ordem. As datas são opcionais: sem elas, o banner fica sempre no ar.</p>${novoBotao('banners', 'Criar banner')}
    ${b ? `<form class="form-adm" id="f-banners" novalidate><h3>${edita.id === 'novo' ? 'Novo banner' : 'Editar banner'}</h3><div class="campos">
      ${entrada('Título', 'titulo', b.titulo, '', 'maxlength="70"')}${entrada('Texto (opcional)', 'texto', b.texto, '', 'maxlength="140"')}${entrada('Texto do botão', 'botao', b.botao, 'm', 'maxlength="28"')}${lista('O botão leva para', 'destino', destinos(b.destino))}
      ${campoFoto(b.foto)}${b.modelo === 'inteira' ? '' : lista('Cor do fundo', 'cor', Object.entries(CORES).map(([v, n]) => op(v, n, b.cor)).join(''), '')}
      ${entrada('Começa em (opcional)', 'inicio', b.inicio, 'm', 'type="datetime-local"')}${entrada('Termina em (opcional)', 'fim', b.fim, 'm', 'type="datetime-local"')}</div>${mostraErro()}${fim}</form>` : ''}
    ${S.banners.length ? S.banners.map((x, n) => `<article class="cartao-adm com-foto"><div class="foto"><img src="${esc(L.fonte(x.foto))}" alt=""></div><div><h3>${esc(x.titulo)}</h3><p>${esc(x.texto)}</p><p class="mudo">${periodo(x)}</p></div>${selo(x)}${botoes('banners', x).replace('</div>', n ? `<button class="texto" data-subir="${x.id}">Mover para cima</button></div>` : '</div>')}</article>`).join('') : '<p>Nenhum banner. A página inicial começa pelos destaques.</p>'}</section>`;
};

/* ---------- Destaques ---------- */
A.destaques = () => `<section class="bloco"><h2>Velas em destaque</h2><p>As marcadas aparecem na página inicial, logo depois dos banners. Quatro ou oito preenchem bem a linha.</p>
  <fieldset class="marcar"><legend class="oculto">Velas em destaque</legend>${PRODUTOS.map((p) => `<label><input type="checkbox" id="d-${p.id}" data-destaque="${p.id}"${L.S.destaques.includes(p.id) ? ' checked' : ''}><img src="img/${p.id}.jpg" alt="" width="48" height="60" loading="lazy"><span>${esc(p.nome)}</span></label>`).join('')}</fieldset></section>`;

/* ---------- Prazos e envio ---------- */
A.envio = () => { const e = L.S.envio; return `<section class="bloco"><h2>Prazos e envio</h2><p>O prazo que o cliente vê soma confecção (só por encomenda), postagem e Correios, em dias úteis.</p>
  <form class="form-adm" id="f-envio" novalidate><div class="campos">${entrada('Confecção por encomenda (dias úteis)', 'confeccao', e.confeccao, 'm', 'inputmode="numeric"')}${entrada('Postagem depois de pronta (dias úteis)', 'postagem', e.postagem, 'm', 'inputmode="numeric"')}${entrada('Peso da vela com pote e caixa (g)', 'pesoVela', e.pesoVela, 'm', 'inputmode="numeric"')}</div>
  <h3 style="margin-top:30px">Embalagem de envio</h3><p class="nota">Medidas e pesos supostos, até você escolher as caixas. Eles partem da caixa atual da vela, de 7,9 × 7,9 × 6,3 cm, com folga para proteção.</p>
  <div class="rolar"><table class="medidas"><thead><tr><th>Até quantas velas</th><th>Peso vazia (g)</th><th>Compr. (cm)</th><th>Larg. (cm)</th><th>Alt. (cm)</th></tr></thead><tbody>${e.caixas.map((c, n) => `<tr>${[['velas', 'Velas'], ['peso', 'Peso'], ['c', 'Comprimento'], ['l', 'Largura'], ['a', 'Altura']].map(([k, r]) => `<td><input name="${k}:${n}" value="${c[k]}" inputmode="numeric" aria-label="${r}, caixa ${n + 1}"></td>`).join('')}</tr>`).join('')}</tbody></table></div>${mostraErro()}<div class="acoes"><button class="botao">Salvar</button></div></form></section>`; };

T.bastidores = (aba = '') => {
  if (!A[aba]) aba = '';
  return `<div class="bastidores"><section class="miolo"><h1 tabindex="-1">Bastidores</h1><p class="chamada">Na loja real, só quem administra vê esta parte. O que você mudar aqui vale na loja de teste, neste navegador.</p>
    <nav class="abas" aria-label="Bastidores">${ABAS.map(([h, n]) => `<a href="#bastidores${h ? '-' + h : ''}"${h === aba ? ' aria-current="page"' : ''}>${n}</a>`).join('')}</nav>
    <div class="viagem"><label for="hoje">Ver a loja em outra data</label><input id="hoje" type="datetime-local" value="${esc(L.S.hoje)}">${L.S.hoje ? '<button class="texto" data-hoje>Voltar para agora</button>' : '<span class="mudo pequeno">Serve para testar o que está agendado.</span>'}</div>
    ${A[aba]()}</section></div>`;
};

/* ---------- Ações ---------- */
const achar = (ref) => { const [t, id] = ref.split(':'); return L.S[t].find((x) => x.id === id); };
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('.bastidores button'); if (!b) return;
  const d = b.dataset, S = L.S;
  if (d.editar) { const [tipo, id] = d.editar.split(':'); limpar(); edita = { tipo, id }; L.desenhar(); $(`#f-${tipo}`).scrollIntoView({ block: 'center' }); $(`#f-${tipo} input`).focus({ preventScroll: true }); return; }
  if ('cancelarEdicao' in d) limpar();
  else if (d.ligar) { const x = achar(d.ligar); x.ativo = !x.ativo; }
  else if (d.apagar) { if (apagando === d.apagar) { const [t, id] = d.apagar.split(':'); S[t] = S[t].filter((x) => x.id !== id); if (t === 'kits') delete S.sacola[id]; limpar(); L.avisar('Excluído.'); } else apagando = d.apagar; }
  else if (d.subir) { const n = S.banners.findIndex((x) => x.id === d.subir); S.banners.splice(n - 1, 0, ...S.banners.splice(n, 1)); }
  else if ('hoje' in d) S.hoje = '';
  else if (d.avancar) { const p = L.acharPedido(d.avancar), c = L.caminho(p); p.situacao = c[c.indexOf(p.situacao) + 1]; L.avisar(`Pedido ${p.numero}: ${L.NOMES[p.situacao].toLowerCase()}.`); }
  else if (d.cancelar) { const p = L.acharPedido(d.cancelar), pago = p.vendas?.length; (p.vendas || []).forEach((v) => { S.estoque[v.produto] += v.q; }); p.vendas = []; p.situacao = 'cancelado'; L.avisar(`Pedido ${p.numero} cancelado.${pago ? ' O estoque voltou.' : ''}`); }
  else if ('zerar' in d) { if (zerando) { L.recomecar(); zerando = false; L.avisar('Simulação recomeçada.'); } else zerando = true; }
  else return;
  L.guardar(); L.redesenhar();
});
document.addEventListener('input', (ev) => { const f = ev.target.closest('#f-kits'); if (f) $('#conta-kit').innerHTML = contaKit(lerKit(f)); });
document.addEventListener('change', async (ev) => {
  const el = ev.target;
  if (el.id === 'hoje') { L.S.hoje = el.value; L.guardar(); L.redesenhar(); }
  else if (el.dataset.destaque) { const id = el.dataset.destaque, d = L.S.destaques; L.S.destaques = el.checked ? [...d, id] : d.filter((x) => x !== id); L.guardar(); }
  else if (el.id === 'a-arquivo' && el.files[0]) {
    try { fotoNova = await reduzir(el.files[0]); $('#a-erro').textContent = ''; } catch { fotoNova = null; $('#a-erro').textContent = 'Não consegui abrir esta foto. Use um arquivo JPG ou PNG.'; }
  } else if (el.id === 'a-foto') { fotoNova = null; const a = $('#a-arquivo'); if (a) a.value = ''; }
});
async function reduzir(arquivo) {
  const img = await createImageBitmap(arquivo), e = Math.min(1, 1200 / Math.max(img.width, img.height)), c = document.createElement('canvas');
  c.width = Math.round(img.width * e); c.height = Math.round(img.height * e); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.8);
}
const SALVAR = {
  promocoes(d) {
    const x = { nome: d.nome.trim(), alvo: d.alvo, tipo: d.tipo, valor: d.tipo === 'pct' ? numero(d.valor) : Math.round(numero(d.valor) * 100), inicio: d.inicio, fim: d.fim };
    if (!x.nome) throw ['nome', 'Dê um nome para a promoção.'];
    if (!(x.valor > 0) || (x.tipo === 'pct' && x.valor > 90)) throw ['valor', x.tipo === 'pct' ? 'O desconto vai de 1% a 90%.' : 'Escreva o preço final, como 59,90.'];
    const base = x.alvo.startsWith('item:') ? item(x.alvo.slice(5)).preco : Math.max(...PRODUTOS.map((p) => p.preco));
    if (x.tipo === 'preco' && x.valor >= base) throw ['valor', `O preço final precisa ser menor que ${R(base)}.`];
    if (!x.inicio) throw ['inicio', 'Escolha quando a promoção começa.'];
    if (!x.fim || x.fim <= x.inicio) throw ['fim', 'O fim precisa ser depois do início.'];
    return x;
  },
  kits(d, f) {
    const x = { nome: d.nome.trim(), texto: d.texto.trim(), ...lerKit(f), foto: fotoNova || d.foto };
    const cheio = Object.entries(x.velas).reduce((s, [v, q]) => s + vela(v).preco * q, 0);
    if (!x.nome) throw ['nome', 'Dê um nome para o kit.'];
    if (Object.values(x.velas).reduce((a, b) => a + b, 0) < 2) throw ['erro', 'Um kit precisa de pelo menos duas velas.'];
    if (x.valor < 0 || (x.tipo === 'pct' ? x.valor > 90 : x.valor >= cheio)) throw ['valor', 'O desconto está maior do que o preço permite.'];
    return x;
  },
  banners(d, f, velho) {
    const x = { titulo: d.titulo.trim(), texto: d.texto.trim(), botao: d.botao.trim(), destino: d.destino, foto: fotoNova || d.foto, cor: d.cor || velho?.cor || 'cafe', modelo: velho?.modelo || 'dividido', inicio: d.inicio, fim: d.fim };
    if (!x.titulo) throw ['titulo', 'Escreva o título do banner.'];
    if (x.inicio && x.fim && x.fim <= x.inicio) throw ['fim', 'O fim precisa ser depois do início.'];
    return x;
  }
};
document.addEventListener('submit', (ev) => {
  const f = ev.target.closest('.form-adm'); if (!f) return;
  const S = L.S, tipo = f.id.slice(2), d = Object.fromEntries(new FormData(f));
  try {
    if (tipo === 'envio') {
      const n = (v, r, min) => { const x = Math.round(numero(v)); if (!(x >= min)) throw ['erro', `Confira ${r}.`]; return x; };
      S.envio = { confeccao: n(d.confeccao, 'o prazo de confecção', 0), postagem: n(d.postagem, 'o prazo de postagem', 0), pesoVela: n(d.pesoVela, 'o peso da vela', 1),
        caixas: S.envio.caixas.map((_, i) => Object.fromEntries(['velas', 'peso', 'c', 'l', 'a'].map((k) => [k, n(d[`${k}:${i}`], `os números da caixa ${i + 1}`, 1)]))) };
    } else {
      const velho = S[tipo].find((x) => x.id === edita.id), x = SALVAR[tipo](d, f, velho);
      if (velho) Object.assign(velho, x); else S[tipo].push({ id: (tipo === 'kits' ? 'kit-' : tipo[0]) + Date.now().toString(36), ativo: true, ...x });
      if (!L.guardar()) { if (!velho) S[tipo].pop(); throw ['erro', 'Não coube na memória deste navegador. Use uma foto menor ou apague outra enviada.']; }
    }
  } catch (e) {
    if (!Array.isArray(e)) throw e;
    $('#a-erro').textContent = e[1]; ($(`#a-${e[0]}`) || f).focus?.(); return;
  }
  limpar(); L.guardar(); L.desenhar(); L.avisar('Salvo.', ' <a href="#inicio">Ver na loja</a>');
});
}
