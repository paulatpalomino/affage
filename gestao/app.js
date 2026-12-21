/* =====================================================================
   Affage · Gestão
   Sistema simples de custos, preço, estoque e vendas.
   Sem etapa de build: HTML + CSS + JS puro, servido pelo GitHub Pages.
   ===================================================================== */
(function () {
'use strict';

/* ---------------------------------------------------------------------
   Listas fixas
   --------------------------------------------------------------------- */
const CATEGORIAS_INSUMO = ['Cera', 'Essência', 'Óleo essencial', 'Pavio', 'Recipiente', 'Base de sabonete',
  'Óleo e manteiga', 'Corante', 'Aditivo', 'Rótulo e papelaria', 'Embalagem', 'Outro'];
const UNIDADES = { g: 'g', ml: 'ml', un: 'un', cm: 'cm', folha: 'folha' };
const UNIDADE_GRANDE = { g: ['kg', 1000], ml: ['L', 1000] };
const LINHAS = ['Vela', 'Sabonete', 'Home care', 'Papelaria', 'Kit', 'Outro'];
const CANAIS = ['Instagram', 'WhatsApp', 'Presencial', 'Feira', 'Encomenda', 'Outro'];
const PAGAMENTOS = ['Pix', 'Dinheiro', 'Cartão de crédito', 'Cartão de débito', 'Outro'];
const CATEGORIAS_DESPESA = ['Frete e correio', 'Feira e eventos', 'Marketing', 'Equipamento e ferramenta',
  'Taxas e tarifas', 'Assinaturas', 'Outro'];
const TABELAS = ['parametros', 'insumos', 'produtos', 'receita_itens', 'compras', 'producoes', 'vendas', 'despesas', 'membros', 'caixa'];

/* ---------------------------------------------------------------------
   Utilidades
   --------------------------------------------------------------------- */
const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => Array.from(el.querySelectorAll(sel));
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const R = (v) => brl.format(Number(v) || 0);
function Rfino(v) { // custo por grama costuma ter centavos de centavo
  v = Number(v) || 0;
  if (v !== 0 && Math.abs(v) < 1) return 'R$ ' + v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  return R(v);
}
const N = (v, casas = 2) => (Number(v) || 0).toLocaleString('pt-BR', { maximumFractionDigits: casas });
const pct = (v) => (Number.isFinite(v) ? v.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%' : '–');
function num(s) {
  if (typeof s === 'number') return s;
  s = String(s ?? '').trim().replace(/\s|R\$/g, '');
  if (!s) return 0;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}
function hoje() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
const mesAtual = () => hoje().slice(0, 7);
const dataBR = (iso) => (iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : '');
const NOMES_MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const mesBR = (ym) => NOMES_MES[Number(ym.slice(5, 7)) - 1] + ' de ' + ym.slice(0, 4);
const mesCurto = (ym) => NOMES_MES[Number(ym.slice(5, 7)) - 1].slice(0, 3) + '/' + ym.slice(2, 4);
function mesesAte(ym, n) {
  const out = []; let [a, m] = ym.split('-').map(Number);
  for (let i = 0; i < n; i++) { out.unshift(a + '-' + String(m).padStart(2, '0')); m--; if (m === 0) { m = 12; a--; } }
  return out;
}
const opcoes = (lista, sel) => lista.map((o) => `<option${o === sel ? ' selected' : ''}>${esc(o)}</option>`).join('');
function aviso(msg, erro = false) {
  const el = $('#aviso'); el.textContent = msg; el.className = 'aviso visivel' + (erro ? ' erro' : '');
  clearTimeout(aviso.t); aviso.t = setTimeout(() => (el.className = 'aviso'), erro ? 6000 : 2600);
}
function baixar(nome, conteudo, tipo) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  a.download = nome; document.body.appendChild(a); a.click(); a.remove();
}
function csv(linhas) {
  return '﻿' + linhas.map((l) => l.map((c) => {
    const s = typeof c === 'number' ? String(c).replace('.', ',') : String(c ?? '');
    return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }).join(';')).join('\n');
}

/* ---------------------------------------------------------------------
   Estado
   --------------------------------------------------------------------- */
const S = { modo: null, db: {}, email: '', admin: false, sb: null };
const P = () => S.db.parametros?.[0] || { valor_hora: 0, margem_padrao: 40, taxa_padrao: 0, rateio_por_unidade: 0 };
const insumo = (id) => S.db.insumos.find((i) => i.id === id);
const produto = (id) => S.db.produtos.find((p) => p.id === id);
const receitaDe = (pid) => S.db.receita_itens.filter((r) => r.produto_id === pid);

/* ---------------------------------------------------------------------
   Cálculo de custo e preço  (o mesmo cálculo existe no banco)
   --------------------------------------------------------------------- */
function custoProduto(p, itens = receitaDe(p.id)) {
  const prm = P();
  const rend = Number(p.rendimento) || 1;
  const materiaisLote = itens.reduce((s, r) => s + (Number(r.quantidade) || 0) * (Number(insumo(r.insumo_id)?.custo_unitario) || 0), 0);
  const materiais = materiaisLote / rend;
  const maoDeObra = ((Number(p.minutos_lote) || 0) / rend / 60) * (Number(prm.valor_hora) || 0);
  const rateio = Number(prm.rateio_por_unidade) || 0;
  const total = materiais + maoDeObra + rateio;
  const margem = p.margem === null || p.margem === undefined || p.margem === '' ? Number(prm.margem_padrao) : Number(p.margem);
  const taxa = Number(prm.taxa_padrao) || 0;
  const divisor = 1 - (margem + taxa) / 100;
  const sugerido = divisor > 0 ? total / divisor : NaN;
  const preco = Number(p.preco_venda) || 0;
  const lucroUn = preco * (1 - taxa / 100) - total;
  const margemReal = preco > 0 ? (lucroUn / preco) * 100 : NaN;
  return { materiais, maoDeObra, rateio, total, margem, taxa, sugerido, arredondado: arredonda90(sugerido), preco, lucroUn, margemReal };
}
function arredonda90(v) { return Number.isFinite(v) && v > 0 ? Math.max(0.9, Math.ceil(v + 0.1) - 0.1) : NaN; }

/* ---------------------------------------------------------------------
   Camada de dados: Supabase (de verdade) ou demonstração (localStorage)
   --------------------------------------------------------------------- */
const chave = (t) => (t === 'membros' ? 'email' : 'id');

const Remoto = {
  async listar(t) {
    const linhas = []; const passo = 1000;
    for (let de = 0; ; de += passo) {
      const { data, error } = await S.sb.from(t).select('*').order(chave(t)).range(de, de + passo - 1);
      if (error) throw error;
      linhas.push(...data);
      if (data.length < passo) break;
    }
    return linhas;
  },
  async inserir(t, row) { const { data, error } = await S.sb.from(t).insert(row).select().single(); if (error) throw error; return data; },
  async atualizar(t, id, patch) { const { error } = await S.sb.from(t).update(patch).eq(chave(t), id); if (error) throw error; },
  async excluir(t, id) { const { error } = await S.sb.from(t).delete().eq(chave(t), id); if (error) throw error; },
};

const DEMO_KEY = 'affage-gestao-demo-v1';
const Demo = {
  d: null,
  carregar() {
    try { this.d = JSON.parse(localStorage.getItem(DEMO_KEY)); } catch (e) { this.d = null; }
    if (!this.d) this.d = exemplo();
  },
  salvar() { localStorage.setItem(DEMO_KEY, JSON.stringify(this.d)); },
  async listar(t) { return JSON.parse(JSON.stringify(this.d.tabelas[t] || [])); },
  async inserir(t, row) {
    const T = this.d.tabelas;
    T[t] = T[t] || [];
    row = { ...row };
    if (t !== 'membros') row.id = ++this.d.seq;
    if (['compras', 'producoes', 'vendas', 'despesas', 'caixa'].includes(t)) { row.criado_por = S.email; row.criado_em = new Date().toISOString(); }
    if (t === 'receita_itens' && T.receita_itens.some((r) => r.produto_id === row.produto_id && r.insumo_id === row.insumo_id))
      throw new Error('Esse insumo já está na receita.');
    if (t === 'producoes' || t === 'vendas') row.custo_unitario = this.custo(row.produto_id);
    T[t].push(row);
    this.efeito(t, row, 1);
    this.salvar();
    return { ...row };
  },
  async atualizar(t, id, patch) {
    const r = this.d.tabelas[t].find((x) => x[chave(t)] === id); Object.assign(r, patch); this.salvar();
  },
  async excluir(t, id) {
    const T = this.d.tabelas; const k = chave(t);
    const row = T[t].find((x) => x[k] === id);
    if (t === 'insumos' && (T.receita_itens.some((r) => r.insumo_id === id) || T.compras.some((r) => r.insumo_id === id)))
      throw new Error('Este insumo está em uma receita ou compra.');
    if (t === 'produtos' && (T.producoes.some((r) => r.produto_id === id) || T.vendas.some((r) => r.produto_id === id)))
      throw new Error('Este produto já tem produção ou venda lançada.');
    T[t] = T[t].filter((x) => x[k] !== id);
    if (t === 'produtos') T.receita_itens = T.receita_itens.filter((r) => r.produto_id !== id);
    if (row) this.efeito(t, row, -1);
    this.salvar();
  },
  custo(pid) {
    const T = this.d.tabelas; const p = T.produtos.find((x) => x.id === pid); const prm = T.parametros[0];
    const mat = T.receita_itens.filter((r) => r.produto_id === pid)
      .reduce((s, r) => s + r.quantidade * (T.insumos.find((i) => i.id === r.insumo_id)?.custo_unitario || 0), 0);
    return mat / p.rendimento + (p.minutos_lote / p.rendimento / 60) * prm.valor_hora + prm.rateio_por_unidade;
  },
  efeito(t, row, sinal) { // espelha os gatilhos do banco
    const T = this.d.tabelas;
    if (t === 'compras') {
      const i = T.insumos.find((x) => x.id === row.insumo_id);
      if (sinal > 0) i.custo_unitario = i.estoque <= 0 ? row.valor_total / row.quantidade
        : (i.estoque * i.custo_unitario + row.valor_total) / (i.estoque + row.quantidade);
      i.estoque += sinal * row.quantidade;
    }
    if (t === 'producoes') {
      const p = T.produtos.find((x) => x.id === row.produto_id);
      p.estoque += sinal * row.quantidade;
      T.receita_itens.filter((r) => r.produto_id === p.id).forEach((r) => {
        const i = T.insumos.find((x) => x.id === r.insumo_id);
        i.estoque -= sinal * (r.quantidade / p.rendimento) * row.quantidade;
      });
    }
    if (t === 'vendas') T.produtos.find((x) => x.id === row.produto_id).estoque -= sinal * row.quantidade;
  },
};

const db = () => (S.modo === 'demo' ? Demo : Remoto);

async function recarregar(tabelas = TABELAS) {
  const res = await Promise.all(tabelas.map((t) => db().listar(t).catch((e) => { if (t === 'membros') return []; if (t === 'caixa') { S.semCaixa = true; return []; } throw e; })));
  tabelas.forEach((t, i) => {
    S.db[t] = res[i].map((r) => {
      const o = { ...r };
      for (const k of Object.keys(o)) if (typeof o[k] === 'string' && /^-?\d+(\.\d+)?$/.test(o[k]) && !['data', 'email', 'nome', 'obs', 'cliente', 'descricao', 'colecao', 'tamanho', 'fornecedor'].includes(k)) o[k] = Number(o[k]);
      return o;
    });
  });
}

async function gravar(fn, msgOk) {
  try { await fn(); await recarregar(); render(); if (msgOk) aviso(msgOk); return true; }
  catch (e) { console.error(e); aviso(traduzErro(e), true); return false; }
}
function traduzErro(e) {
  const m = String(e?.message || e);
  if (/foreign key|violates foreign key|restrict/i.test(m)) return 'Não dá para excluir: este item já é usado em receitas, compras, produções ou vendas.';
  if (/duplicate key|unique/i.test(m)) return 'Esse item já existe.';
  if (/row-level security|permission denied/i.test(m)) return 'Sem permissão. Seu e-mail está na lista de membros?';
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Sem conexão com o servidor. Tente de novo.';
  return m;
}

/* ---------------------------------------------------------------------
   Dados de exemplo (modo demonstração). Valores INVENTADOS.
   --------------------------------------------------------------------- */
function exemplo() {
  const ins = [
    ['Blend de cera de coco', 'Cera', 'g', 0.09, 2400, 1000, 'Exemplo'],
    ['Essência premium (média)', 'Essência', 'ml', 0.55, 380, 200, 'Exemplo'],
    ['Pavio de algodão com ilhós', 'Pavio', 'un', 0.45, 60, 30, ''],
    ['Pote de vidro 100 g com tampa', 'Recipiente', 'un', 4.8, 22, 20, ''],
    ['Rótulo frontal (filme laser)', 'Rótulo e papelaria', 'un', 0.7, 80, 30, ''],
    ['Lacre de segurança 45 mm', 'Rótulo e papelaria', 'un', 0.25, 120, 40, ''],
    ['Caixa kraft individual', 'Embalagem', 'un', 2.6, 8, 15, ''],
    ['Base glicerinada', 'Base de sabonete', 'g', 0.045, 1800, 1000, ''],
    ['Corante líquido', 'Corante', 'ml', 0.3, 40, 10, ''],
  ].map((a, k) => ({ id: k + 1, nome: a[0], categoria: a[1], unidade: a[2], custo_unitario: a[3], estoque: a[4], estoque_minimo: a[5], fornecedor: a[6], obs: '', ativo: true }));
  const prod = [
    [10, 'Desacelerar', 'Vela', 'Entre Momentos', '100 g', 10, 120, null, 69.9, 6],
    [11, 'Acolher', 'Vela', 'Entre Momentos', '100 g', 10, 120, null, 69.9, 2],
    [12, 'Gingerbread Natal', 'Vela', 'Natal', '100 g', 10, 120, null, 74.9, 4],
    [13, 'Sabonete de lavanda', 'Sabonete', '', '90 g', 12, 60, 45, 24.9, 10],
  ].map((a) => ({ id: a[0], nome: a[1], linha: a[2], colecao: a[3], tamanho: a[4], rendimento: a[5], minutos_lote: a[6], margem: a[7], preco_venda: a[8], estoque: a[9], ativo: true, obs: '' }));
  let rid = 100;
  const rec = [];
  [10, 11, 12].forEach((p) => [[1, 900], [2, 80], [3, 10], [4, 10], [5, 10], [6, 10]].forEach(([i, q]) => rec.push({ id: rid++, produto_id: p, insumo_id: i, quantidade: q })));
  rec.push({ id: rid++, produto_id: 13, insumo_id: 8, quantidade: 1100 }, { id: rid++, produto_id: 13, insumo_id: 2, quantidade: 15 }, { id: rid++, produto_id: 13, insumo_id: 9, quantidade: 4 });
  const m = mesAtual(); const ant = mesesAte(m, 2)[0];
  return {
    seq: 500,
    tabelas: {
      parametros: [{ id: 1, valor_hora: 25, margem_padrao: 40, taxa_padrao: 0, rateio_por_unidade: 1 }],
      insumos: ins, produtos: prod, receita_itens: rec,
      compras: [{ id: 200, data: ant + '-20', insumo_id: 1, quantidade: 5000, valor_total: 450, fornecedor: 'Exemplo', obs: '' }],
      producoes: [{ id: 300, data: ant + '-22', produto_id: 10, quantidade: 10, custo_unitario: 20.6, obs: '' }],
      vendas: [
        { id: 400, data: ant + '-28', produto_id: 10, quantidade: 3, preco_unitario: 69.9, desconto: 0, taxa: 0, canal: 'Instagram', pagamento: 'Pix', cliente: '', custo_unitario: 20.6, obs: '' },
        { id: 401, data: m + '-05', produto_id: 12, quantidade: 2, preco_unitario: 74.9, desconto: 5, taxa: 0, canal: 'Instagram', pagamento: 'Pix', cliente: '', custo_unitario: 20.6, obs: '' },
        { id: 402, data: m + '-09', produto_id: 13, quantidade: 4, preco_unitario: 24.9, desconto: 0, taxa: 3.5, canal: 'Feira', pagamento: 'Cartão de crédito', cliente: '', custo_unitario: 8.9, obs: '' },
      ],
      despesas: [{ id: 450, data: m + '-03', descricao: 'Frete de insumos (exemplo)', categoria: 'Frete e correio', valor: 38 }],
      membros: [{ email: 'voce@exemplo.com', nome: 'Você', admin: true }],
      caixa: [],
    },
  };
}

/* ---------------------------------------------------------------------
   Modal
   --------------------------------------------------------------------- */
const modal = {
  abrir(html, aoMontar) {
    $('#modal-corpo').innerHTML = html;
    const d = $('#modal'); if (!d.open) d.showModal();
    aoMontar && aoMontar($('#modal-corpo'));
    const f = $('#modal-corpo input:not([type=hidden]), #modal-corpo select'); f && setTimeout(() => f.focus(), 30);
  },
  fechar() { const d = $('#modal'); if (d.open) d.close(); },
};
$('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') modal.fechar(); });

