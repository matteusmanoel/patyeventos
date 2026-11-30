# Paty Eventos

Aplicação mobile-first para catálogo, clientes, locações, orçamento, OS, faturas e recebimentos. Escopo e critérios em [docs/PRD.md](docs/PRD.md); vocabulário em [CONTEXT.md](CONTEXT.md).

## Desenvolvimento

Requer Node.js compatível com o Vite instalado. Use as versões fixadas no lockfile.

```sh
npm ci
cp .env.example .env.local
npm run dev
```

Preencha URL e chave **publishable** do Supabase em `.env.local`. Não use senha Postgres nem chave `service_role` em variáveis `VITE_*`: elas são incorporadas ao navegador.

```sh
npm run build
npm test
npm run test:backend
npm run test:e2e
```

Não há cadastro público. O administrador provisiona a gestora no Supabase Auth e autoriza o UUID na tabela `authorized_operators`. Uma conta autenticada sem autorização não acessa os dados.

## Preparação de produção

1. Aplicar as migrations versionadas em `supabase/migrations` ao projeto correto, após conferir que não conflitam com tabelas existentes.
2. Importar o catálogo preparado em `data/`, preservando sinalizações e origem; usar o script de importação do catálogo.
3. Conferir dados da empresa, logo, condições comerciais e dados bancários/PIX.
4. Criar a conta real da gestora, autorizar seu UUID e desativar signup público nas configurações Supabase Auth.
5. Configurar o próximo número a partir da última fatura realmente utilizada. O sistema não deve presumir o número com base apenas no documento de exemplo.
6. Configurar Site URL e redirect URLs no Supabase Auth com o endereço publicado; testar recuperação de senha e a entrega de e-mails. Usar SMTP adequado se exigido para envio ao endereço real.
7. Executar os critérios de aceite do PRD, sem consumir números nem inserir dados de teste na produção.

Scripts administrativos usam `DATABASE_URL` e `DATABASE_CA_CERT` em ambiente local privado. O certificado público em `scripts/certs/supabase-prod-ca-2021.crt` foi obtido pelo link oficial do painel Database Settings. A validação TLS permanece ativa. Para importar o catálogo ou verificar as invariantes no banco remoto:

```sh
node --env-file=.env.local scripts/catalog_import.mjs
node --env-file=.env.local tests/backend/run.mjs
```

O importador preserva cadastros existentes e é idempotente. Os testes remotos inserem fixtures em uma transação e executam rollback, inclusive da sequência. O teste E2E usa autenticação simulada e PostgreSQL isolado com as migrations reais; o login e o acesso à API de produção devem ser verificados separadamente.

## Publicação no Cloudflare Pages

Contas administradas pelo responsável técnico. Autentique o Wrangler e use projeto Pages de upload direto.

```sh
npx wrangler login
npx wrangler pages project create patyeventos --production-branch main
npm run deploy
```

Se o nome já existir, conferir proprietário e selecionar um nome disponível; não sobrescrever um projeto não relacionado. A publicação contém apenas `dist/`, nunca documentos originais, backups ou credenciais. O build precisa das variáveis públicas Supabase corretas. Upload direto não ativa deploy automático por push; futuras publicações são feitas pelo comando acima.

## Backup manual

O administrador deve exportar os dados semanalmente e antes de mudanças importantes. Guardar a cópia fora do banco e da hospedagem, com acesso restrito: contém dados de clientes. O backup é versionado e inclui entidades, relações, documentos históricos e sequência de faturas; senhas e tokens não fazem parte da exportação.

A restauração é uma operação administrativa. Primeiro restaurar em ambiente isolado e conferir contagens, chaves estrangeiras, saldo, próxima numeração e reimpressão. Nunca importar diretamente sobre produção sem uma cópia atual e uma conferência do destino. Provisionar Supabase Auth separadamente e remapear a autorização da gestora quando necessário.

O plano gratuito do Supabase pode pausar por baixa atividade; conferir o painel e restaurar o serviço se necessário. Migrar para plano pago apenas com autorização do administrador.

Fotos dos produtos ficam no bucket privado `product-photos`. Backups feitos pela interface incluem as fotos referenciadas em `photo_assets`. Depois de restaurar os dados em um novo projeto, restaure os arquivos com `node --env-file=.env.local scripts/restore-photos.mjs backup.json`, usando `SUPABASE_SECRET_KEY` somente no ambiente administrativo privado. Nunca colocar essa chave em variável `VITE_*`. Backups anteriores à inclusão de fotos não contêm esses binários.

## Dados e identidade

Os documentos originais permanecem no diretório local como fontes e são ignorados pelo Git. O catálogo normalizado não presume quantidade física quando a coluna original é ambígua. A logo original está em `assets/brand/`; o asset público de exibição em `public/brand/`.

Condições comerciais são sugestões editáveis pela gestora. Fatura de locação não implementa emissão de documento fiscal.
