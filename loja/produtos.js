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
  { id: 'cafe-e-chocolate', nome: 'Café e Chocolate', colecao: 'memorias-afetivas', preco: 6990, estoque: 3, alt: 'Vela Café e Chocolate, cera marrom, com grãos de café e pedaços de chocolate.' },
  { id: 'respiro-da-mata', nome: 'Respiro da Mata', colecao: 'janela-aberta', preco: 6990, estoque: 2, notas: 'ervas verdes', alt: 'Vela Respiro da Mata com tampa de madeira, entre ervas frescas e musgo.' },
  { id: 'pomar-dourado', nome: 'Pomar Dourado', colecao: 'janela-aberta', preco: 6990, estoque: 3, notas: 'mandarina e canela', alt: 'Vela Pomar Dourado com tampa de madeira, entre mexericas e canela.' },
  { id: 'flores-silvestres', nome: 'Flores Silvestres', colecao: 'janela-aberta', preco: 6990, estoque: 2, notas: 'botanicals', alt: 'Vela Flores Silvestres acesa, cera rosada, ao lado de flores do campo.' },
  { id: 'cipreste-japones', nome: 'Cipreste Japonês', colecao: 'janela-aberta', preco: 6990, estoque: 2, alt: 'Vela Cipreste Japonês acesa, cera verde, com ramos de cipreste e pinhas.' },
  { id: 'beterraba-e-patchouli', nome: 'Beterraba e Patchouli', colecao: 'sensacoes', preco: 6990, estoque: 4, alt: 'Vela Beterraba e Patchouli acesa, cera rosa-avermelhada, ao lado de uma beterraba.' }
];

/* Regras de EXEMPLO, a definir com a Paula antes de abrir. */
window.AFFAGE_REGRAS = {
  prazoEncomendaDias: 10,
  taxaExemplo: 0.05
};

/* Frete SIMULADO dos Correios, por região do CEP (primeiro dígito) e número de velas.
   Na loja real o valor vem de uma cotação com o peso e as medidas da caixa. */
window.AFFAGE_FRETE = (cep, velas) => {
  const n = String(cep || '').replace(/\D/g, '');
  if (n.length !== 8) return [];
  const zona = { 0: 0, 1: 0, 2: 1, 3: 1, 8: 1, 4: 2, 7: 2, 9: 2, 5: 3, 6: 3 }[n[0]];
  const extra = Math.max(0, velas - 2) * 300;
  return [
    { id: 'pac', nome: 'Correios PAC', dias: [6, 8, 10, 14][zona], preco: [1890, 2490, 3190, 4290][zona] + extra },
    { id: 'sedex', nome: 'Correios SEDEX', dias: [2, 3, 4, 6][zona], preco: [2990, 4290, 5890, 7990][zona] + extra }
  ];
};