function campo(rot, nome, valor = '', extra = '') {
  return `<label class="campo"><span>${rot}</span><input name="${nome}" value="${esc(valor)}" ${extra}></label>`;
}
const campoNum = (rot, nome, valor, extra = '') => campo(rot, nome, valor === '' || valor === null || valor === undefined ? '' : String(valor).replace('.', ','), `inputmode="decimal" autocomplete="off" ${extra}`);
const campoR = (rot, nome, valor, extra = '') => campoNum(rot, nome, valor === '' || valor === null || valor === undefined ? '' : Number(valor).toFixed(2), extra);
function campoSel(rot, nome, html) { return `<label class="campo"><span>${rot}</span><select name="${nome}">${html}</select></label>`; }
const dadosForm = (f) => Object.fromEntries(new FormData(f).entries());

/* ---------------------------------------------------------------------
   Telas
   --------------------------------------------------------------------- */
const TELAS = {};
function render() {
  const rota = (location.hash.replace('#', '') || 'painel').split('/')[0];
  const tela = TELAS[rota] || TELAS.painel;
  $$('#abas a').forEach((a) => a.classList.toggle('ativa', a.getAttribute('href') === '#' + (TELAS[rota] ? rota : 'painel')));
  $('#app').innerHTML = tela();
  const ativa = $('#abas a.ativa'); ativa && ativa.scrollIntoView({ block: 'nearest', inline: 'center' });
}

