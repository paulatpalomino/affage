# Loja da Affage: do protótipo à loja aberta

Hoje esta pasta é um **protótipo**: pagamento, frete, estoque e prazos são simulados, e tudo fica no navegador de quem abre. Nada aqui fala com o banco da gestão nem com o Mercado Pago.

| Arquivo | Para quê | Estado |
|---|---|---|
| `index.html`, `loja.css`, `loja.js`, `produtos.js` | A loja que o cliente vê. Textos e exemplos ficam em `produtos.js` | Navegável, simulada |
| `bastidores.js` | Administração: pedidos, promoções, kits, banners, destaques, prazos e envio | Navegável, simulada |
| `supabase/loja.sql` | Tabelas, permissões e regras da loja no banco da gestão | Pronto e testado em banco local. **Não rodado no banco em uso** |
| `supabase/testar.sh` | Repete os testes de segurança e de conta em um banco local | Pronto |
| `rotinas/backup.sh`, `rotinas/backup-diario.yml` | Backup diário cifrado, com restauração de conferência | Script testado em banco local. Agendamento ainda não ligado |

## Regras de preço, kit e prazo

- **Promoção:** vale para todas as velas, uma coleção, uma vela ou um kit, com desconto em % ou preço final. Entra e sai sozinha na data e hora marcadas. Promoções não se somam: vale o menor preço no ar.
- **Kit:** desconto em % ou em R$ sobre a soma das velas. Nunca custa mais do que as velas separadas. Não tem estoque próprio: usa o das velas, e em Vendas vira uma linha por vela, com o desconto repartido.
- **Prazo:** confecção (só por encomenda) + postagem + Correios, em dias úteis. O pedido misto segue completo. A data prevista desconta fins de semana e feriados nacionais de data fixa. Feriados móveis e locais ainda não entram.
- **Pacote:** 230 g por vela com pote e caixa (informado pela Paula) mais a embalagem de envio, que é **suposta**. Tudo se muda em Bastidores > Prazos e envio.

## Segurança

- **Cartão:** os dados são digitados na página do Mercado Pago (Checkout Pro) e nunca passam pela loja.
- **Preço e total:** o servidor lê o preço no banco. Alterar o preço no navegador não muda a cobrança.
- **Pagamento:** o pedido só é dado como pago depois de o servidor conferir a assinatura do aviso (`x-signature`), consultar o pagamento na API e ver que o valor bate. Aviso repetido não lança a venda duas vezes. A página de retorno do cliente nunca confirma nada.
- **Banco:** quem visita a loja só recebe velas, kits e banners no ar, com preço e disponibilidade (até 5). Promoção futura não aparece. Custo, receitas, vendas, pedidos e clientes ficam fechados para membros da gestão.
- **Chaves:** a chave do Mercado Pago e a `service_role` ficam só nos segredos do Supabase. Nunca neste repositório, que é público.
- **Dados do cliente:** só o necessário para entregar. O acompanhamento usa um código impossível de adivinhar, não o número do pedido.
- **A fazer junto com o pagamento real:** limite de tentativas por visitante, política de segurança de conteúdo no servidor e verificação em duas etapas nas contas Google, GitHub, Supabase, Mercado Pago e Registro.br.

## Backup e atividade do banco

Todo dia às 4h17 (Brasília), a rotina consulta o banco, copia tudo, **restaura a cópia em um banco vazio e compara a contagem de cada tabela**. Só depois cifra e guarda por 35 dias. Se algo falhar, o GitHub avisa por e-mail. A mesma consulta diária dá atividade ao plano gratuito do Supabase, o que costuma evitar a pausa, sem garantia.

Para ligar (pode ser antes da loja, porque a gestão já tem dados reais):

1. Criar um repositório **privado** `affage-backup` com `backup.sh`, `simula-supabase.sql` e `backup-diario.yml` (este em `.github/workflows/`).
2. Gerar a chave com `age-keygen`. A parte pública (`age1...`) vira a variável `CHAVE_PUBLICA`. A parte secreta fica no gerenciador de senhas da Paula. **Sem ela, o backup não abre.**
3. No Supabase, Connect > Session pooler, copiar o endereço com a senha para o segredo `BANCO_URL`. O GitHub só alcança esse endereço, porque o direto usa IPv6.
4. Rodar uma vez à mão (Actions > Backup diário > Run workflow) e conferir.
5. Uma vez por mês, baixar um backup para o Mac, em `07-Affage`.

Para restaurar: `age -d -i chave.txt affage-AAAA-MM-DD.dump.age > affage.dump` e depois `pg_restore --no-owner --clean --if-exists --dbname="ENDEREÇO" affage.dump`. O backup cobre o esquema `public`. As contas de login são recriadas quando cada membro entra com o Google.

## O que falta para abrir

**Decisões da Paula**
- Caixas de envio, com peso e medidas (hoje são supostas).
- Prazo de postagem e prazo de produção das encomendas (o protótipo usa 2 e 10 dias úteis como exemplo).
- Nome, CPF ou CNPJ e endereço que aparecem na loja (Decreto 7.962/2013). Formalização e nota fiscal: com o contador.
- Domínio.

**Desenvolvimento**
1. Rodar `loja.sql` e ligar cada vela ao produto da gestão (`loja_produtos`).
2. Funções no Supabase: cotar frete, criar pedido, receber o aviso do Mercado Pago. Testar com as credenciais de teste.
3. Frete: a API dos Correios pode exigir contrato, e o manual só mostra cadastro de pessoa jurídica. O Melhor Envio aceita CPF, não cobra mensalidade e cota Correios. A confirmar no cadastro.
4. Na gestão: as telas de Bastidores (hoje simuladas), canal "Loja" na lista de canais e registro do frete. Hoje "Vendas" não tem campo de frete, e o frete recebido precisa entrar no caixa sem virar lucro.
5. Tempo limite para pedido não pago, e e-mails de confirmação e de rastreio.
6. **Hospedagem:** o GitHub Pages não permite usar o serviço gratuito para loja virtual (docs.github.com, "GitHub Pages limits"). A loja precisa de outra hospedagem, com o domínio próprio. Catálogo e gestão não mudam de lugar por causa disso.
7. Lugar para guardar as fotos enviadas em banners e kits (no protótipo elas ficam no navegador).
