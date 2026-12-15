# Affage · Gestão

Sistema simples de custos, preço, estoque e vendas da Affage (velas, sabonetes, home care, papelaria).

- **Endereço (depois de publicado):** https://paulatpalomino.github.io/affage/gestao/
- **Onde ficam os dados:** no Supabase (banco de dados), nunca neste repositório.
- **Quem entra:** só quem faz login com Google **e** está na lista de membros (tela Ajustes).
- Enquanto o `config.js` estiver vazio, o sistema abre em **modo demonstração**, com números inventados guardados só no navegador.

## O que o sistema faz

| Tela | Para quê |
|---|---|
| Painel | Vendas, lucro e caixa do mês; alertas de insumo acabando, produto sem estoque, preço abaixo do sugerido |
| Produtos e preço | Ficha técnica (receita de um lote + rendimento + minutos de trabalho), custo por unidade e preço sugerido |
| Insumos | Cadastro com custo por g, ml, unidade, cm ou folha; registro de compras (atualiza estoque e custo médio) |
| Produção | Lança lotes feitos: soma produto pronto e dá baixa nos insumos da receita |
| Vendas | Lança vendas: baixa no estoque, guarda o custo do momento para calcular o lucro; exporta CSV |
| Financeiro | Resumo do mês (recebido, custo do que foi vendido, despesas, lucro estimado e caixa) e últimos 12 meses |
| Ajustes | Valor da hora, margem padrão, taxas, rateio de custos fixos, lista de quem pode entrar, cópia de segurança |

**Fórmula do preço sugerido:** custo por unidade ÷ (1 − margem − taxas).
O custo por unidade = insumos da receita ÷ rendimento + (minutos do lote ÷ rendimento ÷ 60) × valor da hora + rateio.

---

## Passo a passo para ligar o sistema (uma vez só)

São cinco etapas. As contas e senhas são suas: o Claude não digita senha em lugar nenhum.

### 1. Criar o projeto no Supabase

1. Entre em https://supabase.com e crie uma conta (pode usar "Continue with GitHub").
2. Clique em **New project**.
   - Nome: `affage-gestao`
   - **Database Password:** clique em "Generate a password" e guarde no seu gerenciador de senhas. Você quase nunca vai usar, mas não perca.
   - Região: **South America (São Paulo)**.
   - Plano: **Free**.
   - Se aparecer alguma opção sobre "Data API", deixe ligada.
3. Espere uns 2 minutos até o projeto ficar pronto.

> Plano gratuito (conferido em 15/12/2026 na página de preços do Supabase; pode mudar): 500 MB de banco, 2 projetos ativos, e **o projeto pausa depois de cerca de uma semana sem uso**. Os dados não se perdem: basta entrar no painel do Supabase e clicar em "Restore". Usando o sistema algumas vezes por semana, ele não pausa.

### 2. Criar as tabelas

1. No menu da esquerda, abra **SQL Editor** e clique em **New query**.
2. Copie todo o conteúdo do arquivo [`supabase/schema.sql`](supabase/schema.sql) e cole.
3. Na **última linha**, troque `SEU_EMAIL_AQUI@gmail.com` pelo seu e-mail do Google (o que você vai usar para entrar).
4. Clique em **Run**. Deve aparecer "Success. No rows returned".

### 3. Criar o login do Google (Google Cloud)

1. Abra https://console.cloud.google.com e entre com sua conta Google.
2. No topo, crie um projeto novo chamado `Affage Gestao`.
3. No menu, procure **Google Auth Platform** e clique em **Get started**:
   - Nome do app: `Affage Gestão`; e-mail de suporte: o seu.
   - Público (Audience): **External**.
   - E-mail de contato: o seu. Aceite os termos e conclua.
4. Ainda em Google Auth Platform, abra **Data Access** e confira que estão `.../auth/userinfo.email`, `.../auth/userinfo.profile` e `openid` (adicione `openid` se faltar).
5. Abra **Clients** → **Create client**:
   - Tipo: **Web application**. Nome: `Affage Gestão`.
   - **Authorized JavaScript origins:** `https://paulatpalomino.github.io`
   - **Authorized redirect URIs:** o endereço que o Supabase mostra na etapa 4.2 abaixo (tem o formato `https://XXXX.supabase.co/auth/v1/callback`). Deixe esta aba aberta, pegue o endereço e volte.
   - Clique em **Create** e copie o **Client ID** e o **Client Secret**.
6. Em **Audience**, enquanto o app estiver em "Testing", só os e-mails listados em "Test users" conseguem entrar. Você pode: (a) adicionar ali você, seu irmão e quem mais usar; ou (b) clicar em **Publish app**. Para apps que só pedem e-mail e perfil, o Google em geral não exige verificação, mas confira o aviso que aparecer na tela.

### 4. Ligar o Google dentro do Supabase

1. No Supabase: **Authentication** → **Sign In / Providers** → **Google**.
2. Copie o **Callback URL** que aparece ali (é o que vai na etapa 3.5).
3. Ligue o Google, cole o **Client ID** e o **Client Secret** e salve.
4. Em **Authentication** → **URL Configuration**:
   - **Site URL:** `https://paulatpalomino.github.io/affage/gestao/`
   - **Redirect URLs:** adicione `https://paulatpalomino.github.io/affage/gestao/`

### 5. Conectar o site ao banco

1. No Supabase, clique em **Connect** (topo) ou vá em **Project Settings** → **API Keys**.
2. Copie a **Project URL** e a chave **publishable** (começa com `sb_publishable_`; se só houver a "anon", serve também).
3. Mande as duas para o Claude, ou edite o arquivo [`config.js`](config.js) direto no GitHub.
   Essas duas podem ficar públicas. **Nunca** use a chave `secret` nem a `service_role`.

Pronto: abra https://paulatpalomino.github.io/affage/gestao/, entre com o Google e, em **Ajustes**, adicione o e-mail do seu irmão.

---

## Uso no dia a dia

1. **Ajustes:** defina o valor da sua hora, a margem que quer e as taxas da maquininha (se houver).
2. **Insumos:** cadastre cada insumo com o que você pagou ("Paguei R$ 80 por 1000 g") e o estoque atual.
3. **Produtos e preço:** crie o produto, monte a receita de um lote e veja custo e preço sugerido.
4. A partir daí, lance **Compras**, **Produção** e **Vendas**. O estoque se ajusta sozinho.
5. Lançamentos não se editam: para corrigir, exclua e lance de novo (a exclusão desfaz o efeito no estoque).
6. Uma vez por mês, em **Ajustes**, baixe a cópia de segurança e guarde na pasta da Affage.

## Arquivos

- `index.html`, `app.css`, `app.js`: o sistema (HTML, CSS e JavaScript puros, sem etapa de build).
- `config.js`: endereço e chave pública do Supabase.
- `supabase/schema.sql`: tabelas, cálculos de estoque e regras de acesso (RLS).
- `vendor/supabase.js`: biblioteca oficial `@supabase/supabase-js` 2.120.1 (licença MIT, em `vendor/supabase-LICENSE`).
