/* Conta de quem compra, simulada: entrar, criar conta, recuperar a senha e "Minha conta".
   Nenhuma senha é guardada nem conferida aqui, e nenhum e-mail sai. Na loja real quem cuida
   disso é o Supabase Auth, com e-mail confirmado (ver LIGAR-A-LOJA.md). */
{
const L = window.Loja, { $, esc, R, dataBR, T } = L;
const EXEMPLO = { nome: 'Cliente de Teste', email: 'cliente@exemplo.com', senha: 'exemplo-de-senha' };
let erros = {}, digitado = {}, carta = null, depois = '', apagando = false;
// O link do e-mail simulado precisa sobreviver à troca de tela; o resto recomeça
L.aoNavegar.push(() => { erros = {}; digitado = {}; apagando = false; if (location.hash !== '#nova-senha') carta = null; });
const conta = () => L.S.contas[L.S.logado];

const campo = (nome, rotulo, tipo, auto) => `<label><span>${rotulo}</span><input id="u-${nome}" name="${nome}" type="${tipo}" autocomplete="${auto}" value="${tipo === 'password' ? '' : esc(digitado[nome])}"${erros[nome] ? ` aria-invalid="true" aria-describedby="eu-${nome}"` : ''}>${erros[nome] ? `<small id="eu-${nome}">${erros[nome]}</small>` : ''}</label>`;
const senha = (rotulo, dica) => `<div class="senha">${campo('senha', rotulo, 'password', 'off')}<button type="button" class="texto" data-ver-senha aria-pressed="false">Mostrar senha</button>${dica ? '<p class="mudo pequeno">Pelo menos 8 caracteres. Uma frase curta funciona bem.</p>' : ''}</div>`;
const teste = '<p class="nota">Isto é um teste: não use uma senha sua. Nada do que você digitar como senha é guardado. <button type="button" class="texto" data-exemplo-conta>Preencher com um exemplo</button></p>';
const tela = (titulo, corpo) => `<section class="miolo acesso"><h1 tabindex="-1">${titulo}</h1>${corpo}</section>`;
const email = () => (carta ? `<div class="simulado carta" id="carta" tabindex="-1"><p class="mudo">E-mail simulado${carta.para ? ` para ${esc(carta.para)}` : ''}</p>${carta.corpo}</div>` : '');

T.entrar = () => (conta() ? T.conta() : tela('Entrar', `${teste}
  <form class="campos" id="f-entrar" novalidate>${campo('email', 'E-mail', 'email', 'off')}${senha('Senha')}
  ${erros.geral ? `<p class="falta" role="alert">${erros.geral}</p>` : ''}<div class="acoes"><button class="botao">Entrar</button><a href="#recuperar-senha">Esqueci minha senha</a></div></form>
  <p class="outra">Ainda não tem conta? <a href="#criar-conta">Criar conta</a></p><p class="mudo">A conta é opcional. Você também pode comprar sem ela.</p>`));
T['criar-conta'] = () => tela('Criar conta', carta ? `<p class="fala">Falta confirmar o e-mail.</p><p>Enviamos um link para ${esc(carta.para)}. Ele garante que a conta é sua.</p>${email()}` : `${teste}
  <form class="campos" id="f-criar" novalidate>${campo('nome', 'Nome', 'text', 'off')}${campo('email', 'E-mail', 'email', 'off')}${senha('Crie uma senha', true)}<div class="acoes"><button class="botao">Criar conta</button></div></form>
  <p class="outra">Já tem conta? <a href="#entrar">Entrar</a></p>`);
T['recuperar-senha'] = () => tela('Recuperar senha', carta ? `<p>Se houver uma conta com esse e-mail, o link para criar uma nova senha chega em alguns minutos. Ele vale por 1 hora e só funciona uma vez.</p><p>Não chegou? Olhe a caixa de spam ou <button type="button" class="texto" data-outro-email>tente outro e-mail</button>.</p>${email()}` : `
  <p>Escreva o e-mail da sua conta. Você recebe um link para criar uma nova senha.</p>
  <form class="campos" id="f-recuperar" novalidate>${campo('email', 'E-mail', 'email', 'off')}<div class="acoes"><button class="botao">Enviar link</button><a href="#entrar">Voltar para entrar</a></div></form>`);
T['nova-senha'] = () => tela('Criar nova senha', L.S.troca && L.S.contas[L.S.troca] ? `${teste}<p>Conta: ${esc(L.S.troca)}</p>
  <form class="campos" id="f-nova" novalidate>${senha('Nova senha', true)}<div class="acoes"><button class="botao">Salvar nova senha</button></div></form>` : '<p>Este link já foi usado ou venceu.</p><div class="acoes"><a class="botao" href="#recuperar-senha">Pedir outro link</a></div>');

T.conta = () => {
  const c = conta(); if (!c) return T.entrar();
  const S = L.S, meus = S.pedidos.filter((p) => p.conta === S.logado && p.situacao !== 'aguardando').reverse(), e = c.entrega;
  return `<section class="miolo"><div class="cabeca"><h1 tabindex="-1">Olá, ${esc(c.nome.split(' ')[0])}</h1><button class="texto" data-sair>Sair</button></div>
    <div class="fechar"><div><h2>Seus pedidos</h2>${meus.length ? `<ul class="linhas pedidos">${meus.map((p) => `<li><div><h3><a href="#pedido-${p.numero}">Pedido ${p.numero}</a></h3><p>${esc(p.itens.map((i) => `${i.q} ${L.nomeItem(i)}`).join(', '))}</p><p class="mudo">${dataBR(p.data)}. ${L.NOMES[p.situacao]}${p.previsao && !['cancelado', 'entregue'].includes(p.situacao) ? `, previsto para até ${dataBR(p.previsao)}` : ''}</p></div><p class="valor">${R(p.total)}</p></li>`).join('')}</ul>` : '<p style="margin-top:14px">Seus pedidos aparecem aqui.</p><div class="acoes"><a class="botao" href="#velas">Ver as velas</a></div>'}</div>
    <aside><h2>Seus dados</h2><p>${esc(c.nome)}<br>${esc(S.logado)}</p><p style="margin-top:14px">${e ? `${esc(e.rua)}${e.complemento ? ', ' + esc(e.complemento) : ''}<br>${esc(e.cidade)}, ${esc(e.uf)}, ${esc(e.cep)}` : '<span class="mudo">O endereço é guardado na primeira compra.</span>'}</p>
      <div class="acoes"><a href="#recuperar-senha">Trocar senha</a><button class="texto" data-excluir-conta>${apagando ? 'Confirmar exclusão da conta' : 'Excluir minha conta'}</button></div>${apagando ? '<p class="pequeno mudo">Os dados de acesso e o endereço são apagados. Os pedidos já feitos ficam no registro de vendas da Affage.</p>' : ''}</aside></div></section>`;
};

function entrar(em) {
  const S = L.S, c = S.contas[em]; S.logado = em;
  S.cliente = { ...S.cliente, nome: c.nome, email: em, ...(c.entrega || {}) };
  const para = depois || 'conta'; depois = ''; carta = null; L.guardar(); location.hash = para;
}
document.addEventListener('click', (ev) => {
  const a = ev.target.closest('a[data-depois]'); if (a) depois = a.dataset.depois;
  const b = ev.target.closest('button'); if (!b) return;
  const d = b.dataset, S = L.S;
  if ('verSenha' in d) { const i = $('#u-senha'), ver = i.type === 'password'; i.type = ver ? 'text' : 'password'; b.textContent = ver ? 'Esconder senha' : 'Mostrar senha'; b.setAttribute('aria-pressed', ver); return; }
  if ('exemploConta' in d) { for (const [k, v] of Object.entries(EXEMPLO)) if ($('#u-' + k)) $('#u-' + k).value = v; return; }
  if ('outroEmail' in d) { carta = null; L.desenhar(); $('#u-email').focus(); return; }
  if ('confirmar' in d) { const em = d.confirmar; S.contas[em].confirmada = true; entrar(em); L.avisar('E-mail confirmado. Conta criada.'); return; }
  if ('abrirTroca' in d) { S.troca = d.abrirTroca; L.guardar(); location.hash = 'nova-senha'; return; }
  if ('sair' in d) { S.logado = ''; S.cliente = {}; L.guardar(); location.hash = 'inicio'; return; }
  if ('excluirConta' in d) {
    if (!apagando) { apagando = true; L.redesenhar(); return; }
    delete S.contas[S.logado]; S.pedidos.forEach((p) => { if (p.conta === S.logado) p.conta = ''; }); S.logado = ''; S.cliente = {}; L.guardar(); location.hash = 'inicio';
  }
});
document.addEventListener('submit', (ev) => {
  const f = ev.target; if (!f.closest('.acesso')) return;
  const S = L.S, d = Object.fromEntries(new FormData(f)), em = (d.email || '').trim().toLowerCase(); erros = {}; digitado = { nome: d.nome, email: d.email };
  if ('nome' in d && !d.nome.trim()) erros.nome = 'Escreva seu nome.';
  if ('email' in d && !/^\S+@\S+\.\S+$/.test(em)) erros.email = 'Confira o e-mail. Ele precisa de @ e domínio.';
  if ('senha' in d && (f.id === 'f-entrar' ? !d.senha : d.senha.length < 8)) erros.senha = f.id === 'f-entrar' ? 'Escreva a senha.' : 'Use pelo menos 8 caracteres.';
  if (Object.keys(erros).length) { L.desenhar(); $('#u-' + Object.keys(erros)[0]).focus(); return; }
  if (f.id === 'f-entrar') {
    if (S.contas[em]?.confirmada) { entrar(em); return; }
    // A mesma resposta para conta inexistente e senha errada: não revela quem tem conta
    erros.geral = 'E-mail ou senha não conferem. Confira os dois ou recupere a senha.'; L.desenhar(); $('#u-email').focus(); return;
  }
  if (f.id === 'f-criar') {
    const ja = S.contas[em]?.confirmada;
    if (!ja) S.contas[em] = { nome: d.nome.trim(), confirmada: false };
    carta = { para: em, corpo: ja ? '<p>Alguém tentou criar uma conta com este e-mail, mas você já tem uma.</p><div class="acoes"><a class="botao" href="#entrar">Entrar</a><a href="#recuperar-senha">Recuperar a senha</a></div>' : `<p>Olá, ${esc(d.nome.trim().split(' ')[0])}. Confirme seu e-mail para abrir a conta na Affage.</p><div class="acoes"><button class="botao" data-confirmar="${esc(em)}">Confirmar e-mail</button></div>` };
  }
  if (f.id === 'f-recuperar') carta = S.contas[em]?.confirmada
    ? { para: em, corpo: `<p>Recebemos um pedido para trocar a senha da sua conta na Affage. Se não foi você, ignore este e-mail.</p><div class="acoes"><button class="botao" data-abrir-troca="${esc(em)}">Criar nova senha</button></div>` }
    : { corpo: `<p>Não há conta com ${esc(em)} neste teste, então nenhum e-mail sairia. A tela não conta isso ao visitante, para não revelar quem é cliente.</p><div class="acoes"><a href="#criar-conta">Criar uma conta de teste</a></div>` };
  if (f.id === 'f-nova') { const quem = S.troca; S.troca = ''; entrar(quem); L.avisar('Senha trocada. Você já está na sua conta.'); return; }
  L.guardar(); L.desenhar(); $('#carta')?.focus({ preventScroll: true }); $('#carta')?.scrollIntoView({ block: 'nearest' });
});
}
