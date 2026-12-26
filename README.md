# Sexshop — catálogo online

Catálogo com carrinho e pedido pelo WhatsApp. Site estático (HTML, CSS e JavaScript puro, sem build) com dados no [Supabase](https://supabase.com).

## Páginas

- `index.html`: a loja que os clientes veem.
- `admin.html`: painel para gerenciar produtos, categorias e dados da loja (precisa de login de administrador).

## Estrutura

```
index.html      loja
admin.html      painel do administrador
css/style.css   visual da loja
css/admin.css   visual do painel
js/config.js    endereço e chave pública do Supabase
js/app.js       funcionamento da loja
js/admin.js     funcionamento do painel
img/produtos/   fotos dos produtos cadastrados inicialmente
```

As fotos enviadas pelo painel ficam no bucket `produtos` do Supabase.

## Rodar localmente

Abra o `index.html` no navegador. Não precisa instalar nada.

## Publicar

Qualquer hospedagem de site estático serve (Netlify, Vercel, GitHub Pages): basta publicar a pasta inteira.

## Segurança

A chave em `js/config.js` é a chave pública ("publishable") do Supabase. Ela pode ficar no código: o que cada visitante consegue fazer é controlado pelas regras de segurança (RLS) do banco. Só usuários cadastrados na tabela `admins` conseguem alterar dados.
