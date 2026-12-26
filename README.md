# Sexshop — catálogo online

Catálogo com carrinho e pedido pelo WhatsApp. Site estático (HTML, CSS e JavaScript puro, sem build), hospedado no GitHub Pages.

## Estrutura

```
index.html      página da loja
css/style.css   visual
js/dados.js     CATÁLOGO: produtos, preços, categorias e dados da loja
js/app.js       funcionamento (carrinho, busca, pedido pelo WhatsApp)
img/produtos/   fotos dos produtos
```

## Como mudar produtos e preços

Tudo fica em `js/dados.js`. O começo do arquivo explica cada campo.

- **Mudar preço:** altere `"preco": 35` (use ponto para centavos: `35.9`).
- **Oferta:** adicione `"precoAnterior": 50` com um valor maior que o preço.
- **Esgotado:** adicione `"esgotado": true`.
- **Destaque no topo:** adicione `"destaque": true`.
- **Produto novo:** copie o bloco `{ ... }` de um produto, troque o `id` por um novo (ex.: `p152`), coloque a foto em `img/produtos/` e o caminho em `"imagens"`.
- **Remover produto:** apague o bloco `{ ... }` dele e a vírgula.
- **WhatsApp, Instagram, Pix, entrega e pagamentos:** na parte `"loja"` do arquivo.

Depois de salvar, envie para o GitHub (`git add`, `git commit` e `git push`). O site atualiza sozinho em 1 ou 2 minutos.

## Rodar localmente

Abra o `index.html` no navegador. Não precisa instalar nada.
