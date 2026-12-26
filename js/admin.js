(function () {
  'use strict';
  const { url, chave, bucket } = window.SUPABASE;
  const sb = window.supabase.createClient(url, chave);
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const numero = (s) => {
    s = String(s ?? '').trim().replace(/[^\d,.-]/g, '');
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    const n = parseFloat(s);
    return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : 0;
  };
  const precoTexto = (n) => (Number(n) ? Number(n).toFixed(2).replace('.', ',') : '');
  const PREFIXO_STORAGE = `/storage/v1/object/public/${bucket}/`;
  const caminhoStorage = (u) => (u && u.includes(PREFIXO_STORAGE) ? decodeURIComponent(u.split(PREFIXO_STORAGE)[1].split('?')[0]) : null);
  const PAGAMENTOS_PADRAO = ['Pix', 'Dinheiro', 'Cartão de crédito (na entrega)', 'Cartão de débito (na entrega)'];

  let cats = [], prods = [], cfg = null, usuario = null;

  // ---------- Toast (fica por cima até de janelas abertas) ----------
  const toastEl = $('#toast');
  toastEl.setAttribute('popover', 'manual');
  let tt;
  function toast(msg, tipo = 'ok') {
    toastEl.textContent = msg;
    toastEl.className = 'toast mostrar ' + tipo;
    try { toastEl.hidePopover(); toastEl.showPopover(); } catch (e) { /* navegador antigo */ }
    clearTimeout(tt);
    tt = setTimeout(() => { toastEl.classList.remove('mostrar'); try { toastEl.hidePopover(); } catch (e) {} }, 3000);
  }
  function falha(e, contexto) {
    console.error(contexto, e);
    toast(`${contexto}: ${e?.message || e}`, 'erro');
  }

  // ---------- Telas ----------
  function mostrar(tela) {
    $('#tela-login').hidden = tela !== 'login';
    $('#tela-sem-acesso').hidden = tela !== 'sem-acesso';
    $('#painel').hidden = tela !== 'painel';
  }

  async function iniciarSessao(sessao) {
    usuario = sessao?.user || null;
    if (!usuario) return mostrar('login');
    const { data, error } = await sb.from('admins').select('user_id').eq('user_id', usuario.id).maybeSingle();
    if (error) return falha(error, 'Erro ao verificar acesso');
    if (!data) {
      $('#email-pendente').textContent = usuario.email;
      return mostrar('sem-acesso');
    }
    $('#email-atual').textContent = usuario.email;
    mostrar('painel');
    await carregarTudo();
  }

  // ---------- Login ----------
  let modoLogin = 'entrar'; // entrar | criar | esqueci
  function ajustarModo(m) {
    modoLogin = m;
    $('#login-erro').hidden = true;
    $('#campo-senha').hidden = m === 'esqueci';
    $('#form-login').senha.required = m !== 'esqueci';
    $('#form-login').senha.autocomplete = m === 'criar' ? 'new-password' : 'current-password';
    $('#btn-login').textContent = { entrar: 'Entrar', criar: 'Criar conta', esqueci: 'Enviar link para trocar a senha' }[m];
    $('#login-sub').textContent = { entrar: 'Entre com seu e-mail e senha.', criar: 'Crie sua conta de administrador (mínimo 6 caracteres na senha).', esqueci: 'Enviaremos um link para o seu e-mail.' }[m];
    $('#lnk-esqueci').textContent = m === 'entrar' ? 'Esqueci minha senha' : 'Voltar para o login';
    $('#lnk-criar').hidden = m !== 'entrar';
  }
  $('#lnk-esqueci').onclick = () => ajustarModo(modoLogin === 'entrar' ? 'esqueci' : 'entrar');
  $('#lnk-criar').onclick = () => ajustarModo('criar');

  const traduzErro = (m) => ({
    'Invalid login credentials': 'E-mail ou senha incorretos.',
    'Email not confirmed': 'Confirme seu e-mail pelo link que enviamos antes de entrar.',
    'User already registered': 'Este e-mail já tem conta. Use "Entrar".'
  }[m] || m);

  $('#form-login').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    const email = f.email.value.trim(), senha = f.senha.value;
    const erro = $('#login-erro');
    erro.hidden = true;
    $('#btn-login').disabled = true;
    try {
      if (modoLogin === 'entrar') {
        const { error } = await sb.auth.signInWithPassword({ email, password: senha });
        if (error) throw error;
      } else if (modoLogin === 'criar') {
        const { data, error } = await sb.auth.signUp({ email, password: senha, options: { emailRedirectTo: location.href.split('#')[0] } });
        if (error) throw error;
        if (!data.session) {
          ajustarModo('entrar');
          erro.textContent = 'Conta criada! Confirme pelo link enviado ao seu e-mail e depois peça para liberarem o acesso.';
          erro.hidden = false;
        }
      } else {
        const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.href.split('#')[0] });
        if (error) throw error;
        erro.textContent = 'Se o e-mail tiver conta, você vai receber o link em instantes.';
        erro.hidden = false;
      }
    } catch (err) {
      erro.textContent = traduzErro(err.message);
      erro.hidden = false;
    } finally {
      $('#btn-login').disabled = false;
    }
  });

  $$('[data-sair]').forEach((b) => (b.onclick = () => sb.auth.signOut()));

  sb.auth.onAuthStateChange((evento, sessao) => {
    if (evento === 'PASSWORD_RECOVERY') {
      setTimeout(() => { trocarAba('conta'); toast('Digite sua nova senha abaixo.'); }, 300);
    }
    if (evento === 'SIGNED_IN' || evento === 'SIGNED_OUT' || evento === 'INITIAL_SESSION') {
      if (evento === 'SIGNED_IN' && usuario && sessao?.user?.id === usuario.id) return; // renovação de sessão
      setTimeout(() => iniciarSessao(sessao), 0);
    }
  });

  // ---------- Abas ----------
  function trocarAba(nome) {
    $$('#abas button').forEach((b) => b.classList.toggle('ativa', b.dataset.aba === nome));
    $$('[data-painel]').forEach((p) => (p.hidden = p.dataset.painel !== nome));
  }
  $('#abas').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) trocarAba(b.dataset.aba); });

  // ---------- Dados ----------
  async function carregarTudo() {
    const [c, p, l] = await Promise.all([
      sb.from('categorias').select('*').order('ordem').order('nome'),
      sb.from('produtos').select('*').order('ordem').order('created_at', { ascending: false }),
      sb.from('config').select('*').eq('id', 1).maybeSingle()
    ]);
    if (c.error || p.error || l.error) return falha(c.error || p.error || l.error, 'Erro ao carregar');
    cats = c.data; prods = p.data; cfg = l.data;
    preencherFiltroCategorias();
    renderProdutos();
    renderCategorias();
    preencherLoja();
  }
  const nomeCat = (id) => cats.find((c) => c.id === id)?.nome || 'Sem categoria';

  // ---------- Lista de produtos ----------
  function preencherFiltroCategorias() {
    const atual = $('#f-categoria').value;
    $('#f-categoria').innerHTML = '<option value="">Todas as categorias</option><option value="-">Sem categoria</option>' +
      cats.map((c) => `<option value="${c.id}">${esc(c.nome)}</option>`).join('');
    $('#f-categoria').value = atual;
    $('#sel-categoria').innerHTML = '<option value="">Sem categoria</option>' + cats.map((c) => `<option value="${c.id}">${esc(c.nome)}</option>`).join('');
  }

  function renderProdutos() {
    const q = norm($('#f-busca').value);
    const cat = $('#f-categoria').value;
    const st = $('#f-status').value;
    const lista = prods.filter((p) => {
      if (q && !norm(p.titulo).includes(q)) return false;
      if (cat === '-' && p.categoria_id) return false;
      if (cat && cat !== '-' && p.categoria_id !== cat) return false;
      if (st === 'ativos' && !p.ativo) return false;
      if (st === 'inativos' && p.ativo) return false;
      if (st === 'esgotados' && !p.esgotado) return false;
      if (st === 'destaques' && !p.destaque) return false;
      if (st === 'ofertas' && !(Number(p.preco_anterior) > Number(p.preco))) return false;
      if (st === 'sem-descricao' && p.descricao.trim()) return false;
      return true;
    });
    $('#contagem').textContent = `${lista.length} de ${prods.length} produtos`;
    $('#lista-produtos').innerHTML = lista.map((p) => `
      <li class="linha clicavel${p.ativo ? '' : ' oculto'}" data-id="${p.id}">
        ${p.imagens[0] ? `<img class="thumb" loading="lazy" src="${esc(p.imagens[0])}" alt="">` : '<span class="thumb vazia">sem foto</span>'}
        <span class="meio">
          <span class="nome">${esc(p.titulo)}</span>
          <span class="sub">${esc(nomeCat(p.categoria_id))} · ${brl(p.preco)}</span>
          ${p.ativo ? '' : '<span class="selo">Oculto</span>'}${p.esgotado ? '<span class="selo vermelho">Esgotado</span>' : ''}${p.destaque ? '<span class="selo ouro">Destaque</span>' : ''}${Number(p.preco_anterior) > Number(p.preco) ? '<span class="selo vermelho">Oferta</span>' : ''}
        </span>
      </li>`).join('') || '<li class="muted">Nenhum produto encontrado.</li>';
  }
  ['#f-busca', '#f-categoria', '#f-status'].forEach((s) => $(s).addEventListener('input', renderProdutos));
  $('#lista-produtos').addEventListener('click', (e) => {
    const li = e.target.closest('[data-id]');
    if (li) abrirEditor(prods.find((p) => p.id === li.dataset.id));
  });
  $('#btn-novo').onclick = () => abrirEditor(null);

  // ---------- Editor de produto ----------
  const dlg = $('#dlg-editor');
  const form = $('#form-produto');
  let editando = null;      // produto original (ou null se novo)
  let fotos = [];           // urls atuais no editor
  let enviadasAgora = [];   // urls enviadas nesta edição (para limpar se cancelar)
  let enviando = 0;

  function abrirEditor(p) {
    editando = p;
    fotos = p ? [...p.imagens] : [];
    enviadasAgora = [];
    $('#editor-titulo').textContent = p ? 'Editar produto' : 'Novo produto';
    form.titulo.value = p?.titulo || '';
    form.descricao.value = p?.descricao || '';
    form.preco.value = p ? precoTexto(p.preco) : '';
    form.preco_anterior.value = p ? precoTexto(p.preco_anterior) : '';
    form.categoria_id.value = p?.categoria_id || ($('#f-categoria').value.length > 1 ? $('#f-categoria').value : '');
    form.ativo.checked = p ? p.ativo : true;
    form.esgotado.checked = !!p?.esgotado;
    form.destaque.checked = !!p?.destaque;
    $('#btn-excluir').hidden = !p;
    renderFotos();
    renderVariantes(p?.variantes || []);
    dlg.showModal();
    $('.dlg-corpo', dlg).scrollTop = 0;
  }

  function renderFotos() {
    $('#fotos').innerHTML = fotos.map((u, i) => `
      <div class="foto-item">
        <img src="${esc(u)}" alt="">
        ${i === 0 ? '<span class="capa">CAPA</span>' : ''}
        <div class="foto-acoes">
          ${i > 0 ? `<button type="button" data-capa="${i}" title="Usar como capa">★</button>` : ''}
          <button type="button" data-remover="${i}" title="Remover foto">×</button>
        </div>
      </div>`).join('') + (enviando ? `<div class="foto-item enviando">Enviando ${enviando}…</div>` : '');
  }
  $('#fotos').addEventListener('click', (e) => {
    const c = e.target.dataset.capa, r = e.target.dataset.remover;
    if (c != null) { fotos.unshift(fotos.splice(+c, 1)[0]); renderFotos(); }
    if (r != null) { fotos.splice(+r, 1); renderFotos(); }
  });

  async function comprimir(arquivo) {
    const MAX = 1200;
    const img = await createImageBitmap(arquivo).catch(() => null);
    if (!img) throw new Error('Formato de imagem não suportado');
    const escala = Math.min(1, MAX / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * escala);
    canvas.height = Math.round(img.height * escala);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    let blob = await new Promise((r) => canvas.toBlob(r, 'image/webp', 0.82));
    if (!blob || blob.type !== 'image/webp') blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.85));
    return blob;
  }

  $('#input-fotos').addEventListener('change', async (e) => {
    const arquivos = [...e.target.files];
    e.target.value = '';
    enviando += arquivos.length;
    renderFotos();
    await Promise.all(arquivos.map(async (arq) => {
      try {
        const blob = await comprimir(arq);
        const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
        const caminho = `${new Date().toISOString().slice(0, 7)}/${crypto.randomUUID()}.${ext}`;
        const { error } = await sb.storage.from(bucket).upload(caminho, blob, { contentType: blob.type, cacheControl: '31536000' });
        if (error) throw error;
        const publico = sb.storage.from(bucket).getPublicUrl(caminho).data.publicUrl;
        fotos.push(publico);
        enviadasAgora.push(publico);
      } catch (err) {
        falha(err, `Falha ao enviar ${arq.name}`);
      } finally {
        enviando--;
        renderFotos();
      }
    }));
  });

  // Variações
  function renderVariantes(grupos) {
    $('#variantes').innerHTML = '';
    grupos.forEach(adicionarGrupo);
  }
  function adicionarGrupo(g = { nome: '', obrigatorio: true, opcoes: [{ nome: '', preco: '' }, { nome: '', preco: '' }] }) {
    const div = document.createElement('div');
    div.className = 'grupo';
    div.innerHTML = `
      <div class="grupo-topo">
        <input type="text" class="g-nome" placeholder="Nome da variação (ex.: Tamanho)" value="${esc(g.nome)}">
        <label><input type="checkbox" class="g-obrig" ${g.obrigatorio !== false ? 'checked' : ''}> Obrigatória</label>
        <button type="button" class="btn btn-mini btn-perigo g-remover">Remover</button>
      </div>
      <div class="g-opcoes"></div>
      <button type="button" class="btn btn-mini g-add">+ Opção</button>`;
    const box = $('.g-opcoes', div);
    const addOpcao = (o = { nome: '', preco: '' }) => {
      const l = document.createElement('div');
      l.className = 'opcao-linha';
      l.innerHTML = `<input class="o-nome" placeholder="Opção (ex.: P)" value="${esc(o.nome)}"><input class="o-preco" inputmode="decimal" placeholder="Preço" value="${esc(precoTexto(o.preco))}"><button type="button" class="btn btn-mini" title="Remover opção">×</button>`;
      $('button', l).onclick = () => l.remove();
      box.appendChild(l);
    };
    (g.opcoes || []).forEach(addOpcao);
    $('.g-add', div).onclick = () => addOpcao();
    $('.g-remover', div).onclick = () => div.remove();
    $('#variantes').appendChild(div);
  }
  $('#btn-add-grupo').onclick = () => adicionarGrupo();
  function lerVariantes(precoBase) {
    return $$('#variantes .grupo').map((div) => ({
      nome: $('.g-nome', div).value.trim() || 'Opção',
      obrigatorio: $('.g-obrig', div).checked,
      opcoes: $$('.opcao-linha', div)
        .map((l) => ({ nome: $('.o-nome', l).value.trim(), preco: numero($('.o-preco', l).value) || precoBase }))
        .filter((o) => o.nome)
    })).filter((g) => g.opcoes.length);
  }

  async function apagarArquivos(urls) {
    const caminhos = urls.map(caminhoStorage).filter(Boolean);
    if (caminhos.length) await sb.storage.from(bucket).remove(caminhos);
  }

  async function fecharEditor(cancelado) {
    if (cancelado && enviadasAgora.length) await apagarArquivos(enviadasAgora);
    enviadasAgora = [];
    dlg.close();
  }
  $$('[data-cancelar]', dlg).forEach((b) => (b.onclick = () => fecharEditor(true)));
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); fecharEditor(true); });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (enviando) return toast('Aguarde as fotos terminarem de enviar.', 'erro');
    const preco = numero(form.preco.value);
    const dados = {
      titulo: form.titulo.value.trim(),
      descricao: form.descricao.value.trim(),
      preco,
      preco_anterior: numero(form.preco_anterior.value),
      categoria_id: form.categoria_id.value || null,
      ativo: form.ativo.checked,
      esgotado: form.esgotado.checked,
      destaque: form.destaque.checked,
      imagens: fotos,
      variantes: lerVariantes(preco)
    };
    if (!dados.titulo) return toast('Informe o nome do produto.', 'erro');
    $('#btn-salvar').disabled = true;
    try {
      const consulta = editando
        ? sb.from('produtos').update(dados).eq('id', editando.id).select().single()
        : sb.from('produtos').insert(dados).select().single();
      const { data, error } = await consulta;
      if (error) throw error;
      if (editando) {
        const removidas = editando.imagens.filter((u) => !fotos.includes(u));
        await apagarArquivos(removidas);
        prods = prods.map((p) => (p.id === data.id ? data : p));
      } else {
        prods.unshift(data);
      }
      enviadasAgora = [];
      dlg.close();
      renderProdutos();
      renderCategorias();
      toast('Produto salvo!');
    } catch (err) {
      falha(err, 'Erro ao salvar');
    } finally {
      $('#btn-salvar').disabled = false;
    }
  });

  $('#btn-excluir').onclick = async () => {
    if (!editando || !confirm(`Excluir "${editando.titulo}"? Isso não pode ser desfeito.\n\nDica: para só esconder do site, desmarque "Visível no site".`)) return;
    const { error } = await sb.from('produtos').delete().eq('id', editando.id);
    if (error) return falha(error, 'Erro ao excluir');
    await apagarArquivos([...editando.imagens, ...enviadasAgora]);
    prods = prods.filter((p) => p.id !== editando.id);
    enviadasAgora = [];
    dlg.close();
    renderProdutos();
    renderCategorias();
    toast('Produto excluído.');
  };

  // ---------- Categorias ----------
  function renderCategorias() {
    $('#lista-cats').innerHTML = cats.map((c, i) => {
      const n = prods.filter((p) => p.categoria_id === c.id).length;
      return `<li class="linha${c.ativo ? '' : ' oculto'}" data-id="${c.id}">
        <input class="nome-cat" value="${esc(c.nome)}" aria-label="Nome da categoria">
        <span class="contador">${n} prod.</span>
        <label class="checks" style="margin:0" title="Visível no site"><input type="checkbox" class="cat-ativo" ${c.ativo ? 'checked' : ''}></label>
        <span class="acoes">
          <button class="btn btn-mini" data-mover="-1" ${i === 0 ? 'disabled' : ''} aria-label="Subir">↑</button>
          <button class="btn btn-mini" data-mover="1" ${i === cats.length - 1 ? 'disabled' : ''} aria-label="Descer">↓</button>
          <button class="btn btn-mini btn-perigo" data-excluir aria-label="Excluir">×</button>
        </span>
      </li>`;
    }).join('') || '<li class="muted">Nenhuma categoria.</li>';
  }

  async function salvarCat(id, campos) {
    const { error } = await sb.from('categorias').update(campos).eq('id', id);
    if (error) { falha(error, 'Erro ao salvar categoria'); return false; }
    Object.assign(cats.find((c) => c.id === id), campos);
    return true;
  }

  $('#lista-cats').addEventListener('change', async (e) => {
    const li = e.target.closest('[data-id]');
    if (!li) return;
    if (e.target.classList.contains('nome-cat')) {
      const nome = e.target.value.trim();
      if (!nome) return renderCategorias();
      if (await salvarCat(li.dataset.id, { nome })) { preencherFiltroCategorias(); renderProdutos(); toast('Categoria renomeada.'); }
    }
    if (e.target.classList.contains('cat-ativo')) {
      if (await salvarCat(li.dataset.id, { ativo: e.target.checked })) { renderCategorias(); toast(e.target.checked ? 'Categoria visível.' : 'Categoria oculta do site.'); }
    }
  });

  $('#lista-cats').addEventListener('click', async (e) => {
    const li = e.target.closest('[data-id]');
    const b = e.target.closest('button');
    if (!li || !b) return;
    const i = cats.findIndex((c) => c.id === li.dataset.id);
    if (b.dataset.mover) {
      const j = i + Number(b.dataset.mover);
      if (j < 0 || j >= cats.length) return;
      [cats[i], cats[j]] = [cats[j], cats[i]];
      renderCategorias();
      const updates = cats.map((c, k) => (c.ordem !== k ? sb.from('categorias').update({ ordem: k }).eq('id', c.id).then((r) => { if (!r.error) c.ordem = k; return r; }) : null)).filter(Boolean);
      const res = await Promise.all(updates);
      if (res.some((r) => r.error)) falha(res.find((r) => r.error).error, 'Erro ao reordenar');
      preencherFiltroCategorias();
    }
    if (b.hasAttribute('data-excluir')) {
      const c = cats[i];
      const n = prods.filter((p) => p.categoria_id === c.id).length;
      if (!confirm(`Excluir a categoria "${c.nome}"?${n ? `\n\nOs ${n} produtos dela vão ficar "sem categoria" (e não aparecem no site até você escolher outra).` : ''}`)) return;
      const { error } = await sb.from('categorias').delete().eq('id', c.id);
      if (error) return falha(error, 'Erro ao excluir categoria');
      cats.splice(i, 1);
      prods.forEach((p) => { if (p.categoria_id === c.id) p.categoria_id = null; });
      preencherFiltroCategorias();
      renderCategorias();
      renderProdutos();
      toast('Categoria excluída.');
    }
  });

  $('#form-nova-cat').addEventListener('submit', async (e) => {
    e.preventDefault();
    const nome = e.target.nome.value.trim();
    if (!nome) return;
    const ordem = cats.reduce((m, c) => Math.max(m, c.ordem), -1) + 1;
    const { data, error } = await sb.from('categorias').insert({ nome, ordem }).select().single();
    if (error) return falha(error, 'Erro ao criar categoria');
    cats.push(data);
    e.target.reset();
    preencherFiltroCategorias();
    renderCategorias();
    toast('Categoria criada.');
  });

  // ---------- Loja ----------
  function preencherLoja() {
    const f = $('#form-loja');
    const c = cfg || {};
    ['nome', 'cidade', 'estado', 'whatsapp', 'instagram', 'frete_texto', 'pix_chave', 'pix_nome'].forEach((k) => (f[k].value = c[k] || ''));
    f.entrega.checked = c.entrega !== false;
    f.retirada.checked = c.retirada !== false;
    f.taxa_entrega.value = precoTexto(c.taxa_entrega);
    const pag = c.pagamentos || [];
    $('#checks-pagamento').innerHTML = PAGAMENTOS_PADRAO.map((p) => `<label><input type="checkbox" name="pag" value="${esc(p)}" ${pag.includes(p) ? 'checked' : ''}> ${esc(p)}</label>`).join('');
    f.pagamentos_extra.value = pag.filter((p) => !PAGAMENTOS_PADRAO.includes(p)).join('\n');
  }
  $('#form-loja').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    const pagamentos = [...$$('input[name=pag]:checked', f).map((i) => i.value), ...f.pagamentos_extra.value.split('\n').map((s) => s.trim()).filter(Boolean)];
    if (!pagamentos.length) return toast('Escolha pelo menos uma forma de pagamento.', 'erro');
    const dados = {
      nome: f.nome.value.trim() || 'Sexshop',
      cidade: f.cidade.value.trim(),
      estado: f.estado.value.trim().toUpperCase(),
      whatsapp: f.whatsapp.value.trim(),
      instagram: f.instagram.value.trim(),
      entrega: f.entrega.checked,
      retirada: f.retirada.checked,
      taxa_entrega: numero(f.taxa_entrega.value),
      frete_texto: f.frete_texto.value.trim(),
      pagamentos,
      pix_chave: f.pix_chave.value.trim(),
      pix_nome: f.pix_nome.value.trim()
    };
    const { data, error } = await sb.from('config').update(dados).eq('id', 1).select().single();
    if (error) return falha(error, 'Erro ao salvar');
    cfg = data;
    preencherLoja();
    toast('Dados da loja salvos!');
  });

  // ---------- Conta ----------
  $('#form-senha').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    if (f.senha.value !== f.senha2.value) return toast('As senhas não são iguais.', 'erro');
    const { error } = await sb.auth.updateUser({ password: f.senha.value });
    if (error) return falha(error, 'Erro ao trocar senha');
    f.reset();
    toast('Senha alterada!');
  });

  ajustarModo('entrar');
})();
