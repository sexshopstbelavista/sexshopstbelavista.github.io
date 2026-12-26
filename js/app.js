(async function () {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const soDigitos = (s) => String(s || '').replace(/\D/g, '');
  const foneWhats = (s) => { const n = soDigitos(s); return n && n.length <= 11 ? '55' + n : n; };

  $('#ano').textContent = new Date().getFullYear();

  // ---------- Diálogos ----------
  document.querySelectorAll('dialog.dlg:not(.dlg-idade)').forEach((d) => {
    d.addEventListener('click', (e) => {
      if (e.target === d || e.target.closest('[data-fechar]')) d.close();
    });
  });

  // ---------- Verificação de idade ----------
  const dlgIdade = $('#dlg-idade');
  dlgIdade.addEventListener('cancel', (e) => e.preventDefault());
  if (localStorage.getItem('maior18') !== 'sim') dlgIdade.showModal();
  $('#idade-sim').onclick = () => { localStorage.setItem('maior18', 'sim'); dlgIdade.close(); };
  $('#idade-nao').onclick = () => { location.href = 'https://www.google.com'; };

  // ---------- Carregamento ----------
  const catalogo = $('#catalogo');
  catalogo.innerHTML = `<div class="secao"><div class="secao-topo"><span class="esq esq-titulo"></span></div><div class="grade">${'<div class="card esqueleto"><div class="foto"></div><div class="info"><span class="esq"></span><span class="esq curto"></span></div></div>'.repeat(8)}</div></div>`;

  const { url, chave } = window.SUPABASE;
  async function api(caminho) {
    const r = await fetch(`${url}/rest/v1/${caminho}`, { headers: { apikey: chave } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }

  let cfg, cats, prods;
  try {
    [[cfg], cats, prods] = await Promise.all([
      api('config?select=*&id=eq.1'),
      api('categorias?select=id,nome&order=ordem.asc,nome.asc'),
      api('produtos?select=id,titulo,descricao,preco,preco_anterior,categoria_id,imagens,variantes,esgotado,destaque&order=ordem.asc,created_at.desc')
    ]);
  } catch (e) {
    console.error(e);
    catalogo.innerHTML = '';
    catalogo.removeAttribute('aria-busy');
    const est = $('#estado');
    est.innerHTML = 'Não foi possível carregar os produtos.<br><button class="btn-secundario" onclick="location.reload()">Tentar de novo</button>';
    est.hidden = false;
    return;
  }
  catalogo.removeAttribute('aria-busy');

  const loja = {
    nome: cfg?.nome || 'Sexshop',
    cidade: cfg?.cidade || '',
    whatsApp: cfg?.whatsapp || '',
    instagram: cfg?.instagram || '',
    pix: { chave: cfg?.pix_chave || '', nome: cfg?.pix_nome || '' },
    entrega: cfg?.entrega !== false,
    retirada: cfg?.retirada !== false,
    taxaEntrega: Number(cfg?.taxa_entrega || 0),
    freteTexto: cfg?.frete_texto || '',
    pagamentos: cfg?.pagamentos?.length ? cfg.pagamentos : ['Pix']
  };
  const categorias = cats;
  const produtos = prods.map((p) => ({
    id: p.id,
    titulo: p.titulo,
    descricao: p.descricao || '',
    preco: Number(p.preco),
    precoAnterior: Number(p.preco_anterior || 0),
    categoriaId: p.categoria_id,
    imagens: p.imagens || [],
    variantes: Array.isArray(p.variantes) ? p.variantes : [],
    esgotado: !!p.esgotado,
    destaque: !!p.destaque
  }));
  const porId = Object.fromEntries(produtos.map((p) => [p.id, p]));
  const nomeCategoria = Object.fromEntries(categorias.map((c) => [c.id, c.nome]));
  const menorPreco = (p) => (p.variantes.length && p.variantes[0].opcoes?.length ? Math.min(...p.variantes[0].opcoes.map((o) => Number(o.preco))) : p.preco);

  // ---------- Topo, rodapé, WhatsApp ----------
  document.title = loja.nome;
  $('#marca').textContent = loja.nome;
  $('#marca-rodape').textContent = loja.nome;
  if (loja.cidade) $('#selo-entrega').textContent = 'Entrega em ' + loja.cidade;
  const fone = foneWhats(loja.whatsApp);
  if (fone) {
    const w = $('#btn-whats');
    w.href = `https://wa.me/${fone}?text=${encodeURIComponent('Olá! Vim pelo site e tenho uma dúvida.')}`;
    w.hidden = false;
  }
  const links = [];
  if (loja.instagram) {
    const ig = loja.instagram.trim();
    const href = /^https?:/i.test(ig) ? ig : 'https://instagram.com/' + ig.replace(/^@/, '');
    links.push(`<a href="${esc(href)}" target="_blank" rel="noopener">Instagram</a>`);
  }
  if (fone) links.push(`<a href="https://wa.me/${fone}" target="_blank" rel="noopener">WhatsApp</a>`);
  $('#rodape-links').innerHTML = links.join(' · ');
  $('#marca').addEventListener('click', (e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); });

  // ---------- Catálogo ----------
  const secoes = [];
  if (produtos.some((p) => p.destaque)) secoes.push({ id: 'destaques', nome: 'Destaques', filtro: (p) => p.destaque });
  if (produtos.some((p) => p.precoAnterior > p.preco)) secoes.push({ id: 'ofertas', nome: 'Ofertas', filtro: (p) => p.precoAnterior > p.preco });
  categorias.forEach((c) => {
    if (produtos.some((p) => p.categoriaId === c.id)) secoes.push({ id: c.id, nome: c.nome, filtro: (p) => p.categoriaId === c.id });
  });

  const nav = $('#categorias');
  nav.innerHTML = secoes.map((s) => `<button class="chip" data-cat="${s.id}">${esc(s.nome)}</button>`).join('');
  nav.addEventListener('click', (e) => {
    const b = e.target.closest('.chip');
    if (b) document.getElementById('cat-' + b.dataset.cat)?.scrollIntoView({ behavior: 'smooth' });
  });

  function card(p) {
    const promo = p.precoAnterior > p.preco;
    const desconto = promo ? Math.round((1 - p.preco / p.precoAnterior) * 100) : 0;
    return `<button class="card${p.esgotado ? ' esgotado' : ''}" data-id="${p.id}">
      <div class="foto">
        ${p.imagens[0] ? `<img loading="lazy" src="${esc(p.imagens[0])}" alt="">` : ''}
        ${p.esgotado ? '<span class="tag tag-esgotado">Esgotado</span>' : promo ? `<span class="tag">-${desconto}%</span>` : ''}
      </div>
      <div class="info">
        <span class="titulo">${esc(p.titulo)}</span>
        <span class="rodape-card">
          <span class="precos">
            ${p.variantes.length ? '<span class="a-partir">a partir de</span>' : ''}
            ${promo ? `<span class="preco-antigo">${brl(p.precoAnterior)}</span>` : ''}
            <span class="preco">${brl(menorPreco(p))}</span>
          </span>
          ${p.esgotado ? '' : '<span class="mais" aria-hidden="true">+</span>'}
        </span>
      </div>
    </button>`;
  }

  const ordenadores = {
    menor: (a, b) => menorPreco(a) - menorPreco(b),
    maior: (a, b) => menorPreco(b) - menorPreco(a),
    az: (a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR')
  };

  function render() {
    const q = norm($('#busca').value);
    const ordem = ordenadores[$('#ordenar').value];
    let html = '';
    let total = 0;
    for (const s of secoes) {
      let lista = produtos.filter((p) => s.filtro(p) && (!q || norm(p.titulo + ' ' + p.descricao).includes(q)));
      if (q && (s.id === 'destaques' || s.id === 'ofertas')) continue; // na busca, evita repetir produtos
      if (!lista.length) continue;
      if (ordem) lista = lista.slice().sort(ordem);
      // esgotados vão para o fim da seção
      lista = lista.filter((p) => !p.esgotado).concat(lista.filter((p) => p.esgotado));
      total += lista.length;
      html += `<section class="secao" id="cat-${s.id}" data-cat="${s.id}">
        <div class="secao-topo"><h2>${esc(s.nome)}</h2><span>${lista.length} ${lista.length === 1 ? 'produto' : 'produtos'}</span></div>
        <div class="grade">${lista.map(card).join('')}</div></section>`;
    }
    catalogo.innerHTML = html;
    const est = $('#estado');
    est.textContent = 'Nenhum produto encontrado.';
    est.hidden = total > 0;
    nav.hidden = !!q;
    observarSecoes();
  }

  let observer;
  function observarSecoes() {
    observer?.disconnect();
    observer = new IntersectionObserver((entradas) => {
      for (const e of entradas) {
        if (!e.isIntersecting) continue;
        const id = e.target.dataset.cat;
        nav.querySelectorAll('.chip').forEach((b) => {
          const ativo = b.dataset.cat === id;
          b.classList.toggle('ativo', ativo);
          if (ativo) nav.scrollTo({ left: b.offsetLeft - nav.clientWidth / 2 + b.offsetWidth / 2, behavior: 'smooth' });
        });
      }
    }, { rootMargin: '-200px 0px -60% 0px' });
    document.querySelectorAll('.secao').forEach((s) => observer.observe(s));
  }

  let t;
  $('#busca').addEventListener('input', () => { clearTimeout(t); t = setTimeout(render, 150); });
  $('#ordenar').addEventListener('change', render);
  catalogo.addEventListener('click', (e) => {
    const c = e.target.closest('.card');
    if (c && porId[c.dataset.id]) abrirProduto(porId[c.dataset.id]);
  });

  // ---------- Produto ----------
  let atual = null, qtd = 1;
  function precoUnitario() {
    if (!atual) return 0;
    let preco = atual.preco;
    atual.variantes.forEach((g, gi) => {
      const sel = document.querySelector(`input[name="var-${gi}"]:checked`);
      if (sel && g.opcoes[+sel.value]) preco = Number(g.opcoes[+sel.value].preco) || preco;
    });
    return preco;
  }
  function atualizarTotalProduto() {
    $('#p-qtd').textContent = qtd;
    $('#p-total').textContent = brl(precoUnitario() * qtd);
    $('#p-preco').textContent = brl(precoUnitario());
  }

  function abrirProduto(p) {
    atual = p; qtd = 1;
    const trilho = $('#galeria-trilho');
    trilho.innerHTML = p.imagens.map((src) => `<img src="${esc(src)}" alt="${esc(p.titulo)}">`).join('');
    trilho.scrollLeft = 0;
    $('#galeria-pontos').innerHTML = p.imagens.length > 1 ? p.imagens.map((_, i) => `<span class="${i ? '' : 'ativo'}"></span>`).join('') : '';
    $('#p-titulo').textContent = p.titulo;
    $('#p-categoria').textContent = nomeCategoria[p.categoriaId] || '';
    $('#p-descricao').textContent = p.descricao;
    $('#p-obs').value = '';
    $('#p-variantes').innerHTML = p.esgotado ? '' : p.variantes.map((g, gi) => `
      <fieldset class="grupo-variante"><legend>${esc(g.nome)}${g.obrigatorio ? ' *' : ''}</legend>
        <div class="opcoes">${(g.opcoes || []).map((o, oi) => `
          <label class="opcao"><input type="radio" name="var-${gi}" value="${oi}" ${oi === 0 ? 'checked' : ''}>
          <span>${esc(o.nome)} · ${brl(o.preco)}</span></label>`).join('')}
        </div></fieldset>`).join('');
    $('#p-obs-campo').hidden = p.esgotado;
    $('#p-qtd-caixa').hidden = p.esgotado;
    const btn = $('#p-adicionar');
    btn.disabled = p.esgotado;
    btn.firstChild.textContent = p.esgotado ? 'Produto esgotado ' : 'Adicionar ';
    atualizarTotalProduto();
    if (p.esgotado) $('#p-total').textContent = '';
    $('#dlg-produto .dlg-rolagem').scrollTop = 0;
    $('#dlg-produto').showModal();
  }
  $('#galeria-trilho').addEventListener('scroll', (e) => {
    const i = Math.round(e.target.scrollLeft / e.target.clientWidth);
    $('#galeria-pontos').querySelectorAll('span').forEach((s, j) => s.classList.toggle('ativo', i === j));
  });
  $('#p-variantes').addEventListener('change', atualizarTotalProduto);
  $('#p-menos').onclick = () => { if (qtd > 1) { qtd--; atualizarTotalProduto(); } };
  $('#p-mais').onclick = () => { qtd++; atualizarTotalProduto(); };
  $('#p-adicionar').onclick = () => {
    if (!atual || atual.esgotado) return;
    const opcoes = atual.variantes.map((g, gi) => {
      const sel = document.querySelector(`input[name="var-${gi}"]:checked`);
      return sel && g.opcoes[+sel.value] ? `${g.nome}: ${g.opcoes[+sel.value].nome}` : null;
    }).filter(Boolean);
    const obs = $('#p-obs').value.trim();
    const chaveItem = [atual.id, ...opcoes, obs].join('|');
    const existente = carrinho.find((i) => i.chave === chaveItem);
    if (existente) existente.qtd += qtd;
    else carrinho.push({ chave: chaveItem, id: atual.id, titulo: atual.titulo, img: atual.imagens[0], preco: precoUnitario(), qtd, opcoes, obs });
    salvar();
    $('#dlg-produto').close();
    toast('Adicionado ao carrinho');
  };

  // ---------- Carrinho ----------
  const CHAVE = 'carrinho-v2';
  let carrinho = [];
  try { carrinho = JSON.parse(localStorage.getItem(CHAVE)) || []; } catch (e) { carrinho = []; }
  // remove itens que não existem mais ou esgotaram, e atualiza nome/foto
  carrinho = carrinho.filter((i) => porId[i.id] && !porId[i.id].esgotado);
  carrinho.forEach((i) => { i.titulo = porId[i.id].titulo; i.img = porId[i.id].imagens[0]; if (!i.opcoes.length) i.preco = porId[i.id].preco; });

  const subtotal = () => carrinho.reduce((s, i) => s + i.preco * i.qtd, 0);
  function salvar() {
    localStorage.setItem(CHAVE, JSON.stringify(carrinho));
    const n = carrinho.reduce((s, i) => s + i.qtd, 0);
    $('#btn-carrinho').hidden = n === 0;
    document.body.classList.toggle('tem-carrinho', n > 0);
    $('#qtd-carrinho').textContent = n;
    $('#badge-topo').hidden = n === 0;
    $('#badge-topo').textContent = n;
    $('#total-flutuante').textContent = brl(subtotal());
    renderCarrinho();
  }
  function renderCarrinho() {
    $('#itens').innerHTML = carrinho.map((i, idx) => `
      <li class="item">
        ${i.img ? `<img src="${esc(i.img)}" alt="">` : '<span class="item-sem-foto"></span>'}
        <div class="meio">${esc(i.titulo)}
          ${i.opcoes.length ? `<small>${esc(i.opcoes.join(' · '))}</small>` : ''}
          ${i.obs ? `<small>Obs.: ${esc(i.obs)}</small>` : ''}
          <strong>${brl(i.preco * i.qtd)}</strong>
        </div>
        <div class="qtd"><button type="button" data-menos="${idx}" aria-label="Diminuir">−</button><span>${i.qtd}</span><button type="button" data-mais="${idx}" aria-label="Aumentar">+</button></div>
      </li>`).join('') || '<li class="muted">Carrinho vazio.</li>';
    atualizarResumo();
  }
  $('#itens').addEventListener('click', (e) => {
    const m = e.target.dataset.menos, p = e.target.dataset.mais;
    if (m != null) { carrinho[m].qtd--; if (!carrinho[m].qtd) carrinho.splice(m, 1); }
    else if (p != null) carrinho[p].qtd++;
    else return;
    salvar();
    if (!carrinho.length) $('#dlg-carrinho').close();
  });
  $('#btn-carrinho').onclick = () => $('#dlg-carrinho').showModal();
  $('#btn-carrinho-topo').onclick = () => {
    if (carrinho.length) $('#dlg-carrinho').showModal();
    else toast('Seu carrinho está vazio');
  };

  // ---------- Checkout ----------
  const entregas = [];
  if (loja.entrega) entregas.push('Entrega');
  if (loja.retirada) entregas.push('Retirar na loja');
  if (!entregas.length) entregas.push('Combinar pelo WhatsApp');
  const radios = (nome, lista) => lista.map((v, i) => `<label class="opcao"><input type="radio" name="${nome}" value="${esc(v)}" ${i ? '' : 'checked'} required><span>${esc(v)}</span></label>`).join('');
  $('#opcoes-entrega').innerHTML = radios('entrega', entregas);
  $('#opcoes-pagamento').innerHTML = radios('pagamento', loja.pagamentos);
  const form = $('#form-pedido');
  const ehEntrega = () => form.entrega.value === 'Entrega';
  const taxa = () => (ehEntrega() ? loja.taxaEntrega : 0);
  const textoEntrega = () => (loja.taxaEntrega > 0 ? brl(loja.taxaEntrega) : (loja.freteTexto || 'A combinar'));

  function atualizarResumo() {
    $('#subtotal').textContent = brl(subtotal());
    $('#linha-entrega').hidden = !ehEntrega();
    $('#valor-entrega').textContent = textoEntrega();
    $('#total').textContent = brl(subtotal() + taxa());
  }
  function atualizarForm() {
    $('#campos-endereco').hidden = !ehEntrega();
    form.endereco.required = ehEntrega();
    const pix = /pix/i.test(form.pagamento.value) && loja.pix.chave;
    $('#info-pix').hidden = !pix;
    if (pix) $('#info-pix').textContent = `Chave Pix: ${loja.pix.chave}${loja.pix.nome ? ' (' + loja.pix.nome + ')' : ''}. Envie o comprovante no WhatsApp.`;
    atualizarResumo();
  }
  form.addEventListener('change', atualizarForm);
  atualizarForm();

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!carrinho.length) return;
    if (!fone) { alert('O WhatsApp da loja ainda não foi configurado.'); return; }
    const f = Object.fromEntries(new FormData(form));
    const linhas = [`*Novo pedido - ${loja.nome}*`, ''];
    carrinho.forEach((i) => {
      linhas.push(`${i.qtd}x ${i.titulo} — ${brl(i.preco * i.qtd)}`);
      i.opcoes.forEach((o) => linhas.push(`   ${o}`));
      if (i.obs) linhas.push(`   Obs.: ${i.obs}`);
    });
    linhas.push('', `Subtotal: ${brl(subtotal())}`);
    if (ehEntrega()) linhas.push(`Entrega: ${textoEntrega()}`);
    linhas.push(`*Total: ${brl(subtotal() + taxa())}*${ehEntrega() && !loja.taxaEntrega ? ' + entrega' : ''}`);
    linhas.push('', `*Cliente:* ${f.nome}`);
    if (f.telefone) linhas.push(`*Telefone:* ${f.telefone}`);
    linhas.push(`*Recebimento:* ${f.entrega}`);
    if (ehEntrega()) {
      linhas.push(`*Endereço:* ${[f.endereco, f.numero].filter(Boolean).join(', ')}${f.bairro ? ' - ' + f.bairro : ''}`);
      if (f.complemento) linhas.push(`*Complemento:* ${f.complemento}`);
    }
    linhas.push(`*Pagamento:* ${f.pagamento}`);
    window.open(`https://wa.me/${fone}?text=${encodeURIComponent(linhas.join('\n'))}`, '_blank');
    carrinho = [];
    salvar();
    $('#dlg-carrinho').close();
    toast('Pedido enviado!');
  });

  // ---------- Util ----------
  let tt;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('mostrar');
    clearTimeout(tt);
    tt = setTimeout(() => el.classList.remove('mostrar'), 1800);
  }

  render();
  salvar();
})();