/* ---------- Painel ---------- */
TELAS.painel = () => {
  const f = financeiroMes(mesAtual());
  const baixos = S.db.insumos.filter((i) => i.ativo && i.estoque_minimo > 0 && i.estoque <= i.estoque_minimo);
  const semEstoque = S.db.produtos.filter((p) => p.ativo && p.estoque <= 0);
  const abaixo = S.db.produtos.filter((p) => { const c = custoProduto(p); return p.ativo && c.preco > 0 && c.preco < c.sugerido - 0.005; });
  const semReceita = S.db.produtos.filter((p) => p.ativo && receitaDe(p.id).length === 0);
  return `
  <section class="cabeca">
    <p class="eyebrow">${esc(mesBR(mesAtual()))}</p>
    <h1>Bom ver você por aqui.</h1>
  </section>
  <div class="acoes-rapidas">
    <button class="btn" data-acao="nova-venda">Registrar venda</button>
    <button class="btn sec" data-acao="nova-producao">Registrar produção</button>
    <button class="btn sec" data-acao="nova-compra">Registrar compra</button>
  </div>
  <div class="numeros">
    ${numero('Vendas do mês', R(f.liquida), `${N(f.unidades, 0)} unidade(s)`)}
    ${numero('Lucro estimado', R(f.lucro), 'depois de pagar sua hora', f.lucro < 0 ? 'neg' : '')}
    ${(() => { const c = saldoCaixa(); return c.contagem ? numero('Saldo em caixa', R(c.saldo), 'desde a contagem de ' + dataBR(c.contagem.data), c.saldo < 0 ? 'neg' : '') : numero('Caixa do mês', R(f.caixa), 'entrou menos saiu', f.caixa < 0 ? 'neg' : ''); })()}
  </div>
  <section class="cartao">
    <h2>Pede atenção</h2>
    ${!baixos.length && !semEstoque.length && !abaixo.length && !semReceita.length ? '<p class="mudo">Nada por enquanto.</p>' : ''}
    <ul class="alertas">
      ${baixos.map((i) => `<li><a href="#insumos"><b>${esc(i.nome)}</b> está acabando: ${N(i.estoque)} ${esc(i.unidade)} (mínimo ${N(i.estoque_minimo)})</a></li>`).join('')}
      ${semEstoque.map((p) => `<li><a href="#produtos"><b>${esc(p.nome)}</b> sem unidades prontas</a></li>`).join('')}
      ${abaixo.map((p) => { const c = custoProduto(p); return `<li><a href="#produtos"><b>${esc(p.nome)}</b> está vendendo a ${R(c.preco)}, abaixo do sugerido (${R(c.sugerido)})</a></li>`; }).join('')}
      ${semReceita.map((p) => `<li><a href="#produtos"><b>${esc(p.nome)}</b> ainda não tem receita, então o custo está incompleto</a></li>`).join('')}
    </ul>
  </section>`;
};
const numero = (rot, valor, sub = '', cls = '') => `<div class="numero ${cls}"><span>${rot}</span><b>${valor}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;

/* ---------- Produtos e preço ---------- */
TELAS.produtos = () => {
  const lista = S.db.produtos.slice().sort((a, b) => (b.ativo - a.ativo) || a.linha.localeCompare(b.linha) || a.nome.localeCompare(b.nome));
  return `
  <section class="cabeca com-acao">
    <div><p class="eyebrow">Fichas técnicas</p><h1>Produtos e preço</h1></div>
    <button class="btn" data-acao="produto-novo">Novo produto</button>
  </section>
  <p class="ajuda">O custo soma os insumos da receita, sua hora de trabalho e o rateio de custos fixos (veja em Ajustes). O preço sugerido deixa a margem que você escolher, já descontadas as taxas de venda.</p>
  ${!lista.length ? '<p class="vazio">Nenhum produto ainda. Comece cadastrando os insumos e depois crie o primeiro produto.</p>' : ''}
  <div class="grade-produtos">
  ${lista.map((p) => {
    const c = custoProduto(p);
    const estado = !c.preco ? '' : c.preco + 0.005 >= c.sugerido ? 'ok' : c.lucroUn > 0 ? 'atencao' : 'neg';
    return `<button class="produto ${p.ativo ? '' : 'inativo'}" data-acao="produto-abrir" data-id="${p.id}">
      <span class="eyebrow">${esc(p.linha)}${p.colecao ? ' · ' + esc(p.colecao) : ''}${p.ativo ? '' : ' · inativo'}</span>
      <span class="produto-nome">${esc(p.nome)} ${p.tamanho ? `<small>${esc(p.tamanho)}</small>` : ''}</span>
      <span class="produto-linhas">
        <span>Custo</span><b>${R(c.total)}</b>
        <span>Sugerido</span><b>${Number.isFinite(c.sugerido) ? R(c.arredondado) : '–'}</b>
        <span>Preço atual</span><b>${c.preco ? R(c.preco) : '–'}</b>
        <span>Margem real</span><b class="${estado}">${c.preco ? pct(c.margemReal) : '–'}</b>
        <span>Em estoque</span><b>${N(p.estoque)}</b>
      </span>
    </button>`;
  }).join('')}
  </div>`;
};

function formProduto(p, copiaDe) {
  const novo = !p;
  p = p || (copiaDe ? { ...copiaDe, id: undefined, nome: copiaDe.nome + ' (cópia)', estoque: 0, ativo: true }
    : { nome: '', linha: 'Vela', colecao: '', tamanho: '', rendimento: 1, minutos_lote: 0, margem: null, preco_venda: 0, estoque: 0, ativo: true, obs: '' });
  const itens = copiaDe ? receitaDe(copiaDe.id).map((r) => ({ insumo_id: r.insumo_id, quantidade: r.quantidade }))
    : novo ? [] : receitaDe(p.id).map((r) => ({ ...r }));
  const ins = S.db.insumos.filter((i) => i.ativo || itens.some((r) => r.insumo_id === i.id)).sort((a, b) => a.nome.localeCompare(b.nome));
  modal.abrir(`
  <form id="f-produto" class="form">
    <div class="form-topo"><h2>${copiaDe ? 'Cópia de ' + esc(copiaDe.nome) : novo ? 'Novo produto' : esc(p.nome)}</h2><button type="button" class="fechar" data-acao="fechar" aria-label="Fechar">×</button></div>
    <div class="duas">
      ${campo('Nome', 'nome', p.nome, 'required')}
      ${campoSel('Linha', 'linha', opcoes(LINHAS, p.linha))}
      ${campo('Coleção', 'colecao', p.colecao || '', 'list="lista-colecoes"')}
      ${campo('Tamanho', 'tamanho', p.tamanho || '', 'placeholder="ex.: 100 g"')}
    </div>
    ${copiaDe ? '<p class="ajuda">Receita, rendimento, tempo e preço vieram do original. Mude o nome e o que for diferente, e salve. O estoque começa em zero.</p>' : ''}
    <datalist id="lista-colecoes">${[...new Set(S.db.produtos.map((x) => x.colecao).filter(Boolean))].map((c) => `<option value="${esc(c)}">`).join('')}</datalist>

    <h3>Receita de um lote</h3>
    <p class="ajuda">Liste o que vai num lote e quantas unidades ele rende. Para receita de uma unidade só, deixe o rendimento em 1.</p>
    <div class="duas">
      ${campoNum('Rendimento (unidades por lote)', 'rendimento', p.rendimento)}
      ${campoNum('Minutos de trabalho no lote', 'minutos_lote', p.minutos_lote)}
    </div>
    <table class="receita">
      <thead><tr><th>Insumo</th><th>Qtd. no lote</th><th class="dir">Custo</th><th></th></tr></thead>
      <tbody id="receita-linhas"></tbody>
    </table>
    ${ins.length ? `<div class="add-item">
      <select id="add-insumo"><option value="">Adicionar insumo…</option>${ins.map((i) => `<option value="${i.id}">${esc(i.nome)} (${esc(i.unidade)})</option>`).join('')}</select>
    </div>` : '<p class="mudo">Cadastre insumos primeiro, na aba Insumos.</p>'}

    <h3>Preço</h3>
    <div class="duas">
      ${campoNum(`Margem desejada (%) <small>vazio = padrão ${N(P().margem_padrao)}%</small>`, 'margem', p.margem ?? '')}
      ${campoR('Preço de venda praticado (R$)', 'preco_venda', p.preco_venda)}
    </div>
    <div id="calculo" class="calculo"></div>

    <h3>Outros</h3>
    <div class="duas">
      ${campoNum('Unidades prontas em estoque', 'estoque', p.estoque)}
      <label class="campo check"><input type="checkbox" name="ativo" ${p.ativo ? 'checked' : ''}><span>Produto ativo</span></label>
    </div>
    <label class="campo"><span>Observações</span><textarea name="obs" rows="2">${esc(p.obs || '')}</textarea></label>
    <p class="ajuda">Mudar o estoque aqui serve para acertos (brinde, perda, contagem). No dia a dia, use Produção e Vendas, que fazem isso sozinhas.</p>

    <div class="form-botoes">
      ${novo ? '' : '<button type="button" class="btn perigo" data-acao="produto-excluir">Excluir</button><button type="button" class="btn sec" data-duplicar>Duplicar</button>'}
      <button type="button" class="btn sec" data-acao="fechar">Cancelar</button>
      <button class="btn">Salvar</button>
    </div>
  </form>`, (el) => {
    const f = $('#f-produto', el);
    const desenhar = () => {
      $('#receita-linhas', el).innerHTML = itens.length ? itens.map((r, k) => {
        const i = insumo(r.insumo_id);
        return `<tr><td>${esc(i?.nome)}</td>
          <td><input class="qtd" data-k="${k}" inputmode="decimal" value="${esc(String(r.quantidade).replace('.', ','))}"> ${esc(i?.unidade)}</td>
          <td class="dir">${R((Number(r.quantidade) || 0) * (i?.custo_unitario || 0))}</td>
          <td><button type="button" class="link" data-k-rem="${k}" aria-label="Remover">remover</button></td></tr>`;
      }).join('') : '<tr><td colspan="4" class="mudo">Nenhum insumo na receita.</td></tr>';
      calcular();
    };
    const calcular = () => {
      const d = dadosForm(f);
      const tmp = { rendimento: num(d.rendimento) || 1, minutos_lote: num(d.minutos_lote) || 0, margem: d.margem.trim() === '' ? null : num(d.margem), preco_venda: num(d.preco_venda) || 0 };
      const c = custoProduto(tmp, itens);
      $('#calculo', el).innerHTML = `
        <div class="calc-linhas">
          <span>Insumos por unidade</span><b>${R(c.materiais)}</b>
          <span>Trabalho por unidade <small>(${N(tmp.minutos_lote / tmp.rendimento, 1)} min a ${R(P().valor_hora)}/h)</small></span><b>${R(c.maoDeObra)}</b>
          <span>Rateio de custos fixos</span><b>${R(c.rateio)}</b>
          <span class="total">Custo por unidade</span><b class="total">${R(c.total)}</b>
          <span>Preço sugerido <small>(margem ${pct(c.margem)}${c.taxa ? ', taxas ' + pct(c.taxa) : ''})</small></span><b>${Number.isFinite(c.sugerido) ? R(c.sugerido) : 'margem + taxas precisam ficar abaixo de 100%'}</b>
          <span>Arredondado para ,90</span><b>${Number.isFinite(c.arredondado) ? R(c.arredondado) : '–'}</b>
          ${c.preco ? `<span>Com o preço praticado, sobra por unidade</span><b class="${c.lucroUn < 0 ? 'neg' : ''}">${R(c.lucroUn)} (${pct(c.margemReal)})</b>` : ''}
        </div>
        ${Number.isFinite(c.arredondado) ? `<button type="button" class="btn sec pequeno" data-usar="${c.arredondado}">Usar ${R(c.arredondado)} como preço</button>` : ''}`;
    };
    f.addEventListener('input', (e) => {
      if (e.target.classList.contains('qtd')) {
        itens[e.target.dataset.k].quantidade = num(e.target.value) || 0;
        const tr = e.target.closest('tr'); const i = insumo(itens[e.target.dataset.k].insumo_id);
        tr.children[2].textContent = R(itens[e.target.dataset.k].quantidade * (i?.custo_unitario || 0));
      }
      calcular();
    });
    f.addEventListener('change', (e) => {
      if (e.target.id === 'add-insumo' && e.target.value) {
        const id = Number(e.target.value);
        if (!itens.some((r) => r.insumo_id === id)) itens.push({ insumo_id: id, quantidade: 0 });
        e.target.value = ''; desenhar();
        const q = $$('.qtd', el).pop(); q && q.focus();
      }
    });
    f.addEventListener('click', (e) => {
      const rem = e.target.dataset.kRem; if (rem !== undefined) { itens.splice(Number(rem), 1); desenhar(); }
      if (e.target.hasAttribute('data-duplicar')) { formProduto(null, p); return; }
      if (e.target.dataset.usar) { f.preco_venda.value = Number(e.target.dataset.usar).toFixed(2).replace('.', ','); calcular(); }
      if (e.target.dataset.acao === 'produto-excluir') {
        if (confirm(`Excluir ${p.nome}? Só é possível se ainda não houver produção ou venda lançada.`))
          gravar(() => db().excluir('produtos', p.id), 'Produto excluído').then((ok) => ok && modal.fechar());
      }
    });
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = dadosForm(f);
      const row = {
        nome: d.nome.trim(), linha: d.linha, colecao: d.colecao.trim() || null, tamanho: d.tamanho.trim() || null,
        rendimento: num(d.rendimento) || 1, minutos_lote: num(d.minutos_lote) || 0,
        margem: d.margem.trim() === '' ? null : num(d.margem), preco_venda: num(d.preco_venda) || 0,
        estoque: num(d.estoque) || 0, ativo: !!f.ativo.checked, obs: d.obs.trim() || null,
      };
      if ([row.rendimento, row.minutos_lote, row.preco_venda, row.estoque].some(Number.isNaN) || (row.margem !== null && Number.isNaN(row.margem))) return aviso('Confira os números: use só algarismos e vírgula.', true);
      if (itens.some((r) => !(r.quantidade > 0))) return aviso('Toda linha da receita precisa de uma quantidade maior que zero.', true);
      const ok = await gravar(async () => {
        let pid = p.id;
        if (novo) {
          pid = Number((await db().inserir('produtos', row)).id);
        } else await db().atualizar('produtos', p.id, row);
        // sincroniza a receita
        const antigos = novo ? [] : receitaDe(pid);
        for (const a of antigos) {
          const n = itens.find((r) => r.insumo_id === a.insumo_id);
          if (!n) await db().excluir('receita_itens', a.id);
          else if (Number(n.quantidade) !== Number(a.quantidade)) await db().atualizar('receita_itens', a.id, { quantidade: n.quantidade });
        }
        for (const n of itens) if (!antigos.some((a) => a.insumo_id === n.insumo_id)) await db().inserir('receita_itens', { produto_id: pid, insumo_id: n.insumo_id, quantidade: n.quantidade });
      }, 'Produto salvo');
      if (ok) modal.fechar();
    });
    desenhar();
  });
}

/* ---------- Insumos ---------- */
let filtroInsumo = '';
TELAS.insumos = () => {
  const q = filtroInsumo.toLowerCase();
  const lista = S.db.insumos.filter((i) => !q || (i.nome + ' ' + i.categoria + ' ' + (i.fornecedor || '')).toLowerCase().includes(q))
    .sort((a, b) => (b.ativo - a.ativo) || a.categoria.localeCompare(b.categoria) || a.nome.localeCompare(b.nome));
  const compras = S.db.compras.slice().sort((a, b) => b.data.localeCompare(a.data) || b.id - a.id).slice(0, 30);
  return `
  <section class="cabeca com-acao">
    <div><p class="eyebrow">Matéria-prima e embalagem</p><h1>Insumos</h1></div>
    <div class="botoes"><button class="btn sec" data-acao="nova-compra">Registrar compra</button><button class="btn" data-acao="insumo-novo">Novo insumo</button></div>
  </section>
  <input class="busca" id="busca-insumo" placeholder="Buscar insumo, categoria ou fornecedor" value="${esc(filtroInsumo)}">
  ${!S.db.insumos.length ? '<p class="vazio">Nenhum insumo ainda. Cadastre cera, essência, pavio, potes, rótulos, caixas, base de sabonete…</p>' : ''}
  <div class="tabela-rolagem"><table class="tabela">
    <thead><tr><th>Insumo</th><th>Categoria</th><th class="dir">Custo</th><th class="dir">Estoque</th></tr></thead>
    <tbody>${lista.map((i) => {
      const g = UNIDADE_GRANDE[i.unidade];
      const baixo = i.estoque_minimo > 0 && i.estoque <= i.estoque_minimo;
      return `<tr class="clicavel ${i.ativo ? '' : 'inativo'}" data-acao="insumo-abrir" data-id="${i.id}">
        <td><b>${esc(i.nome)}</b>${i.fornecedor ? `<br><small>${esc(i.fornecedor)}</small>` : ''}</td>
        <td>${esc(i.categoria)}</td>
        <td class="dir">${Rfino(i.custo_unitario)}/${esc(i.unidade)}${g ? `<br><small>${R(i.custo_unitario * g[1])}/${g[0]}</small>` : ''}</td>
        <td class="dir ${i.estoque < 0 ? 'neg' : baixo ? 'atencao' : ''}">${N(i.estoque)} ${esc(i.unidade)}${baixo ? '<br><small>repor</small>' : ''}</td></tr>`;
    }).join('')}</tbody></table></div>

  <section class="cartao">
    <h2>Últimas compras</h2>
    <p class="ajuda">Cada compra soma no estoque e recalcula o custo médio do insumo. Para corrigir, exclua e lance de novo.</p>
    ${!compras.length ? '<p class="mudo">Nenhuma compra lançada.</p>' : `<div class="tabela-rolagem"><table class="tabela">
      <thead><tr><th>Data</th><th>Insumo</th><th class="dir">Qtd.</th><th class="dir">Valor</th><th></th></tr></thead>
      <tbody>${compras.map((c) => { const i = insumo(c.insumo_id); return `<tr><td>${dataBR(c.data)}</td><td>${esc(i?.nome)}${c.fornecedor ? `<br><small>${esc(c.fornecedor)}</small>` : ''}</td><td class="dir">${N(c.quantidade)} ${esc(i?.unidade)}</td><td class="dir">${R(c.valor_total)}</td><td><button class="link" data-acao="excluir" data-tabela="compras" data-id="${c.id}">excluir</button></td></tr>`; }).join('')}</tbody></table></div>`}
  </section>`;
};

function formInsumo(i) {
  const novo = !i;
  i = i || { nome: '', categoria: 'Cera', unidade: 'g', custo_unitario: 0, estoque: 0, estoque_minimo: 0, fornecedor: '', obs: '', ativo: true };
  modal.abrir(`
  <form id="f-insumo" class="form">
    <div class="form-topo"><h2>${novo ? 'Novo insumo' : esc(i.nome)}</h2><button type="button" class="fechar" data-acao="fechar" aria-label="Fechar">×</button></div>
    ${campo('Nome', 'nome', i.nome, 'required placeholder="ex.: Blend de cera de coco"')}
    <div class="duas">
      ${campoSel('Categoria', 'categoria', opcoes(CATEGORIAS_INSUMO, i.categoria))}
      ${campoSel('Medido em', 'unidade', Object.keys(UNIDADES).map((u) => `<option value="${u}"${u === i.unidade ? ' selected' : ''}>${u === 'un' ? 'unidade' : u}</option>`).join(''))}
    </div>
    <h3>Custo</h3>
    <p class="ajuda">Preencha o que você pagou numa embalagem e o sistema calcula o custo por grama, ml ou unidade. Inclua o frete se quiser que ele entre no custo.</p>
    <div class="duas">
      ${campoNum('Paguei (R$)', 'pago', '')}
      ${campoNum('por (quantidade)', 'por', '', 'placeholder="ex.: 1000"')}
    </div>
    ${campoNum('Custo por unidade de medida (R$)', 'custo_unitario', i.custo_unitario ? +Number(i.custo_unitario).toFixed(6) : '')}
    <p class="mudo" id="custo-leitura"></p>
    <h3>Estoque</h3>
    <div class="duas">
      ${campoNum('Quantidade em estoque', 'estoque', +Number(i.estoque).toFixed(3))}
      ${campoNum('Avisar quando ficar abaixo de', 'estoque_minimo', +Number(i.estoque_minimo).toFixed(3))}
    </div>
    ${campo('Fornecedor', 'fornecedor', i.fornecedor || '')}
    <label class="campo"><span>Observações</span><textarea name="obs" rows="2">${esc(i.obs || '')}</textarea></label>
    <label class="campo check"><input type="checkbox" name="ativo" ${i.ativo ? 'checked' : ''}><span>Insumo ativo</span></label>
    <div class="form-botoes">
      ${novo ? '' : '<button type="button" class="btn perigo" data-acao="insumo-excluir">Excluir</button>'}
      <button type="button" class="btn sec" data-acao="fechar">Cancelar</button>
      <button class="btn">Salvar</button>
    </div>
  </form>`, (el) => {
    const f = $('#f-insumo', el);
    const ler = () => {
      const u = f.unidade.value; const c = num(f.custo_unitario.value); const g = UNIDADE_GRANDE[u];
      $('#custo-leitura', el).textContent = c > 0 ? `= ${Rfino(c)} por ${u}${g ? ` (${R(c * g[1])} por ${g[0]})` : ''}` : '';
    };
    f.addEventListener('input', (e) => {
      if (e.target.name === 'pago' || e.target.name === 'por') {
        const pago = num(f.pago.value); const por = num(f.por.value);
        if (pago >= 0 && por > 0) f.custo_unitario.value = String(+(pago / por).toFixed(6)).replace('.', ',');
      }
      ler();
    });
    f.addEventListener('change', ler); ler();
    f.addEventListener('click', (e) => {
      if (e.target.dataset.acao === 'insumo-excluir' && confirm(`Excluir ${i.nome}? Se ele já estiver em receita ou compra, desative em vez de excluir.`))
        gravar(() => db().excluir('insumos', i.id), 'Insumo excluído').then((ok) => ok && modal.fechar());
    });
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = dadosForm(f);
      const row = { nome: d.nome.trim(), categoria: d.categoria, unidade: d.unidade, custo_unitario: num(d.custo_unitario) || 0,
        estoque: num(d.estoque) || 0, estoque_minimo: num(d.estoque_minimo) || 0, fornecedor: d.fornecedor.trim() || null, obs: d.obs.trim() || null, ativo: !!f.ativo.checked };
      if ([row.custo_unitario, row.estoque, row.estoque_minimo].some(Number.isNaN)) return aviso('Confira os números: use só algarismos e vírgula.', true);
      const ok = await gravar(() => (novo ? db().inserir('insumos', row) : db().atualizar('insumos', i.id, row)), 'Insumo salvo');
      if (ok) modal.fechar();
    });
  });
}

function formCompra(insumoId) {
  const ins = S.db.insumos.filter((i) => i.ativo).sort((a, b) => a.nome.localeCompare(b.nome));
  if (!ins.length) return aviso('Cadastre um insumo antes de registrar compras.', true);
  modal.abrir(`
  <form id="f-compra" class="form">
    <div class="form-topo"><h2>Registrar compra</h2><button type="button" class="fechar" data-acao="fechar" aria-label="Fechar">×</button></div>
    ${campoSel('Insumo', 'insumo_id', ins.map((i) => `<option value="${i.id}"${i.id === insumoId ? ' selected' : ''}>${esc(i.nome)} (${esc(i.unidade)})</option>`).join(''))}
    <div class="duas">
      ${campo('Data', 'data', hoje(), 'type="date" required')}
      ${campoNum('Quantidade comprada', 'quantidade', '', 'required')}
    </div>
    ${campoNum('Valor total pago (R$), com frete se quiser', 'valor_total', '', 'required')}
    ${campo('Fornecedor', 'fornecedor', '')}
    <p class="mudo" id="compra-leitura"></p>
    <div class="form-botoes"><button type="button" class="btn sec" data-acao="fechar">Cancelar</button><button class="btn">Lançar compra</button></div>
  </form>`, (el) => {
    const f = $('#f-compra', el);
    const ler = () => {
      const i = insumo(Number(f.insumo_id.value)); const q = num(f.quantidade.value); const v = num(f.valor_total.value);
      $('#compra-leitura', el).textContent = q > 0 && v >= 0 ? `Esta compra sai a ${Rfino(v / q)} por ${i.unidade}. Custo atual cadastrado: ${Rfino(i.custo_unitario)}.` : '';
      if (!f.fornecedor.value && i.fornecedor) f.fornecedor.placeholder = i.fornecedor;
    };
    f.addEventListener('input', ler); f.addEventListener('change', ler); ler();
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = dadosForm(f); const i = insumo(Number(d.insumo_id));
      const row = { insumo_id: i.id, data: d.data, quantidade: num(d.quantidade), valor_total: num(d.valor_total), fornecedor: d.fornecedor.trim() || i.fornecedor || null };
      if (!(row.quantidade > 0) || !(row.valor_total >= 0)) return aviso('Informe quantidade e valor.', true);
      const ok = await gravar(() => db().inserir('compras', row), 'Compra lançada, estoque atualizado');
      if (ok) modal.fechar();
    });
  });
}

/* ---------- Produção ---------- */
TELAS.producao = () => {
  const lista = S.db.producoes.slice().sort((a, b) => b.data.localeCompare(a.data) || b.id - a.id).slice(0, 60);
  return `
  <section class="cabeca com-acao">
    <div><p class="eyebrow">Lotes feitos</p><h1>Produção</h1></div>
    <button class="btn" data-acao="nova-producao">Registrar produção</button>
  </section>
  <p class="ajuda">Ao registrar uma produção, o sistema soma as unidades prontas e dá baixa nos insumos da receita. Excluir um lançamento desfaz as duas coisas.</p>
  ${!lista.length ? '<p class="vazio">Nenhuma produção lançada.</p>' : `<div class="tabela-rolagem"><table class="tabela">
    <thead><tr><th>Data</th><th>Produto</th><th class="dir">Unid.</th><th class="dir">Custo/un.</th><th></th></tr></thead>
    <tbody>${lista.map((r) => `<tr><td>${dataBR(r.data)}</td><td>${esc(produto(r.produto_id)?.nome)}${r.obs ? `<br><small>${esc(r.obs)}</small>` : ''}</td><td class="dir">${N(r.quantidade)}</td><td class="dir">${R(r.custo_unitario)}</td><td><button class="link" data-acao="excluir" data-tabela="producoes" data-id="${r.id}">excluir</button></td></tr>`).join('')}</tbody>
  </table></div>`}`;
};

function formProducao() {
  const prods = S.db.produtos.filter((p) => p.ativo).sort((a, b) => a.nome.localeCompare(b.nome));
  if (!prods.length) return aviso('Cadastre um produto antes de registrar produção.', true);
  modal.abrir(`
  <form id="f-producao" class="form">
    <div class="form-topo"><h2>Registrar produção</h2><button type="button" class="fechar" data-acao="fechar" aria-label="Fechar">×</button></div>
    ${campoSel('Produto', 'produto_id', prods.map((p) => `<option value="${p.id}">${esc(p.nome)}${p.tamanho ? ' · ' + esc(p.tamanho) : ''}</option>`).join(''))}
    <div class="duas">
      ${campo('Data', 'data', hoje(), 'type="date" required')}
      ${campoNum('Unidades prontas', 'quantidade', '', 'required')}
    </div>
    ${campo('Observação (lote, fragrância, teste…)', 'obs', '')}
    <div id="prev-producao"></div>
    <div class="form-botoes"><button type="button" class="btn sec" data-acao="fechar">Cancelar</button><button class="btn">Lançar produção</button></div>
  </form>`, (el) => {
    const f = $('#f-producao', el);
    const prev = () => {
      const p = produto(Number(f.produto_id.value)); const n = num(f.quantidade.value) || 0;
      if (!f.quantidade.value) f.quantidade.placeholder = `um lote rende ${N(p.rendimento)}`;
      const itens = receitaDe(p.id);
      $('#prev-producao', el).innerHTML = !itens.length ? '<p class="atencao">Este produto não tem receita: nenhum insumo vai ter baixa.</p>' :
        `<table class="receita"><thead><tr><th>Vai usar</th><th class="dir">Precisa</th><th class="dir">Tem</th></tr></thead><tbody>
        ${itens.map((r) => { const i = insumo(r.insumo_id); const precisa = (r.quantidade / p.rendimento) * n; return `<tr><td>${esc(i?.nome)}</td><td class="dir">${N(precisa)} ${esc(i?.unidade)}</td><td class="dir ${precisa > i.estoque ? 'neg' : ''}">${N(i?.estoque)} ${esc(i?.unidade)}</td></tr>`; }).join('')}
        </tbody></table><p class="mudo">Custo de hoje: ${R(custoProduto(p).total)} por unidade.</p>`;
    };
    f.addEventListener('input', prev); f.addEventListener('change', prev); prev();
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = dadosForm(f); const row = { produto_id: Number(d.produto_id), data: d.data, quantidade: num(d.quantidade), obs: d.obs.trim() || null };
      if (!(row.quantidade > 0)) return aviso('Informe quantas unidades ficaram prontas.', true);
      const p = produto(row.produto_id);
      const falta = receitaDe(p.id).filter((r) => (r.quantidade / p.rendimento) * row.quantidade > insumo(r.insumo_id).estoque + 1e-9);
      if (falta.length && !confirm(`O estoque cadastrado de ${falta.map((r) => insumo(r.insumo_id).nome).join(', ')} não cobre esta produção. O estoque vai ficar negativo. Lançar mesmo assim?`)) return;
      const ok = await gravar(() => db().inserir('producoes', row), 'Produção lançada');
      if (ok) modal.fechar();
    });
  });
}

/* ---------- Vendas ---------- */
let mesVendas = null;
TELAS.vendas = () => {
  mesVendas = mesVendas || mesAtual();
  const lista = S.db.vendas.filter((v) => v.data.startsWith(mesVendas)).sort((a, b) => b.data.localeCompare(a.data) || b.id - a.id);
  const f = financeiroMes(mesVendas);
  return `
  <section class="cabeca com-acao">
    <div><p class="eyebrow">Saídas</p><h1>Vendas</h1></div>
    <button class="btn" data-acao="nova-venda">Registrar venda</button>
  </section>
  ${seletorMes('mes-vendas', mesVendas)}
  <div class="numeros">
    ${numero('Recebido', R(f.liquida), `${N(f.unidades, 0)} unidade(s)`)}
    ${numero('Custo do que saiu', R(f.cmv))}
    ${numero('Sobra das vendas', R(f.liquida - f.cmv), '', f.liquida - f.cmv < 0 ? 'neg' : '')}
  </div>
  ${!lista.length ? '<p class="vazio">Nenhuma venda neste mês.</p>' : `<div class="tabela-rolagem"><table class="tabela">
    <thead><tr><th>Data</th><th>Produto</th><th class="dir">Qtd.</th><th class="dir">Total</th><th>Canal</th><th></th></tr></thead>
    <tbody>${lista.map((v) => `<tr><td>${dataBR(v.data)}</td><td>${esc(produto(v.produto_id)?.nome)}${v.cliente ? `<br><small>${esc(v.cliente)}</small>` : ''}</td><td class="dir">${N(v.quantidade)}</td>
      <td class="dir">${R(v.quantidade * v.preco_unitario - v.desconto - v.taxa)}${v.desconto || v.taxa ? `<br><small>${v.desconto ? 'desc. ' + R(v.desconto) : ''}${v.desconto && v.taxa ? ' · ' : ''}${v.taxa ? 'taxa ' + R(v.taxa) : ''}</small>` : ''}</td>
      <td>${esc(v.canal || '')}<br><small>${esc(v.pagamento || '')}</small></td>
      <td><button class="link" data-acao="excluir" data-tabela="vendas" data-id="${v.id}">excluir</button></td></tr>`).join('')}</tbody>
  </table></div>`}
  <p><button class="link" data-acao="csv-vendas">Baixar as vendas de ${esc(mesBR(mesVendas))} em planilha (CSV)</button></p>`;
};

function seletorMes(id, sel) {
  const meses = new Set([mesAtual(), ...S.db.vendas.map((v) => v.data.slice(0, 7)), ...S.db.despesas.map((v) => v.data.slice(0, 7)), ...S.db.compras.map((v) => v.data.slice(0, 7))]);
  return `<label class="campo mes"><span>Mês</span><select id="${id}">${[...meses].sort().reverse().map((m) => `<option value="${m}"${m === sel ? ' selected' : ''}>${esc(mesBR(m))}</option>`).join('')}</select></label>`;
}

function formVenda() {
  const prods = S.db.produtos.filter((p) => p.ativo).sort((a, b) => a.nome.localeCompare(b.nome));
  if (!prods.length) return aviso('Cadastre um produto antes de registrar vendas.', true);
  const taxaPadrao = Number(P().taxa_padrao) || 0;
  modal.abrir(`
  <form id="f-venda" class="form">
    <div class="form-topo"><h2>Registrar venda</h2><button type="button" class="fechar" data-acao="fechar" aria-label="Fechar">×</button></div>
    ${campoSel('Produto', 'produto_id', prods.map((p) => `<option value="${p.id}">${esc(p.nome)}${p.tamanho ? ' · ' + esc(p.tamanho) : ''} (${N(p.estoque)} em estoque)</option>`).join(''))}
    <div class="duas">
      ${campo('Data', 'data', hoje(), 'type="date" required')}
      ${campoNum('Quantidade', 'quantidade', 1, 'required')}
      ${campoNum('Preço por unidade (R$)', 'preco_unitario', '', 'required')}
      ${campoNum('Desconto no total (R$)', 'desconto', '')}
      ${campoNum(`Taxas (R$)${taxaPadrao ? ` <small>padrão ${pct(taxaPadrao)}</small>` : ''}`, 'taxa', '')}
      ${campoSel('Canal', 'canal', opcoes(CANAIS, 'Instagram'))}
      ${campoSel('Pagamento', 'pagamento', opcoes(PAGAMENTOS, 'Pix'))}
      ${campo('Cliente (opcional)', 'cliente', '')}
    </div>
    <p class="total-venda" id="total-venda"></p>
    <div class="form-botoes"><button type="button" class="btn sec" data-acao="fechar">Cancelar</button><button class="btn">Lançar venda</button></div>
  </form>`, (el) => {
    const f = $('#f-venda', el);
    let taxaManual = false;
    const sugerir = () => { const p = produto(Number(f.produto_id.value)); f.preco_unitario.value = p.preco_venda ? Number(p.preco_venda).toFixed(2).replace('.', ',') : ''; };
    const tot = () => {
      const bruto = (num(f.quantidade.value) || 0) * (num(f.preco_unitario.value) || 0) - (num(f.desconto.value) || 0);
      if (!taxaManual && taxaPadrao) f.taxa.value = bruto > 0 ? String(+(bruto * taxaPadrao / 100).toFixed(2)).replace('.', ',') : '';
      const p = produto(Number(f.produto_id.value)); const q = num(f.quantidade.value) || 0;
      $('#total-venda', el).innerHTML = `Você recebe <b>${R(bruto - (num(f.taxa.value) || 0))}</b>${q > p.estoque ? `<br><span class="atencao">Só há ${N(p.estoque)} em estoque; o estoque vai ficar negativo (ok para encomenda).</span>` : ''}`;
    };
    f.addEventListener('input', (e) => { if (e.target.name === 'taxa') taxaManual = true; tot(); });
    f.produto_id.addEventListener('change', () => { sugerir(); tot(); });
    f.addEventListener('change', tot);
    sugerir(); tot();
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = dadosForm(f);
      const row = { produto_id: Number(d.produto_id), data: d.data, quantidade: num(d.quantidade), preco_unitario: num(d.preco_unitario),
        desconto: num(d.desconto) || 0, taxa: num(d.taxa) || 0, canal: d.canal, pagamento: d.pagamento, cliente: d.cliente.trim() || null };
      if (!(row.quantidade > 0) || !(row.preco_unitario >= 0) || [row.desconto, row.taxa].some(Number.isNaN)) return aviso('Confira quantidade, preço, desconto e taxa.', true);
      const ok = await gravar(() => db().inserir('vendas', row), 'Venda lançada');
      if (ok) modal.fechar();
    });
  });
}

/* ---------- Financeiro ---------- */
function financeiroMes(m) {
  const vs = S.db.vendas.filter((v) => v.data.startsWith(m));
  const bruto = vs.reduce((s, v) => s + v.quantidade * v.preco_unitario, 0);
  const desconto = vs.reduce((s, v) => s + Number(v.desconto || 0), 0);
  const taxas = vs.reduce((s, v) => s + Number(v.taxa || 0), 0);
  const liquida = bruto - desconto - taxas;
  const cmv = vs.reduce((s, v) => s + v.quantidade * Number(v.custo_unitario || 0), 0);
  const despesas = S.db.despesas.filter((d) => d.data.startsWith(m)).reduce((s, d) => s + Number(d.valor), 0);
  const compras = S.db.compras.filter((c) => c.data.startsWith(m)).reduce((s, c) => s + Number(c.valor_total), 0);
  const unidades = vs.reduce((s, v) => s + v.quantidade, 0);
  return { vs, bruto, desconto, taxas, liquida, cmv, despesas, compras, unidades, lucro: liquida - cmv - despesas, caixa: liquida - compras - despesas };
}
// Saldo de caixa: parte da contagem mais recente e soma o que aconteceu DEPOIS do dia dela.
function saldoCaixa() {
  const cx = (S.db.caixa || []).slice().sort((a, b) => a.data.localeCompare(b.data) || a.id - b.id);
  const contagem = cx.filter((c) => c.tipo === 'Contagem').pop() || null;
  const desde = contagem ? contagem.data : '';
  const depois = (x) => x.data > desde;
  const entradas = S.db.vendas.filter(depois).reduce((s, v) => s + v.quantidade * v.preco_unitario - v.desconto - v.taxa, 0);
  const compras = S.db.compras.filter(depois).reduce((s, c) => s + Number(c.valor_total), 0);
  const despesas = S.db.despesas.filter(depois).reduce((s, d) => s + Number(d.valor), 0);
  const aportes = cx.filter((c) => c.tipo === 'Aporte' && depois(c)).reduce((s, c) => s + Number(c.valor), 0);
  const retiradas = cx.filter((c) => c.tipo === 'Retirada' && depois(c)).reduce((s, c) => s + Number(c.valor), 0);
  const base = contagem ? Number(contagem.valor) : 0;
  return { contagem, base, entradas, compras, despesas, aportes, retiradas, saldo: base + entradas + aportes - compras - despesas - retiradas, lista: cx.reverse() };
}
function cartaoCaixa() {
  if (S.semCaixa) return `<section class="cartao"><h2>Saldo em caixa</h2><p class="ajuda">Para usar o saldo de caixa, rode uma vez no SQL Editor do Supabase o arquivo <b>gestao/supabase/migracoes/2026-12-21-caixa.sql</b> e recarregue a página.</p></section>`;
  const c = saldoCaixa();
  return `<section class="cartao">
    <div class="cabeca com-acao" style="margin:0 0 .4rem"><h2>Saldo em caixa</h2>
      <div class="botoes"><button class="btn sec pequeno" data-acao="caixa-mov">Aporte ou retirada</button><button class="btn pequeno" data-acao="caixa-contar">Informar saldo do caixa</button></div></div>
    <p class="saldo ${c.saldo < 0 ? 'neg' : ''}">${R(c.saldo)}</p>
    ${c.contagem ? `<div class="dre">
      <span>Contagem de ${dataBR(c.contagem.data)}</span><b>${R(c.base)}</b>
      <span>+ Vendas recebidas depois</span><b>${R(c.entradas)}</b>
      ${c.aportes ? `<span>+ Aportes</span><b>${R(c.aportes)}</b>` : ''}
      <span>− Compras de insumos</span><b>${R(c.compras)}</b>
      <span>− Outras despesas</span><b>${R(c.despesas)}</b>
      ${c.retiradas ? `<span>− Retiradas</span><b>${R(c.retiradas)}</b>` : ''}
    </div>` : '<p class="ajuda">Ainda sem contagem: o saldo acima soma todo o histórico. Clique em "Informar saldo do caixa" e digite quanto há hoje.</p>'}
    <p class="ajuda">A contagem vale para o fim daquele dia: entram no saldo só os lançamentos dos dias seguintes. Quando conferir o caixa de novo, informe outra contagem e o saldo recomeça dela.</p>
    ${c.lista.length ? `<div class="tabela-rolagem"><table class="tabela">
      <thead><tr><th>Data</th><th>Tipo</th><th class="dir">Valor</th><th></th></tr></thead>
      <tbody>${c.lista.slice(0, 12).map((x) => `<tr><td>${dataBR(x.data)}</td><td>${esc(x.tipo)}${x.descricao ? `<br><small>${esc(x.descricao)}</small>` : ''}</td><td class="dir">${R(x.valor)}</td><td><button class="link" data-acao="excluir" data-tabela="caixa" data-id="${x.id}">excluir</button></td></tr>`).join('')}</tbody></table></div>` : ''}
  </section>`;
}
function formCaixa(contar) {
  modal.abrir(`
  <form id="f-caixa" class="form">
    <div class="form-topo"><h2>${contar ? 'Informar saldo do caixa' : 'Aporte ou retirada'}</h2><button type="button" class="fechar" data-acao="fechar" aria-label="Fechar">×</button></div>
    <p class="ajuda">${contar ? 'Digite quanto dinheiro da Affage existe hoje (conta, carteira, Pix). O saldo passa a partir deste valor.' : 'Aporte: dinheiro seu que entrou na Affage. Retirada: dinheiro que saiu da Affage para você.'}</p>
    ${contar ? '<input type="hidden" name="tipo" value="Contagem">' : campoSel('Tipo', 'tipo', opcoes(['Aporte', 'Retirada'], 'Aporte'))}
    <div class="duas">
      ${campo('Data', 'data', hoje(), 'type="date" required')}
      ${campoNum('Valor (R$)', 'valor', '', 'required')}
    </div>
    ${campo('Observação (opcional)', 'descricao', '')}
    <div class="form-botoes"><button type="button" class="btn sec" data-acao="fechar">Cancelar</button><button class="btn">Salvar</button></div>
  </form>`, (el) => {
    const f = $('#f-caixa', el);
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = dadosForm(f); const row = { tipo: d.tipo, data: d.data, valor: num(d.valor), descricao: d.descricao.trim() || null };
      if (!(row.valor >= 0)) return aviso('Informe o valor.', true);
      const ok = await gravar(() => db().inserir('caixa', row), contar ? 'Saldo do caixa registrado' : 'Lançamento salvo');
      if (ok) modal.fechar();
    });
  });
}

let mesFin = null;
TELAS.financeiro = () => {
  mesFin = mesFin || mesAtual();
  const f = financeiroMes(mesFin);
  const porProduto = {};
  f.vs.forEach((v) => { const k = v.produto_id; const o = (porProduto[k] = porProduto[k] || { q: 0, rec: 0, custo: 0 }); o.q += v.quantidade; o.rec += v.quantidade * v.preco_unitario - v.desconto - v.taxa; o.custo += v.quantidade * (v.custo_unitario || 0); });
  const desp = S.db.despesas.filter((d) => d.data.startsWith(mesFin)).sort((a, b) => b.data.localeCompare(a.data));
  const primeiro = [...S.db.vendas, ...S.db.despesas, ...S.db.compras].map((x) => x.data.slice(0, 7)).sort()[0] || mesAtual();
  const meses = mesesAte(mesAtual(), 12).filter((m) => m >= primeiro);
  return `
  <section class="cabeca com-acao">
    <div><p class="eyebrow">Resumo</p><h1>Financeiro</h1></div>
    <button class="btn" data-acao="nova-despesa">Registrar despesa</button>
  </section>
  ${cartaoCaixa()}
  ${seletorMes('mes-fin', mesFin)}
  <section class="cartao">
    <h2>${esc(mesBR(mesFin))}</h2>
    <div class="dre">
      <span>Vendas (preço cheio)</span><b>${R(f.bruto)}</b>
      <span>− Descontos</span><b>${R(f.desconto)}</b>
      <span>− Taxas</span><b>${R(f.taxas)}</b>
      <span class="total">= Recebido</span><b class="total">${R(f.liquida)}</b>
      <span>− Custo dos produtos vendidos</span><b>${R(f.cmv)}</b>
      <span>− Outras despesas</span><b>${R(f.despesas)}</b>
      <span class="total">= Lucro estimado</span><b class="total ${f.lucro < 0 ? 'neg' : ''}">${R(f.lucro)}</b>
    </div>
    <p class="ajuda">O custo dos produtos já inclui sua hora de trabalho e o rateio. Então o lucro é o que sobra depois de pagar você.</p>
    <div class="dre">
      <span>Recebido</span><b>${R(f.liquida)}</b>
      <span>− Compras de insumos</span><b>${R(f.compras)}</b>
      <span>− Outras despesas</span><b>${R(f.despesas)}</b>
      <span class="total">= Caixa do mês</span><b class="total ${f.caixa < 0 ? 'neg' : ''}">${R(f.caixa)}</b>
    </div>
    <p class="ajuda">O caixa mostra o dinheiro que entrou e saiu de fato. Em mês de compra grande de insumos ele fica negativo, e tudo bem.</p>
  </section>

  <section class="cartao">
    <h2>Por produto</h2>
    ${!Object.keys(porProduto).length ? '<p class="mudo">Sem vendas no mês.</p>' : `<div class="tabela-rolagem"><table class="tabela">
      <thead><tr><th>Produto</th><th class="dir">Unid.</th><th class="dir">Recebido</th><th class="dir">Sobra</th></tr></thead>
      <tbody>${Object.entries(porProduto).sort((a, b) => b[1].rec - a[1].rec).map(([id, o]) => `<tr><td>${esc(produto(Number(id))?.nome)}</td><td class="dir">${N(o.q)}</td><td class="dir">${R(o.rec)}</td><td class="dir ${o.rec - o.custo < 0 ? 'neg' : ''}">${R(o.rec - o.custo)}</td></tr>`).join('')}</tbody></table></div>`}
  </section>

  <section class="cartao">
    <h2>Despesas do mês</h2>
    ${!desp.length ? '<p class="mudo">Nenhuma despesa lançada.</p>' : `<div class="tabela-rolagem"><table class="tabela">
      <thead><tr><th>Data</th><th>Descrição</th><th class="dir">Valor</th><th></th></tr></thead>
      <tbody>${desp.map((d) => `<tr><td>${dataBR(d.data)}</td><td>${esc(d.descricao)}<br><small>${esc(d.categoria)}</small></td><td class="dir">${R(d.valor)}</td><td><button class="link" data-acao="excluir" data-tabela="despesas" data-id="${d.id}">excluir</button></td></tr>`).join('')}</tbody></table></div>`}
  </section>

  <section class="cartao">
    <h2>Últimos 12 meses</h2>
    <div class="tabela-rolagem"><table class="tabela">
      <thead><tr><th>Mês</th><th class="dir">Recebido</th><th class="dir">Lucro est.</th><th class="dir">Caixa</th></tr></thead>
      <tbody>${meses.slice().reverse().map((m) => { const x = financeiroMes(m); return `<tr><td>${mesCurto(m)}</td><td class="dir">${R(x.liquida)}</td><td class="dir ${x.lucro < 0 ? 'neg' : ''}">${R(x.lucro)}</td><td class="dir ${x.caixa < 0 ? 'neg' : ''}">${R(x.caixa)}</td></tr>`; }).join('')}</tbody>
    </table></div>
  </section>`;
};

function formDespesa() {
  modal.abrir(`
  <form id="f-despesa" class="form">
    <div class="form-topo"><h2>Registrar despesa</h2><button type="button" class="fechar" data-acao="fechar" aria-label="Fechar">×</button></div>
    <p class="ajuda">Para gastos que não são insumo: frete de envio, inscrição em feira, anúncio, ferramenta. Compra de insumo se lança em Insumos.</p>
    ${campo('Descrição', 'descricao', '', 'required')}
    <div class="duas">
      ${campo('Data', 'data', hoje(), 'type="date" required')}
      ${campoNum('Valor (R$)', 'valor', '', 'required')}
    </div>
    ${campoSel('Categoria', 'categoria', opcoes(CATEGORIAS_DESPESA, 'Outro'))}
    <div class="form-botoes"><button type="button" class="btn sec" data-acao="fechar">Cancelar</button><button class="btn">Lançar despesa</button></div>
  </form>`, (el) => {
    const f = $('#f-despesa', el);
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = dadosForm(f); const row = { descricao: d.descricao.trim(), data: d.data, valor: num(d.valor), categoria: d.categoria };
      if (!(row.valor >= 0)) return aviso('Informe o valor.', true);
      const ok = await gravar(() => db().inserir('despesas', row), 'Despesa lançada');
      if (ok) modal.fechar();
    });
  });
}

/* ---------- Ajustes ---------- */
TELAS.ajustes = () => {
  const p = P();
  return `
  <section class="cabeca"><p class="eyebrow">Configuração</p><h1>Ajustes</h1></section>
  <form id="f-param" class="cartao form">
    <h2>Como o preço é calculado</h2>
    <div class="duas">
      ${campoR('Valor da sua hora de trabalho (R$)', 'valor_hora', p.valor_hora)}
      ${campoNum('Margem padrão (% do preço)', 'margem_padrao', p.margem_padrao)}
      ${campoNum('Taxas de venda (% do preço)', 'taxa_padrao', p.taxa_padrao)}
      ${campoR('Rateio de custos fixos (R$ por unidade)', 'rateio_por_unidade', p.rateio_por_unidade)}
    </div>
    <p class="ajuda"><b>Preço sugerido = custo ÷ (1 − margem − taxas).</b> Exemplo: custo R$ 30, margem 40% e taxas 5% dão 30 ÷ 0,55 = R$ 54,55. Assim os 40% sobram depois de pagar as taxas.<br>
    Rateio: some gastos fixos do mês que não entram na receita (gás, energia, embalagens genéricas, assinaturas) e divida pelas unidades que você costuma fazer no mês.<br>
    Mudar esses valores muda o custo de hoje, mas não altera vendas e produções já lançadas.</p>
    <div class="form-botoes"><button class="btn">Salvar parâmetros</button></div>
  </form>

  <section class="cartao">
    <h2>Quem pode entrar</h2>
    <p class="ajuda">Só e-mails desta lista conseguem ver ou lançar dados, sempre com login do Google.${S.admin ? '' : ' Apenas administradores podem mudar a lista.'}</p>
    <ul class="membros">${S.db.membros.map((m) => `<li><span><b>${esc(m.nome || m.email)}</b><br><small>${esc(m.email)}${m.admin ? ' · administra' : ''}</small></span>
      ${S.admin && m.email !== S.email ? `<button class="link" data-acao="membro-excluir" data-email="${esc(m.email)}">remover</button>` : ''}</li>`).join('')}</ul>
    ${S.admin ? `<form id="f-membro" class="form linha-form">
      ${campo('E-mail Google', 'email', '', 'type="email" required')}
      ${campo('Nome', 'nome', '')}
      <label class="campo check"><input type="checkbox" name="admin"><span>Pode administrar</span></label>
      <button class="btn sec">Adicionar</button>
    </form>` : ''}
  </section>

  <section class="cartao">
    <h2>Cópia de segurança</h2>
    <p class="ajuda">Baixa todos os dados num arquivo. Vale fazer uma vez por mês e guardar na pasta da Affage.</p>
    <button class="btn sec" data-acao="backup">Baixar cópia (JSON)</button>
  </section>
  <p class="mudo rodape">${S.modo === 'demo' ? 'Modo demonstração.' : `Conectado como ${esc(S.email)}.`} <button class="link" data-acao="sair">${S.modo === 'demo' ? '' : 'Sair'}</button></p>`;
};

/* ---------------------------------------------------------------------
   Eventos globais
   --------------------------------------------------------------------- */
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-acao]'); if (!el) return;
  const a = el.dataset.acao; const id = el.dataset.id ? Number(el.dataset.id) : null;
  switch (a) {
    case 'fechar': modal.fechar(); break;
    case 'nova-venda': formVenda(); break;
    case 'nova-producao': formProducao(); break;
    case 'nova-compra': formCompra(); break;
    case 'nova-despesa': formDespesa(); break;
    case 'caixa-contar': formCaixa(true); break;
    case 'caixa-mov': formCaixa(false); break;
    case 'produto-novo': formProduto(); break;
    case 'produto-abrir': formProduto(produto(id)); break;
    case 'insumo-novo': formInsumo(); break;
    case 'insumo-abrir': formInsumo(insumo(id)); break;
    case 'excluir': {
      const nomes = { compras: 'esta compra', producoes: 'esta produção', vendas: 'esta venda', despesas: 'esta despesa', caixa: 'este lançamento de caixa' };
      if (confirm(`Excluir ${nomes[el.dataset.tabela]}? ${el.dataset.tabela === 'caixa' ? '' : 'O efeito no estoque será desfeito.'}`)) gravar(() => db().excluir(el.dataset.tabela, id), 'Lançamento excluído');
      break;
    }
    case 'membro-excluir':
      if (confirm(`Remover ${el.dataset.email}? A pessoa perde o acesso.`)) gravar(() => db().excluir('membros', el.dataset.email), 'Acesso removido');
      break;
    case 'csv-vendas': {
      const vs = S.db.vendas.filter((v) => v.data.startsWith(mesVendas)).sort((x, y) => x.data.localeCompare(y.data));
      baixar(`affage-vendas-${mesVendas}.csv`, csv([['Data', 'Produto', 'Quantidade', 'Preço unitário', 'Desconto', 'Taxa', 'Recebido', 'Custo unitário', 'Canal', 'Pagamento', 'Cliente'],
        ...vs.map((v) => [dataBR(v.data), produto(v.produto_id)?.nome, v.quantidade, v.preco_unitario, v.desconto, v.taxa, +(v.quantidade * v.preco_unitario - v.desconto - v.taxa).toFixed(2), +Number(v.custo_unitario || 0).toFixed(2), v.canal, v.pagamento, v.cliente])]), 'text/csv;charset=utf-8');
      break;
    }
    case 'backup': baixar(`affage-gestao-backup-${hoje()}.json`, JSON.stringify({ gerado_em: new Date().toISOString(), ...S.db }, null, 2), 'application/json'); break;
    case 'sair': if (S.sb) { await S.sb.auth.signOut(); location.reload(); } break;
    case 'entrar': entrarGoogle(); break;
    case 'demo-reset': if (confirm('Apagar o que você testou e voltar aos dados de exemplo?')) { localStorage.removeItem(DEMO_KEY); Demo.carregar(); await recarregar(); render(); } break;
  }
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'busca-insumo') { filtroInsumo = e.target.value; const pos = e.target.selectionStart; render(); const b = $('#busca-insumo'); b.focus(); b.setSelectionRange(pos, pos); }
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'mes-vendas') { mesVendas = e.target.value; render(); }
  if (e.target.id === 'mes-fin') { mesFin = e.target.value; render(); }
});
document.addEventListener('submit', async (e) => {
  if (e.target.id === 'f-param') {
    e.preventDefault();
    const d = dadosForm(e.target);
    const row = { valor_hora: num(d.valor_hora) || 0, margem_padrao: num(d.margem_padrao) || 0, taxa_padrao: num(d.taxa_padrao) || 0, rateio_por_unidade: num(d.rateio_por_unidade) || 0 };
    if (Object.values(row).some(Number.isNaN)) return aviso('Confira os números.', true);
    if (row.margem_padrao + row.taxa_padrao >= 100) return aviso('Margem + taxas precisam ficar abaixo de 100%.', true);
    gravar(() => db().atualizar('parametros', 1, row), 'Parâmetros salvos');
  }
  if (e.target.id === 'f-membro') {
    e.preventDefault();
    const d = dadosForm(e.target);
    gravar(() => db().inserir('membros', { email: d.email.trim().toLowerCase(), nome: d.nome.trim() || null, admin: !!e.target.admin.checked }), 'Acesso liberado');
  }
});
window.addEventListener('hashchange', () => { modal.fechar(); render(); window.scrollTo(0, 0); });

/* ---------------------------------------------------------------------
   Login e início
   --------------------------------------------------------------------- */
function telaLogin(msg = '') {
  $('#abas').hidden = true; $('#usuario').innerHTML = '';
  $('#app').innerHTML = `<section class="login">
    <img src="../assets/logo/logo_affage.svg" alt="Affage Bem Estar">
    <p class="eyebrow">Gestão</p>
    <h1>Custos, preço, estoque e vendas</h1>
    ${msg ? `<p class="login-msg">${msg}</p>` : ''}
    <button class="btn google" data-acao="entrar">Entrar com Google</button>
    <p class="mudo">Acesso só para e-mails autorizados.</p>
  </section>`;
}
async function entrarGoogle() {
  const { error } = await S.sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
  if (error) aviso(traduzErro(error), true);
}

async function iniciarComSessao(session) {
  S.email = (session.user.email || '').toLowerCase();
  const { data: membro, error } = await S.sb.rpc('eh_membro');
  if (error) { telaLogin('Não consegui falar com o banco: ' + esc(error.message)); return; }
  if (!membro) {
    telaLogin(`O e-mail <b>${esc(S.email)}</b> ainda não está autorizado. Peça a quem administra para incluir você em Ajustes.`);
    $('#app .login').insertAdjacentHTML('beforeend', '<button class="link" data-acao="sair">Sair desta conta</button>');
    return;
  }
  const { data: adm } = await S.sb.rpc('eh_admin'); S.admin = !!adm;
  await abrirApp();
}
async function abrirApp() {
  try { await recarregar(); }
  catch (e) { console.error(e); $('#app').innerHTML = `<p class="vazio">Erro ao carregar os dados: ${esc(traduzErro(e))}</p>`; return; }
  $('#abas').hidden = false;
  $('#usuario').innerHTML = S.modo === 'demo' ? '<span class="selo">demonstração</span>' : `<span title="${esc(S.email)}">${esc(S.email.split('@')[0])}</span>`;
  render();
}

async function iniciar() {
  const cfg = window.AFFAGE_CONFIG || {};
  if (!cfg.supabaseUrl || !cfg.supabaseKey) {
    S.modo = 'demo'; S.email = 'voce@exemplo.com'; S.admin = true;
    $('#faixa-demo').hidden = false;
    Demo.carregar(); await abrirApp(); return;
  }
  S.modo = 'supabase';
  S.sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  let iniciado = false;
  S.sb.auth.onAuthStateChange((ev, session) => {
    if (ev === 'SIGNED_OUT') { iniciado = false; telaLogin(); return; }
    if (session && !iniciado && (ev === 'SIGNED_IN' || ev === 'INITIAL_SESSION')) { iniciado = true; setTimeout(() => iniciarComSessao(session), 0); }
    if (!session && ev === 'INITIAL_SESSION') telaLogin();
  });
}

// ganchos para testes automatizados
window.__affage = { custoProduto, arredonda90, num, financeiroMes, S };
iniciar();
})();
