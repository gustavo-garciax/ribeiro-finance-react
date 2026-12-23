# RibeiroFinance

Dashboard de finanças pessoais: quanto você tem, quanto entrou, quanto saiu e para onde foi o dinheiro. Os lançamentos podem ser digitados à mão ou importados do **Bradesco** via [Pluggy](https://pluggy.ai).

**Feito com:** React 19, Vite 8 (com React Compiler), React Router 7, Recharts, Supabase (Auth, Postgres, Storage e Edge Functions) e Pluggy.

## Sumário

- [Telas](#telas)
- [Recursos em todas as telas](#recursos-em-todas-as-telas)
- [Integração com o Bradesco](#integração-com-o-bradesco)
- [Como rodar](#como-rodar)
- [Banco de dados](#banco-de-dados)
- [Publicação](#publicação)
- [Estrutura do projeto](#estrutura-do-projeto)
- [Testes e scripts](#testes-e-scripts)
- [Segurança](#segurança)
- [Limitações conhecidas](#limitações-conhecidas)

## Telas

| Rota | Tela | Para que serve |
|---|---|---|
| `/login` | Login | Entrar ou criar conta |
| `/` | Visão geral | Resumo do mês, saldo e banco |
| `/lancamentos` | Lançamentos | Lista completa, com filtros |
| `/adicionar` e `/editar/:id` | Adicionar/Editar gasto | Formulário de lançamento |
| `/analises` | Análises | Gastos por categoria e por mês |
| `/metas` | Metas | Objetivos de economia |
| `/parcelas` | Parcelas | Compras parceladas |
| `/configuracoes` | Configurações | Categorias |

Sem login, qualquer rota leva para `/login`. Depois de entrar, o app abre na Visão geral. Ele também volta para ela quando você o abre pelo endereço ou retorna depois de 30 minutos ou mais fora, sem nada preenchido pela metade. Recarregar mantém a página atual.

### Login

- Abas **Entrar** e **Criar conta** (nome, e-mail e senha de pelo menos 6 caracteres).
- Botão para mostrar ou esconder a senha e mensagens de erro em português.
- Carrossel com 5 fotos, que troca a cada 5 segundos, pausa com o mouse em cima e respeita a opção "reduzir movimento" do sistema.
- Se o Supabase exigir confirmação de e-mail, a tela avisa para procurar o link.
- A sessão vale só para a aba aberta (`sessionStorage`): recarregar mantém o login, fechar a aba sai da conta.

### Visão geral (`/`)

De cima para baixo:

1. **Topo:** quando o app foi atualizado (pelo botão ou sozinho), de quando são os dados do banco, e os botões **Atualizar** (busca dados do banco) e **Adicionar gasto**.
2. **Avisos do banco:** só aparecem quando há algo a dizer: o que o botão Atualizar trouxe, falhas, atrasos e problemas da conexão.
3. **Quatro cartões com tendência**
   - **Saldo no Bradesco**, lido pela última atualização (não é editável), e quanto sobrou ou faltou no mês. O ícone de olho oculta o valor, e a escolha fica salva no navegador.
   - **Entradas** e **Gastos** do mês, comparados com o mesmo trecho do mês anterior.
   - **Parcelas do mês**, com quantas já foram pagas.
4. **Entradas e gastos:** total somado dia a dia no mês, com opção de ver em tabela.
5. **Gastos por categoria:** rosca e lista com valor e porcentagem, do mês ou de todo o período. Além das 6 maiores, o resto entra em *Outros*.
6. **Próximas parcelas** (as 4 próximas em aberto) e **Metas** (as 2 primeiras).
7. **Últimos lançamentos:** os 5 mais recentes, com botões de editar e apagar (com confirmação) e link para ver todos.
8. **Cartão Bradesco:** fatura atual e limite livre. Esses valores vêm na resposta do botão Atualizar e não ficam guardados no app.

### Lançamentos (`/lancamentos`)

- Navegação mês a mês.
- Resumo do mês: entrou, saiu, sobrou/faltou e número de lançamentos.
- Busca por descrição ou categoria, sem diferenciar maiúsculas nem acentos.
- Filtros por tipo (todos, gastos, entradas), categoria e origem (banco ou manual), com botão **Limpar filtros**.
- Lista agrupada por dia, com o saldo de cada dia.
- Painel lateral **Gastos por categoria**: clicar numa categoria filtra a lista.
- Os filtros ficam no endereço da página, então continuam depois de editar ou recarregar.

Um lançamento do Bradesco apagado **volta** na próxima atualização se ainda estiver dentro do período importado.

### Adicionar e editar gasto

- Campos: valor, descrição, categoria e data (hoje, por padrão).
- O lançamento manual é sempre um **gasto**.
- **O app aprende com suas correções:** ao mudar a categoria de um gasto do Bradesco que tem loja ou pessoa identificada, ele cria uma regra. As próximas transações do mesmo lugar entram com essa categoria, e as que estavam em *Outros* são corrigidas. Voltar para *Outros* apaga a regra.

### Análises (`/analises`)

- **Por categoria:** ícone, porcentagem, valor e barra proporcional, do maior para o menor, em todo o período.
- **Mês a mês:** gráfico de barras com o total gasto em cada mês.

### Metas (`/metas`)

- Criar meta com nome, valor e prazo opcional.
- Cada cartão mostra quanto foi guardado, quanto falta, o percentual e o tempo restante.
- Campo **Guardar** para somar um valor à meta. Isso é só um registro: não move dinheiro.

### Parcelas (`/parcelas`)

- Cadastro pelo **valor da parcela** ou pelo **valor total**, com número de parcelas (1 a 360), quantas já foram pagas e o 1º vencimento.
- Cada compra vira uma tabela com número, vencimento, valor e situação (*Paga*, *Atual*, *Atrasada* ou *Pendente*).
- Marcar uma parcela marca as anteriores. Desmarcar desmarca as seguintes.
- Os centavos que sobram da divisão vão para a última parcela. Vencimento no dia 31 cai no último dia dos meses menores.

### Configurações (`/configuracoes`)

- **Categorias:** criar (com cor) e remover. Remover não apaga os gastos que usam a categoria.
- **Dados** e **Sobre**.

Categorias padrão de uma conta nova: Alimentação, Moradia, Transporte, Saúde, Lazer, Educação e Outros.

## Recursos em todas as telas

### Menu lateral

Navegação, foto de perfil, total gasto no mês, calculadora e botão **Sair**. No celular, abre por um botão de menu.

A **foto de perfil** é recortada em quadrado (256 px) no navegador e salva no Supabase Storage.

### Calculadora flutuante

- Pode ser arrastada pela tela e aceita o teclado (números, `+ - * /`, Enter, Backspace, Delete, Esc).
- Aba **Porcentagem:** X% de um valor, quantos % um é de outro, aumento, desconto e variação entre dois valores.

### Assistente financeiro

Botão com um personagem, que mostra o número de avisos. Ele funciona por **regras, sem IA**: as contas são feitas no navegador e nenhum dado sai do app.

Os avisos são ordenados por urgência:

- parcelas atrasadas, vencendo hoje ou amanhã e nos próximos 7 dias;
- saldo que não cobre as parcelas dos próximos 30 dias;
- valor já comprometido no mês que vem;
- gastos maiores que entradas;
- categoria que subiu (pelo menos 20% e R$ 50 em relação ao mesmo período do mês anterior);
- maior categoria onde dá para cortar;
- muitos gastos em *Outros*;
- quanto guardar por mês para cada meta;
- dados do banco com mais de 48 horas.

Perguntas prontas: *Quanto posso gastar?*, *O que vence agora?*, *Onde gastei mais?*, *Como estão minhas metas?* e *Como está o mês?*. Há também uma dica de hábito por dia.

## Integração com o Bradesco

A Edge Function `supabase/functions/pluggy-sync` é a única parte que fala com a Pluggy. As chaves nunca chegam ao navegador.

- Importa transações a partir de **01/12/2026** (constante `IMPORT_FROM`), relendo no máximo os últimos 90 dias.
- Não duplica transações, mesmo quando a mesma conta está em duas conexões.
- Ignora pagamentos de fatura, para não contar o gasto do cartão duas vezes.
- Define a categoria nesta ordem: suas regras, descrição do extrato, nome do estabelecimento, CNAE e categoria da Pluggy. Entradas vão para *Entradas*.
- Nunca troca uma categoria que você escolheu (só preenche as que estão em *Outros*).
- **Botão Atualizar:** pede uma nova coleta quando a última tem mais de 15 minutos e lê o que já está disponível.
- **Automática:** um agendamento roda a cada 30 minutos e busca os dados quando há coleta nova (a Pluggy coleta a cada 24 horas, em média).

A integração atende **um único usuário**, definido em `ALLOWED_USER_ID`. As outras contas usam o app só com lançamentos manuais.

## Como rodar

**Requisitos:** Node.js 22.18 ou mais novo e um projeto no [Supabase](https://supabase.com). Para importar do banco, também uma conta na Pluggy.

```bash
git clone https://github.com/gustavo-garciax/ribeiro-finance-react.git
cd ribeiro-finance-react/ribeiro-finance
npm install
```

Crie o arquivo `ribeiro-finance/.env.local`:

```env
VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
VITE_SUPABASE_ANON_KEY=sua-chave-anon
```

Depois de preparar o banco (abaixo):

```bash
npm run dev
```

O app abre em `http://localhost:5173`.

## Banco de dados

### 1. Tabela base

As migrations partem de uma tabela `transactions` que já existe. Em um projeto novo, crie-a antes. O SQL abaixo foi montado a partir das colunas que o código usa:

```sql
create table public.transactions (
  id          uuid primary key default gen_random_uuid(),
  description text not null,
  amount      numeric(14, 2) not null,
  type        text not null check (type in ('expense', 'income')),
  category    text,
  date        date not null,
  created_at  timestamptz not null default now()
);

grant select, insert, update, delete on public.transactions to authenticated;
```

### 2. Migrations

Rode os arquivos de `supabase/migrations/` **na ordem do nome**, pelo SQL Editor ou pelo Supabase CLI.

| Tabela ou recurso | Conteúdo |
|---|---|
| `transactions` | Lançamentos manuais e importados |
| `goals` | Metas |
| `categories` | Categorias de cada usuário |
| `balances` | Saldo lido do banco |
| `installment_plans` | Compras parceladas |
| `category_rules` | Regras aprendidas (loja ou pessoa → categoria) |
| `bank_sync` | Horário e situação das atualizações |
| bucket `avatars` | Fotos de perfil |

A última migration ativa a atualização automática e precisa do endereço do projeto no Vault:

```sql
select vault.create_secret('https://SEU-PROJETO.supabase.co', 'project_url');
```

Para desligar o agendamento: `select cron.unschedule('bank-sync');`

### 3. Edge Function (opcional, só para o Bradesco)

Cadastre os secrets da função:

| Secret | O que é |
|---|---|
| `PLUGGY_CLIENT_ID` | Credencial da Pluggy |
| `PLUGGY_CLIENT_SECRET` | Credencial da Pluggy |
| `PLUGGY_ITEM_IDS` | IDs das conexões, separados por vírgula |
| `PLUGGY_MAIN_ITEM` | Opcional: a única conexão a usar |
| `ALLOWED_USER_ID` | ID do usuário do Supabase que pode sincronizar |

Publique a função:

```bash
supabase functions deploy pluggy-sync --no-verify-jwt
```

O `verify_jwt` fica desligado porque o agendamento não tem login. A própria função confere cada chamada.

## Publicação

O `vercel.json` já redireciona todas as rotas para o `index.html`. Na Vercel:

1. Use `ribeiro-finance` como **Root Directory**.
2. Cadastre `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
3. No Supabase, adicione o endereço publicado nas URLs de redirecionamento do Auth.

## Estrutura do projeto

```
ribeiro-finance/
├── public/              ícones, fonte e fotos do login
├── src/
│   ├── Components/      menu, gráficos, cartão do banco, calculadora, assistente e foto de perfil
│   ├── Pages/           uma tela por arquivo (.jsx + .css)
│   ├── contexts/        autenticação, dados financeiros
│   ├── services/        chamadas ao Supabase
│   ├── utils/           formatação, parcelas, porcentagem, números da Visão geral e regras do assistente
│   ├── Router.jsx       rotas e proteção de login
│   └── Global.css       estilos e cores do app
└── supabase/
    ├── functions/       Edge Function pluggy-sync
    └── migrations/      SQL do banco
```

## Testes e scripts

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Gera a versão de produção |
| `npm run preview` | Abre a versão gerada |
| `npm run lint` | Verifica o código |
| `npm test` | Testes do assistente e da Visão geral |
| `node --test supabase/functions/pluggy-sync/*.test.ts` | Testes da sincronização |

## Segurança

- Todas as tabelas usam **Row Level Security**: cada pessoa só acessa os próprios dados.
- Chaves da Pluggy e a chave de serviço do Supabase ficam apenas no servidor.
- Do número de conta e cartão, só os 4 últimos dígitos são exibidos.
- O bucket `avatars` é público: quem tiver o link da foto consegue abri-la.
- Arquivos `.env` e `*.local` não vão para o repositório.

## Limitações conhecidas

- Não há cadastro de entradas manuais: as entradas vêm do banco.
- A importação do banco funciona para um único usuário.
- Ocultar o saldo não esconde os valores do resumo do mês, das faturas e das listas.
- Não há recuperação de senha na tela de login.
