/* Vitrine da loja: textos do catálogo publicado (index.html da raiz).
   Preço em centavos. "estoque" aqui é número de EXEMPLO: na loja real,
   preço e estoque virão do sistema de gestão. */
window.AFFAGE_COLECOES = [
  { id: 'entre-momentos', nome: 'Entre Momentos', frase: 'Seis velas para os intervalos do dia.',
    texto: 'Cada uma nomeia um gesto: desacelerar, ativar, acolher, aprofundar, reequilibrar, pausar.' },
  { id: 'memorias-afetivas', nome: 'Memórias Afetivas', frase: 'Um cheiro que já esteve aqui antes.',
    texto: 'Doces, frutas e festas que a memória guarda.' },
  { id: 'janela-aberta', nome: 'Janela Aberta', frase: 'Uma janela aberta, sem sair do lugar.',
    texto: 'A mata, o pomar e o campo florido dentro de casa.' },
  { id: 'sensacoes', nome: 'Sensações', frase: 'Antes do nome, a sensação.',
    texto: 'Velas para sentir no ar: frescor, maciez ou calor. A primeira é de calor.' }
];

window.AFFAGE_PRODUTOS = [
  { id: 'desacelerar', nome: 'Desacelerar', colecao: 'entre-momentos', preco: 6990, estoque: 4, notas: 'lavanda e camomila', frase: 'Diminuir o ritmo aos poucos, sem forçar silêncio.', alt: 'Vela Desacelerar acesa, cera lilás, ao lado de camomila.' },
  { id: 'ativar', nome: 'Ativar', colecao: 'entre-momentos', preco: 6990, estoque: 3, notas: 'cítricos frescos (mandarina e canela) e ervas verdes', frase: 'Um gesto simples que organiza o espaço e traz clareza.', alt: 'Vela Ativar acesa, cera amarelo-clara, com ervas verdes.' },
  { id: 'acolher', nome: 'Acolher', colecao: 'entre-momentos', preco: 6990, estoque: 2, notas: 'âmbar, baunilha e ginger lily', frase: 'Acolher é permanecer. Sem pressa, sem expectativa.', alt: 'Vela Acolher acesa, cera creme, com fava de baunilha e resina de âmbar.' },
  { id: 'aprofundar', nome: 'Aprofundar', colecao: 'entre-momentos', preco: 6990, estoque: 0, notas: 'madeiras e resinas profundas: cedro, cascas e folhas, breu branco', frase: 'Aprofundar não é buscar. É permitir que o que já está presente se revele.', alt: 'Vela Aprofundar acesa, cera caramelo, com resinas.' },
  { id: 'reequilibrar', nome: 'Reequilibrar', colecao: 'entre-momentos', preco: 6990, estoque: 3, notas: 'brisa limpa e água fresca: bambu e oceano azul', frase: 'Reequilibrar é abrir espaço novamente.', alt: 'Vela Reequilibrar acesa, cera verde-água, sobre pedra junto à água.' },
  { id: 'pausar', nome: 'Pausar', colecao: 'entre-momentos', preco: 6990, estoque: 5, notas: 'chá branco e flor de jasmim', frase: 'Pausar não é interromper. É reconhecer o intervalo e permanecer nele.', alt: 'Vela Pausar acesa, cera marfim, com folhas de chá.' },
  { id: 'morango-com-champagne', nome: 'Morango com Champagne', colecao: 'memorias-afetivas', preco: 6990, estoque: 2, alt: 'Vela Morango com Champagne acesa, cera vermelha, entre morangos e taças.' },
  { id: 'caramelo-com-mel', nome: 'Caramelo com Mel', colecao: 'memorias-afetivas', preco: 6990, estoque: 1, alt: 'Vela Caramelo com Mel acesa, cera âmbar, entre caramelos e mel.' },
  { id: 'gingerbread-man-cookies', nome: 'Gingerbread Man Cookies', colecao: 'memorias-afetivas', preco: 6990, estoque: 0, alt: 'Vela Gingerbread Man Cookies acesa, cera dourada, entre biscoitos de gengibre.' },
  { id: 'cafe-e-chocolate', nome: 'Café e Chocolate', colecao: 'memorias-afetivas', preco: 6990, estoque: 3, alt: 'Vela Café e Chocolate acesa, cera marrom, com grãos de café e pedaços de chocolate.' },
  { id: 'respiro-da-mata', nome: 'Respiro da Mata', colecao: 'janela-aberta', preco: 6990, estoque: 2, notas: 'ervas verdes', alt: 'Vela Respiro da Mata com tampa de madeira, entre ervas frescas e musgo.' },
  { id: 'pomar-dourado', nome: 'Pomar Dourado', colecao: 'janela-aberta', preco: 6990, estoque: 3, notas: 'mandarina e canela', alt: 'Vela Pomar Dourado com tampa de madeira, entre mexericas e canela.' },
  { id: 'flores-silvestres', nome: 'Flores Silvestres', colecao: 'janela-aberta', preco: 6990, estoque: 2, notas: 'botanicals', alt: 'Vela Flores Silvestres acesa, cera rosada, ao lado de flores do campo.' },
  { id: 'cipreste-japones', nome: 'Cipreste Japonês', colecao: 'janela-aberta', preco: 6990, estoque: 2, alt: 'Vela Cipreste Japonês acesa, cera verde, com ramos de cipreste e pinhas.' },
  { id: 'beterraba-e-patchouli', nome: 'Beterraba e Patchouli', colecao: 'sensacoes', preco: 6990, estoque: 4, alt: 'Vela Beterraba e Patchouli acesa, cera rosa-avermelhada, ao lado de uma beterraba.' }
];

