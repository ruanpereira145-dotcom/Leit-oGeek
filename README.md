# Leitão Geek — Impressão 3D

Vitrine responsiva em React, TypeScript, Vite e Tailwind. O visitante pesquisa peças, consulta detalhes e envia pedidos e orçamentos pelo WhatsApp. O painel administra o catálogo usando Supabase Auth, Postgres e Storage. O Cloudflare Worker atende a API e protege a sessão.

## Rodar localmente

Requer Node.js 22.16 ou superior e npm.

```sh
npm ci
npm run dev
npm test
npm run build
npm run preview
```

Sem as variáveis do Supabase, a vitrine usa `src/catalog.ts`. A entrega inicial começa com um catálogo vazio, pois os produtos e as fotos da Leitão Geek ainda precisam ser confirmados. Para uma demonstração offline com catálogo, coloque as fotos autorizadas em `public/catalogo/` e cadastre as entradas correspondentes no objeto `demoCatalog`. Use valores em centavos e `null` para “Consultar valor”. O painel precisa de conexão.

## Configurar o Supabase

1. No projeto Supabase dedicado à Leitão Geek, execute `supabase/01-estrutura.sql` em SQL Editor. O script preserva `jlc_collections`, `jlc_products`, `jlc_admins`, `jlc_is_admin()`, o bucket privado `jlc-fotos` e referências de foto `/media/<UUID>`. Também adiciona campos para publicação, material, preço anterior e destaques. A estrutura é compatível com os dados de referência com preço em centavos.
2. Em Authentication → Users, crie e confirme a conta administrativa. Execute o `INSERT` comentado no final do SQL com o UUID dessa conta. Cada pessoa autorizada deve ter seu próprio registro.
3. Copie `.env.example` para `.dev.vars` e preencha `SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY` com os valores desse projeto. Use a chave **publishable**. As requisições administrativas usam a sessão da conta e passam pelas políticas do banco.
4. Rode `npm run dev` e acesse `/admin`. Cadastre uma categoria ativa, crie uma peça, envie fotos e marque “Publicado” quando ela estiver pronta. “Disponível para pedido” habilita o carrinho. O painel deixa o preço em branco para orçamento, aceita preço anterior maior que o atual para promoções e permite programar quando a peça aparece na vitrine.
5. As fotos enviadas pelo painel são redimensionadas e convertidas para WebP quando o navegador oferece esse formato. Remover uma foto no painel desvincula a imagem do catálogo. Arquivos órfãos no bucket podem ser limpos pelo painel do Supabase após conferir que nenhuma peça ou categoria ainda os usa.

O ambiente de demonstração tem a galeria preparada para as fotos cadastradas. O acesso ao perfil do Instagram apresentou uma tela de login, então o site usa um símbolo de marca provisório e uma composição abstrata no hero.

## Publicar no Cloudflare Workers

```sh
npx wrangler login
npm run deploy
npx wrangler secret put SUPABASE_URL
npx wrangler secret put SUPABASE_PUBLISHABLE_KEY
```

A primeira publicação cria o Worker com o catálogo local. Os dois comandos seguintes adicionam a conexão ao banco.

Defina `SITE_URL` em Settings → Variables and Secrets no Worker ou em `vars` de `wrangler.jsonc` e publique novamente ao editar o arquivo. Use a origem HTTPS definitiva, como o domínio da loja. Com essa variável o Worker publica o sitemap e permite a indexação da vitrine. O caminho administrativo recebe `noindex`.

No GitHub, faça commit do código e do `package-lock.json`. Para entrega contínua, conecte o repositório em Workers Builds e configure `npm ci` e `npm run deploy`. O Wrangler publica a API e os arquivos gerados pelo Vite em um só Worker.