/* Ponto de partida do que se edita em Bastidores. Tudo aqui é EXEMPLO, a definir com a Paula.
   Datas no formato local "AAAA-MM-DDTHH:MM"; dia(n) = daqui a n dias. */
window.AFFAGE_PADRAO = (dia) => ({
  envio: {
    confeccao: 10,        // dias úteis para fazer uma vela por encomenda
    postagem: 2,          // dias úteis para postar depois de pronta
    pesoVela: 230,        // g, vela com pote e caixa (informado pela Paula em 22/12/2026)
    // Embalagem de envio SUPOSTA: peso em g, medidas externas em cm
    caixas: [
      { velas: 2, peso: 120, c: 20, l: 13, a: 11 },
      { velas: 4, peso: 180, c: 20, l: 20, a: 11 },
      { velas: 6, peso: 240, c: 28, l: 20, a: 11 },
      { velas: 12, peso: 380, c: 28, l: 20, a: 18 }
    ]
  },
  destaques: ['cafe-e-chocolate', 'desacelerar', 'cipreste-japones', 'beterraba-e-patchouli'],
  promocoes: [
    { id: 'p1', nome: 'Morango com Champagne a R$ 59,90', alvo: 'item:morango-com-champagne', tipo: 'preco', valor: 5990, inicio: dia(-1), fim: dia(6), ativo: true },
    { id: 'p2', nome: 'Semana Janela Aberta', alvo: 'colecao:janela-aberta', tipo: 'pct', valor: 10, inicio: dia(7), fim: dia(14), ativo: true }
  ],
  kits: [
    { id: 'kit-trio-fim-de-dia', nome: 'Trio para o fim do dia', texto: 'Desacelerar, acolher, pausar. Três velas para encerrar o dia aos poucos.', velas: { desacelerar: 1, acolher: 1, pausar: 1 }, tipo: 'pct', valor: 10, foto: 'trio', ativo: true },
    { id: 'kit-entre-momentos', nome: 'Entre Momentos completa', texto: 'As seis velas da coleção, uma para cada intervalo do dia.', velas: { desacelerar: 1, ativar: 1, acolher: 1, aprofundar: 1, reequilibrar: 1, pausar: 1 }, tipo: 'pct', valor: 12, foto: 'abertura', ativo: true },
    { id: 'kit-mesa-posta', nome: 'Dupla mesa posta', texto: 'Café com chocolate e caramelo com mel, lado a lado.', velas: { 'cafe-e-chocolate': 1, 'caramelo-com-mel': 1 }, tipo: 'pct', valor: 0, foto: '', ativo: true }
  ],
  banners: [
    { id: 'b1', modelo: 'inteira', titulo: 'Acender marca o início de um tempo que é seu.', texto: 'Velas aromáticas feitas à mão, com blend de cera de coco 100% vegetal e essência premium.', botao: 'Ver as velas', destino: 'velas', foto: 'abertura', cor: 'cafe', inicio: '', fim: '', ativo: true },
    { id: 'b2', modelo: 'dividido', titulo: 'Café e Chocolate chegou às Memórias Afetivas', texto: 'Um cheiro que já esteve aqui antes.', botao: 'Conhecer a vela', destino: 'vela-cafe-e-chocolate', foto: 'banner-cafe', cor: 'memorias-afetivas', inicio: '', fim: '', ativo: true },
    { id: 'b3', modelo: 'dividido', titulo: 'Semana Janela Aberta', texto: 'A mata, o pomar e o campo florido dentro de casa, com 10% de desconto.', botao: 'Ver a coleção', destino: 'janela-aberta', foto: 'banner-cipreste', cor: 'janela-aberta', inicio: dia(7), fim: dia(14), ativo: true }
  ]
});
window.AFFAGE_FOTOS = { abertura: 'As seis velas Entre Momentos', trio: 'Trio Desacelerar, Acolher e Pausar', 'banner-cafe': 'Café e Chocolate, foto grande', 'banner-cipreste': 'Cipreste Japonês, foto grande', 'banner-beterraba': 'Beterraba e Patchouli, foto grande' };
window.AFFAGE_TAXA_EXEMPLO = 0.05;

/* Pacote estimado para n velas. Acima da maior caixa, divide em volumes. */
window.AFFAGE_PACOTE = (n, envio) => {
  const caixas = envio.caixas.slice().sort((a, b) => a.velas - b.velas), maior = caixas[caixas.length - 1];
  const volumes = Math.max(1, Math.ceil(n / maior.velas));
  const caixa = caixas.find((c) => c.velas >= Math.ceil(n / volumes));
  return { volumes, caixa, peso: n * envio.pesoVela + volumes * caixa.peso };
};

/* Frete SIMULADO dos Correios, por região do CEP (primeiro dígito) e peso do pacote.
   Na loja real o valor vem de uma cotação com este mesmo peso e estas medidas. */
window.AFFAGE_FRETE = (cep, pacote) => {
  const n = String(cep || '').replace(/\D/g, '');
  if (n.length !== 8) return [];
  const zona = { 0: 0, 1: 0, 2: 1, 3: 1, 8: 1, 4: 2, 7: 2, 9: 2, 5: 3, 6: 3 }[n[0]];
  const faixas = Math.max(0, Math.ceil(pacote.peso / 500) - 1);
  return [
    { id: 'pac', nome: 'Correios PAC', dias: [6, 8, 10, 14][zona], preco: [1890, 2490, 3190, 4290][zona] + faixas * [200, 300, 400, 550][zona] },
    { id: 'sedex', nome: 'Correios SEDEX', dias: [2, 3, 4, 6][zona], preco: [2990, 4290, 5890, 7990][zona] + faixas * [350, 550, 800, 1100][zona] }
  ];
};
