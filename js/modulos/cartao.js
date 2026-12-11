/* =========================================================
   CARTÃO DO ALUNO (código QR)
   - Secretaria: emitir/imprimir cartões, Posto de entrada (entrada/saída com o cartão)
   - Tesouraria: carteira (saldo) de cada aluno, carregamentos, Venda com cartão (loja escolar)
   O leitor aceita: leitor de QR USB (funciona como teclado), câmara (quando o
   navegador suporta) ou escolha manual do aluno.
   ========================================================= */

const Cartao = {
  LETRAS: 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789',
  modoPosto: 'auto',
  ultimaLeitura: {},
  feedback: null,
  vendaCrianca: null,
  carrinho: {},
  filtroCart: '',
  camera: null,

  /* ---------- Cartões ---------- */
  codigoNovo() {
    let c;
    do { c = Array.from({ length: 8 }, () => this.LETRAS[Math.floor(Math.random() * this.LETRAS.length)]).join(''); }
    while (DB.list('criancas').some(x => x.cartao && x.cartao.codigo === c));
    return c;
  },
  conteudoQR(c) { return 'BNV:' + c.cartao.codigo; },
  emitir(c) { c.cartao = { codigo: this.codigoNovo(), emitidoEm: Util.hoje(), ativo: true }; },
  porCodigo(texto) {
    // Tolera leitores com teclado diferente (ex.: ":" lido como "Ç"): limpa e tira o prefixo BNV.
    let cod = String(texto || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cod.length === 11 && cod.startsWith('BNV')) cod = cod.slice(3);
    if (!cod) return null;
    return DB.list('criancas').find(c => c.ativo && c.cartao && c.cartao.ativo !== false && c.cartao.codigo === cod) || null;
  },

  renderCartoes(el) {
    const q = this.filtroCart.toLowerCase();
    const cs = DB.list('criancas').filter(c => c.ativo && (!q || c.nome.toLowerCase().includes(q))).sort((a, b) => a.nome.localeCompare(b.nome));
    const sem = DB.list('criancas').filter(c => c.ativo && !c.cartao).length;
    el.innerHTML = UI.cabecalho('Cartões dos alunos', 'Cartão com código QR para registar entradas, saídas e compras',
      `${sem ? `<button class="btn" onclick="Cartao.emitirTodos()">Criar cartões em falta (${sem})</button>` : ''}<button class="btn prim" onclick="Cartao.imprimir()">Imprimir cartões</button>`) +
      `<div class="barra"><input type="search" placeholder="Pesquisar aluno…" value="${UI.esc(this.filtroCart)}" onchange="Cartao.filtroCart=this.value;App.render()"></div>` +
      UI.tabela(['Aluno', 'Turma', 'Código do cartão', 'Emitido', 'Saldo', ''], cs.map(c => [
        `<strong>${UI.esc(c.nome)}</strong>`, UI.esc(c.turma),
        c.cartao ? `<code>${UI.esc(c.cartao.codigo)}</code>` : UI.badge('Sem cartão', 'cinza'),
        c.cartao ? UI.data(c.cartao.emitidoEm) : '—', UI.money(Carteira.saldo(c.id)),
        `<div class="acoes-linha">${c.cartao ? `<button class="btn peq" onclick="Cartao.imprimir(['${c.id}'])">Imprimir</button><button class="btn peq perigo" onclick="Cartao.reemitir('${c.id}')">Perdeu o cartão</button>` : `<button class="btn prim peq" onclick="Cartao.emitirUm('${c.id}')">Criar cartão</button>`}</div>`
      ]), 'Sem alunos ativos.') +
      `<p class="nota">Leitores: um leitor de códigos QR por USB (custa pouco e funciona como teclado) é o mais rápido no portão e na cantina. Também pode usar a câmara do computador ou do telemóvel, se o navegador permitir, ou escolher o aluno numa lista.</p>`;
  },
  emitirUm(id) { this.emitir(DB.get('criancas', id)); DB.save(); UI.toast('Cartão criado.'); App.render(); },
  emitirTodos() { DB.list('criancas').filter(c => c.ativo && !c.cartao).forEach(c => this.emitir(c)); DB.save(); UI.toast('Cartões criados.'); App.render(); },
  reemitir(id) {
    const c = DB.get('criancas', id);
    UI.confirmar(`Criar um cartão novo para ${c.nome}? O cartão antigo deixa de funcionar (o saldo mantém-se).`, () => {
      this.emitir(c); DB.save(); UI.toast('Novo cartão criado. Imprima-o.'); App.render(); this.imprimir([id]);
    }, 'Criar cartão novo');
  },
  htmlCartao(c) {
    const cfg = DB.data.config, ano = Util.hoje().slice(0, 4);
    return `<div class="cartao-aluno">
        <div class="ca-topo"><span>🧸</span><div><strong>${UI.esc(cfg.nome)}</strong><small>Cartão do aluno · ${ano}/${Number(ano) + 1}</small></div></div>
        <div class="ca-corpo"><div class="ca-qr">${QR.svg(this.conteudoQR(c), 104, 'M')}</div>
          <div class="ca-dados">${UI.fotoValida(c.foto) ? `<img class="ca-foto" src="${c.foto}" alt="">` : ''}<strong>${UI.esc(c.nome)}</strong><span>${UI.esc(c.turma || '')}</span><code>${UI.esc(c.cartao.codigo)}</code>
          ${c.saude?.alergias ? `<small class="txt-vermelho">Alergia: ${UI.esc(c.saude.alergias)}</small>` : ''}</div></div>
        <div class="ca-rodape">${UI.esc(cfg.telefone || '')}</div></div>`;
  },
  imprimir(ids) {
    const cfg = DB.data.config, ano = Util.hoje().slice(0, 4);
    const cs = DB.list('criancas').filter(c => c.ativo && c.cartao && (!ids || ids.includes(c.id))).sort((a, b) => a.nome.localeCompare(b.nome));
    if (!cs.length) { UI.toast('Não há cartões para imprimir. Crie-os primeiro.', 'erro'); return; }
    UI.modal('Cartões dos alunos', `<div class="cartoes-folha">${cs.map(c => this.htmlCartao(c)).join('')}</div>`, {
      largo: true, rodape: `<button type="button" class="btn prim" onclick="window.print()">Imprimir</button>`
    });
  },

  /* ---------- Leitor (USB, câmara ou lista) ---------- */
  leitorHtml(acao, texto) {
    return `<div class="leitor"><div class="leitor-ic">▦</div><div class="leitor-campo">
        <label for="leitor-input">${UI.esc(texto)}</label>
        <input id="leitor-input" autocomplete="off" placeholder="Passe o cartão no leitor ou escreva o código e carregue Enter">
      </div><div class="leitor-acoes">
        ${'BarcodeDetector' in window ? `<button type="button" class="btn" onclick="Cartao.abrirCamera('${acao}')">📷 Câmara</button>` : ''}
        <select id="leitor-lista" onchange="if(this.value){${acao}(DB.get('criancas',this.value));this.value=''}"><option value="">Sem cartão? Escolher aluno…</option>${UI.opcoesCriancas(false).map(([v, l]) => `<option value="${v}">${UI.esc(l)}</option>`).join('')}</select>
      </div></div>`;
  },
  ligarLeitor(acao) {
    const i = document.getElementById('leitor-input'); if (!i) return;
    i.addEventListener('keydown', e => {
      if (e.key !== 'Enter') return;
      e.preventDefault(); const v = i.value; i.value = '';
      const c = this.porCodigo(v);
      if (!c) { this.som(false); UI.toast('Cartão não reconhecido: ' + v, 'erro'); return; }
      acao(c);
    });
    if (!document.getElementById('modal-root').innerHTML) i.focus();
    // Leitor sempre pronto: se o cursor saiu da caixa, uma leitura rápida (leitor USB/Bluetooth) é apanhada na mesma.
    if (this._teclaGlobal) document.removeEventListener('keydown', this._teclaGlobal, true);
    let buf = '', ult = 0;
    this._teclaGlobal = e => {
      const alvo = e.target, campo = alvo && (alvo.tagName === 'INPUT' || alvo.tagName === 'TEXTAREA' || alvo.tagName === 'SELECT' || alvo.isContentEditable);
      const inp = document.getElementById('leitor-input');
      if (!inp) { document.removeEventListener('keydown', this._teclaGlobal, true); this._teclaGlobal = null; return; }
      if (campo || document.getElementById('modal-root').innerHTML) return;
      const agora = Date.now(); if (agora - ult > 80) buf = ''; ult = agora;
      if (e.key === 'Enter') { if (buf.length >= 6) { e.preventDefault(); const v = buf; buf = ''; const c = this.porCodigo(v); if (c) acao(c); else { this.som(false); UI.toast('Cartão não reconhecido: ' + v, 'erro'); } } buf = ''; return; }
      if (e.key.length === 1) buf += e.key;
    };
    document.addEventListener('keydown', this._teclaGlobal, true);
  },
  som(ok) {
    try {
      const a = new (window.AudioContext || window.webkitAudioContext)(), o = a.createOscillator(), g = a.createGain();
      o.frequency.value = ok ? 880 : 220; o.connect(g); g.connect(a.destination); g.gain.value = 0.08;
      o.start(); o.stop(a.currentTime + (ok ? 0.12 : 0.35));
    } catch (e) { }
  },
  async abrirCamera(acao) {
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); }
    catch (e) { UI.toast('Não foi possível abrir a câmara.', 'erro'); return; }
    UI.modal('Aponte a câmara para o código QR', `<video id="cam-video" autoplay playsinline muted style="width:100%;border-radius:10px;background:#000"></video>`, {});
    const v = document.getElementById('cam-video'); v.srcObject = stream;
    const det = new BarcodeDetector({ formats: ['qr_code'] });
    const parar = () => { stream.getTracks().forEach(t => t.stop()); clearInterval(this.camera); this.camera = null; };
    this.camera = setInterval(async () => {
      if (!document.getElementById('cam-video')) { parar(); return; }
      try {
        const r = await det.detect(v);
        if (r.length) { const c = this.porCodigo(r[0].rawValue); parar(); UI.fechar(); if (c) acao(c); else { this.som(false); UI.toast('Cartão não reconhecido.', 'erro'); } }
      } catch (e) { }
    }, 300);
  },

  /* ---------- Posto de entrada ---------- */
  renderPosto(el) {
    const h = Util.hoje();
    const regs = DB.list('presencas').filter(p => p.data === h && (p.viaCartao || p.saidaCartao)).flatMap(p => [
      p.entrada && p.viaCartao ? { hora: p.entrada, tipo: 'Entrada', c: p.criancaId } : null,
      p.saida && p.saidaCartao ? { hora: p.saida, tipo: 'Saída', c: p.criancaId } : null
    ].filter(Boolean)).sort((a, b) => b.hora.localeCompare(a.hora)).slice(0, 30);
    const f = this.feedback;
    el.innerHTML = UI.cabecalho('Posto de entrada', 'Passe o cartão do aluno para registar a entrada e a saída. Os pais recebem o aviso na app.',
      `<select onchange="Cartao.modoPosto=this.value;App.render()">${[['auto', 'Automático (entrada, depois saída)'], ['entrada', 'Só entradas'], ['saida', 'Só saídas']].map(([v, l]) => `<option value="${v}" ${v === this.modoPosto ? 'selected' : ''}>${l}</option>`).join('')}</select>`) +
      this.leitorHtml('Cartao.registarPorCartao', 'Leitor do cartão') +
      (f ? `<div class="posto-feedback ${f.cor}">${f.criancaId ? UI.avatar(DB.get('criancas', f.criancaId), 'avatar pf-foto') : ''}<div class="pf-tipo">${UI.esc(f.tipo)}</div><div class="pf-nome">${UI.esc(f.nome)}</div><div class="pf-info">${UI.esc(f.info)}</div>${f.alerta ? `<div class="pf-alerta">${UI.esc(f.alerta)}</div>` : ''}</div>`
        : `<div class="posto-feedback espera"><div class="pf-tipo">À espera do cartão…</div><div class="pf-info">${UI.data(h)}</div></div>`) +
      `<h3 class="sub">Registos de hoje com o cartão</h3>` +
      UI.tabela(['Hora', 'Aluno', 'Turma', 'Registo'], regs.map(r => { const c = DB.get('criancas', r.c) || {}; return [`<strong>${UI.esc(r.hora)}</strong>`, UI.esc(c.nome || ''), UI.esc(c.turma || ''), UI.badge(r.tipo, r.tipo === 'Entrada' ? 'verde' : 'azul')]; }), 'Ainda não há registos com o cartão hoje.');
    this.ligarLeitor(c => this.registarPorCartao(c));
  },
  registarPorCartao(c) {
    if (!c) return;
    const agora = Date.now(), h = Util.hoje(), hora = Util.agora();
    if (this.ultimaLeitura[c.id] && agora - this.ultimaLeitura[c.id] < 60000) {
      this.feedback = { criancaId: c.id, cor: 'cinza', tipo: 'Cartão já lido', nome: c.nome, info: 'Leitura repetida há menos de 1 minuto. Ignorada.' };
      this.som(false); App.render(); return;
    }
    this.ultimaLeitura[c.id] = agora;
    let p = Adm.presenca(c.id, h);
    const alerta = c.saude?.alergias ? 'Alergia: ' + c.saude.alergias : '';
    if (this.modoPosto !== 'saida' && (!p || !p.entrada)) {
      if (!p) p = DB.insert('presencas', { criancaId: c.id, data: h });
      Object.assign(p, { entrada: hora, entreguePor: 'Cartão do aluno', viaCartao: true, registadoPor: App.user.nome });
      DB.save();
      Notif.criar(c.id, 'entrada', 'Entrada na escola', `${c.nome} entrou na escola às ${hora}.`);
      this.feedback = { criancaId: c.id, cor: 'verde', tipo: 'ENTRADA', nome: c.nome, info: `${c.turma || ''} · ${hora}`, alerta };
      this.som(true);
    } else if (this.modoPosto !== 'entrada' && p && p.entrada && !p.saida) {
      Object.assign(p, { saida: hora, recolhidoPor: 'Cartão do aluno', saidaCartao: true, registadoPor: App.user.nome });
      DB.save();
      Notif.criar(c.id, 'saida', 'Saída da escola', `${c.nome} saiu da escola às ${hora}.`);
      this.feedback = { criancaId: c.id, cor: 'azul', tipo: 'SAÍDA', nome: c.nome, info: `${c.turma || ''} · ${hora} · Autorizados: ${Adm.autorizados(c).join(', ') || '—'}` };
      this.som(true);
    } else {
      this.feedback = { criancaId: c.id, cor: 'amarelo', tipo: p && p.saida ? 'Já saiu hoje' : 'Já entrou hoje', nome: c.nome, info: p ? `Entrada ${p.entrada || '—'} · Saída ${p.saida || '—'}` : '' };
      this.som(false);
    }
    App.render();
  },

  /* ---------- Venda com cartão (loja escolar) ---------- */
  // Itens à venda: ementa de hoje (refeições) + produtos marcados para venda
  ementaHoje() {
    const h = Util.hoje();
    return DB.list('ementa').filter(e => e.data === h && e.disponivel !== false && Number(e.preco) > 0)
      .sort((a, b) => (a.ordem || 0) - (b.ordem || 0))
      .map(e => ({ id: e.id, nome: `${e.refeicao}: ${e.prato}`, prato: e.prato, descricao: e.descricao, alergenios: e.alergenios || [], precoVenda: Number(e.preco), quantidade: 9999, controlaStock: false, unidade: '', ementa: true, categoria: 'Ementa de hoje' }));
  },
  produtosVenda() { return [...this.ementaHoje(), ...DB.list('produtos').filter(p => p.venda && Number(p.precoVenda) > 0).sort((a, b) => (a.categoria + a.nome).localeCompare(b.categoria + b.nome))]; },
  semStock(p) { return p.controlaStock !== false && !p.ementa && Number(p.quantidade) <= 0; },
  limiteStock(p) { return p.controlaStock === false || p.ementa ? Infinity : Number(p.quantidade); },
  /* Categorias na venda: separadores (Ementa de hoje, Bebidas, Refeições, Sobremesas…) */
  catVenda: '',
  iconeCat(c) { const n = (c || '').toLowerCase(); return n.includes('ementa') ? '🍽' : n.includes('bebida') ? '🥤' : n.includes('refei') ? '🍲' : n.includes('sobremesa') ? '🍰' : n.includes('lanche') || n.includes('snack') ? '🥪' : n.includes('fruta') ? '🍎' : n.includes('doce') ? '🍬' : n.includes('papel') || n.includes('material') ? '✏️' : '🛒'; },
  categoriasVenda(prods) { return [...new Set(prods.map(p => p.categoria || 'Outros'))]; },
  abasCategorias(prods) {
    const cats = this.categoriasVenda(prods);
    if (this.catVenda && !cats.includes(this.catVenda)) this.catVenda = '';
    if (cats.length < 2) return '';
    this._cats = ['', ...cats];
    const b = (i, t, n) => `<button type="button" class="pv-aba ${this.catVenda === this._cats[i] ? 'ativa' : ''}" onclick="Cartao.catVenda=Cartao._cats[${i}];App.render()">${t} <small>${n}</small></button>`;
    return `<div class="pv-abas">${b(0, '📋 Todos', prods.length)}${cats.map((c, i) => b(i + 1, this.iconeCat(c) + ' ' + UI.esc(c), prods.filter(p => (p.categoria || 'Outros') === c).length)).join('')}</div>`;
  },
  porCategoria(prods) {
    if (this.catVenda) return prods.filter(p => (p.categoria || 'Outros') === this.catVenda);
    const cats = this.categoriasVenda(prods);
    if (cats.length < 2) return prods;
    return cats.flatMap(c => [{ _titulo: c }, ...prods.filter(p => (p.categoria || 'Outros') === c)]);
  },
  item(id) { return this.produtosVenda().find(p => p.id === id) || DB.get('produtos', id); },
  renderVenda(el) {
    const c = this.vendaCrianca && DB.get('criancas', this.vendaCrianca);
    const prods = this.produtosVenda();
    let painel;
    if (!c) {
      painel = `<div class="posto-feedback espera"><div class="pf-tipo">Passe o cartão do aluno</div><div class="pf-info">${prods.length} produto(s) à venda</div></div>`;
    } else {
      const pr = Carteira.prefs(c.id), saldo = Carteira.saldo(c.id), lim = Number(pr.limiteDiario) || 0, gasto = Carteira.gastoHoje(c.id);
      const itens = Object.entries(this.carrinho).map(([id, q]) => ({ p: this.item(id), q })).filter(x => x.p);
      const total = itens.reduce((s, x) => s + x.q * Number(x.p.precoVenda), 0);
      painel = `<div class="venda-grid"><div>
          <div class="venda-aluno">${UI.avatar(c)}<div><strong>${UI.esc(c.nome)}</strong><span>${UI.esc(c.turma || '')}</span>
            ${c.saude?.alergias ? `<span class="badge vermelho">Alergia: ${UI.esc(c.saude.alergias)}</span>` : ''}</div>
            <div class="venda-saldo"><small>Saldo</small><strong class="${saldo <= 0 ? 'txt-vermelho' : ''}">${UI.money(saldo)}</strong>${lim ? `<small>Limite diário ${UI.money(lim)} · gasto hoje ${UI.money(gasto)}</small>` : ''}</div>
            <button class="btn peq" onclick="Cartao.vendaCrianca=null;Cartao.carrinho={};App.render()">Trocar aluno</button></div>
          ${this.abasCategorias(prods)}
          <div class="produtos-venda">${this.porCategoria(prods).map(p => {
            if (p._titulo) return `<h4 class="pv-cat">${this.iconeCat(p._titulo)} ${UI.esc(p._titulo)}</h4>`;
            const bloq = pr.bloqueados.includes(p.id), sem = this.semStock(p), alg = Alergias.conflito(c.saude?.alergias, p);
            return `<button type="button" class="pv ${bloq ? 'bloqueado' : ''} ${alg.length ? 'alergia' : ''}" ${sem ? 'disabled' : ''} onclick="Cartao.adicionar('${p.id}')">
              <strong>${UI.esc(p.nome)}</strong><span>${UI.money(p.precoVenda)}</span><small>${alg.length ? '⚠ Alergia: ' + UI.esc(alg.join(', ')) : bloq ? '⛔ Bloqueado pelos pais' : sem ? 'Esgotado' : p.ementa ? '🍽 Ementa de hoje' : p.controlaStock === false ? UI.esc(p.categoria || '') : `${UI.esc(p.quantidade)} ${UI.esc(p.unidade || '')}`}</small></button>`;
          }).join('') || '<div class="vazio">Não há nada à venda. Crie a ementa de hoje (Cantina → Ementa) ou, em Armazém → Produtos, marque produtos como "Vende-se aos alunos".</div>'}</div></div>
        <div class="carrinho"><h3>Compra</h3>${itens.length ? itens.map(x => `<div class="cr-linha"><span>${UI.esc(x.p.nome)}<small class="cr-cat">${UI.esc(x.p.categoria || '')}</small></span>
            <div class="cr-qtd"><button type="button" class="btn peq" onclick="Cartao.mudarQtd('${x.p.id}',-1)">−</button><b>${x.q}</b><button type="button" class="btn peq" onclick="Cartao.mudarQtd('${x.p.id}',1)">+</button></div>
            <strong>${UI.money(x.q * x.p.precoVenda)}</strong></div>`).join('') : '<p class="suave">Toque nos produtos para adicionar.</p>'}
          <div class="cr-total">Total <strong>${UI.money(total)}</strong></div>
          <div class="cr-total">Saldo depois <strong class="${saldo - total < 0 ? 'txt-vermelho' : ''}">${UI.money(saldo - total)}</strong></div>
          <button class="btn prim grande" ${itens.length ? '' : 'disabled'} onclick="Cartao.confirmarVenda()">Confirmar compra</button>
          <button class="btn grande" onclick="Carteira.carregar('${c.id}')">Carregar saldo</button></div></div>`;
    }
    const vendasHoje = DB.list('movimentosCarteira').filter(m => m.tipo === 'Compra' && m.data === Util.hoje());
    el.innerHTML = UI.cabecalho('Venda com cartão', 'Cantina e loja escolar: o aluno paga refeições e produtos com o saldo do cartão',
      `<span class="suave">Vendido hoje: <strong>${UI.money(-Util.soma(vendasHoje, 'valor'))}</strong> (${vendasHoje.length})</span>`) +
      this.leitorHtml('Cartao.escolherVenda', 'Leitor do cartão') + painel;
    this.ligarLeitor(c2 => this.escolherVenda(c2));
  },
  escolherVenda(c) { if (!c) return; this.vendaCrianca = c.id; this.carrinho = {}; this.som(true); App.render(); },
  recusarAlergia(c, p, alg) {
    this.som(false);
    Notif.criar(c.id, 'alergia', 'Compra recusada por alergia', `${c.nome} pediu "${p.nome}", que contém ${alg.join(', ').toLowerCase()}. Como na ficha consta alergia, a venda foi recusada.`);
    UI.modal('Venda recusada: alergia', `<div class="painel-alerta"><h3>⚠ ${UI.esc(p.nome)}</h3><p><strong>${UI.esc(c.nome)}</strong> tem alergia registada: <strong>${UI.esc(c.saude.alergias)}</strong>.</p><p>Este ${p.ementa ? 'prato' : 'produto'} contém: <strong>${UI.esc(alg.join(', '))}</strong>. Não pode ser vendido.</p><p class="suave">Os pais foram avisados na app.</p></div>`, {});
  },
  adicionar(pid) {
    const c = DB.get('criancas', this.vendaCrianca), p = this.item(pid);
    const alg = Alergias.conflito(c.saude?.alergias, p);
    if (alg.length) { this.recusarAlergia(c, p, alg); return; }
    if (Carteira.prefs(c.id).bloqueados.includes(pid)) {
      this.som(false);
      Notif.criar(c.id, 'produto_bloqueado', 'Tentativa de compra bloqueada', `${c.nome} tentou comprar "${p.nome}", que bloqueou na app. A compra não foi feita.`);
      UI.modal('Produto bloqueado', `<div class="painel-alerta"><h3>⛔ ${UI.esc(p.nome)}</h3><p>Os pais de <strong>${UI.esc(c.nome)}</strong> bloquearam este produto. Não pode ser vendido.</p><p class="suave">Os pais foram avisados na app.</p></div>`, {});
      return;
    }
    const q = (this.carrinho[pid] || 0) + 1;
    if (q > this.limiteStock(p)) { UI.toast(`Só há ${p.quantidade} no armazém.`, 'erro'); return; }
    this.carrinho[pid] = q; App.render();
  },
  mudarQtd(pid, d) { const q = (this.carrinho[pid] || 0) + d; if (q <= 0) delete this.carrinho[pid]; else if (q <= this.limiteStock(this.item(pid))) this.carrinho[pid] = q; App.render(); },
  confirmarVenda() {
    const c = DB.get('criancas', this.vendaCrianca), cfg = DB.data.config;
    const itens = Object.entries(this.carrinho).map(([id, q]) => ({ p: this.item(id), q })).filter(x => x.p);
    const total = itens.reduce((s, x) => s + x.q * Number(x.p.precoVenda), 0), saldo = Carteira.saldo(c.id), pr = Carteira.prefs(c.id);
    const bloq = itens.filter(x => pr.bloqueados.includes(x.p.id));
    if (bloq.length) { UI.toast('Há produtos bloqueados na compra.', 'erro'); return; }
    const comAlergia = itens.find(x => Alergias.conflito(c.saude?.alergias, x.p).length);
    if (comAlergia) { delete this.carrinho[comAlergia.p.id]; this.recusarAlergia(c, comAlergia.p, Alergias.conflito(c.saude?.alergias, comAlergia.p)); return; }
    if (total > saldo) {
      this.som(false);
      Notif.criar(c.id, 'saldo_insuficiente', 'Saldo insuficiente', `${c.nome} tentou fazer uma compra de ${UI.num(total)} ${cfg.moeda}, mas o saldo é ${UI.num(saldo)} ${cfg.moeda}. Carregue o saldo na tesouraria.`);
      UI.modal('Saldo insuficiente', `<div class="painel-alerta"><h3>Saldo insuficiente</h3><p>Total ${UI.money(total)} · Saldo ${UI.money(saldo)}</p><p class="suave">Os pais foram avisados na app.</p></div>`, { rodape: `<button type="button" class="btn prim" onclick="UI.fechar();Carteira.carregar('${c.id}')">Carregar saldo</button>` });
      return;
    }
    const lim = Number(pr.limiteDiario) || 0;
    if (lim && Carteira.gastoHoje(c.id) + total > lim) {
      this.som(false);
      Notif.criar(c.id, 'limite_diario', 'Limite diário atingido', `${c.nome} tentou gastar ${UI.num(total)} ${cfg.moeda}, mas já passaria o limite diário de ${UI.num(lim)} ${cfg.moeda} que definiu.`);
      UI.modal('Limite diário', `<div class="painel-alerta"><h3>Limite diário atingido</h3><p>Os pais definiram um limite de ${UI.money(lim)} por dia. Hoje já gastou ${UI.money(Carteira.gastoHoje(c.id))}.</p></div>`, {});
      return;
    }
    const hora = Util.agora();
    DB.insert('movimentosCarteira', { criancaId: c.id, data: Util.hoje(), hora, tipo: 'Compra', valor: -total, descricao: itens.map(x => `${x.q}× ${x.p.nome}`).join(', '), itens: itens.map(x => ({ produtoId: x.p.id, nome: x.p.nome, qtd: x.q, preco: Number(x.p.precoVenda) })), operador: App.user.nome });
    itens.filter(x => !x.p.ementa && x.p.controlaStock !== false).forEach(x => {
      x.p.quantidade = Math.round((Number(x.p.quantidade) - x.q) * 1000) / 1000;
      DB.data.movimentos.push({ id: Util.uid(), produtoId: x.p.id, produtoNome: x.p.nome, tipo: 'Saída', quantidade: x.q, data: Util.hoje(), motivo: 'Venda ao aluno', responsavel: App.user.nome, obs: c.nome });
    });
    DB.save();
    const novo = saldo - total;
    Notif.criar(c.id, 'compra', 'Compra na escola', `${c.nome} comprou ${itens.map(x => `${x.q}× ${x.p.nome}`).join(', ')} (${UI.num(total)} ${cfg.moeda}). Saldo: ${UI.num(novo)} ${cfg.moeda}.`);
    if (novo <= 0) Notif.criar(c.id, 'saldo_esgotado', 'Saldo esgotado', `O saldo de ${c.nome} terminou. Carregue o saldo para poder comprar na escola.`);
    else if (novo <= Number(cfg.saldoMinimo || 0)) Notif.criar(c.id, 'saldo_baixo', 'Saldo baixo', `O saldo de ${c.nome} está baixo: ${UI.num(novo)} ${cfg.moeda}.`);
    this.som(true); UI.toast(`Compra registada. Saldo: ${UI.num(novo)} ${cfg.moeda}`);
    this.vendaCrianca = null; this.carrinho = {}; App.render();
  }
};

/* =========================================================
   CARTEIRA (saldo do aluno)
   ========================================================= */
const Carteira = {
  METODOS: ['Numerário', 'Multicaixa / TPA', 'Transferência bancária', 'Multicaixa Express'],
  filtro: '',
  saldo(cid) { return Math.round(DB.list('movimentosCarteira').filter(m => m.criancaId === cid).reduce((s, m) => s + Number(m.valor), 0) * 100) / 100; },
  gastoHoje(cid) { const h = Util.hoje(); return -DB.list('movimentosCarteira').filter(m => m.criancaId === cid && m.tipo === 'Compra' && m.data === h).reduce((s, m) => s + Number(m.valor), 0); },
  prefs(cid) { const p = DB.get('preferenciasPais', cid) || { id: cid, bloqueados: [], limiteDiario: 0 }; if (!Array.isArray(p.bloqueados)) p.bloqueados = []; return p; },

  render(el) {
    const q = this.filtro.toLowerCase(), mes = Util.mesAtual(), movs = DB.list('movimentosCarteira');
    const cs = DB.list('criancas').filter(c => c.ativo && (!q || c.nome.toLowerCase().includes(q))).sort((a, b) => a.nome.localeCompare(b.nome));
    const total = DB.list('criancas').reduce((s, c) => s + this.saldo(c.id), 0);
    const carreg = Util.soma(movs.filter(m => m.tipo === 'Carregamento' && m.data.slice(0, 7) === mes), 'valor');
    const vend = -Util.soma(movs.filter(m => m.tipo === 'Compra' && m.data.slice(0, 7) === mes), 'valor');
    const zero = cs.filter(c => this.saldo(c.id) <= 0).length;
    el.innerHTML = UI.cabecalho('Carteiras dos alunos', 'Saldo de cada aluno para comprar na escola com o cartão', `<a class="btn" href="#/venda">💳 Venda com cartão</a>`) +
      `<div class="kpis">${UI.cartao('Saldo total dos alunos', UI.money(total), 'dinheiro dos pais à guarda da escola', 'azul')}${UI.cartao('Carregado em ' + UI.mes(mes), UI.money(carreg), '', 'verde')}
        ${UI.cartao('Vendido em ' + UI.mes(mes), UI.money(vend), 'loja escolar')}${UI.cartao('Sem saldo', zero, 'alunos', zero ? 'amarelo' : '')}</div>
      <div class="barra"><input type="search" placeholder="Pesquisar aluno…" value="${UI.esc(this.filtro)}" onchange="Carteira.filtro=this.value;App.render()"></div>` +
      UI.tabela(['Aluno', 'Turma', 'Saldo', 'Gasto hoje', 'Limite diário', 'Produtos bloqueados', ''], cs.map(c => {
        const s = this.saldo(c.id), p = this.prefs(c.id);
        return [`<strong>${UI.esc(c.nome)}</strong>${c.cartao ? '' : ' ' + UI.badge('Sem cartão', 'cinza')}`, UI.esc(c.turma), `<strong class="${s <= 0 ? 'txt-vermelho' : ''}">${UI.money(s)}</strong>`,
          UI.money(this.gastoHoje(c.id)), p.limiteDiario ? UI.money(p.limiteDiario) : '—', p.bloqueados.length || '—',
          `<div class="acoes-linha"><button class="btn prim peq" onclick="Carteira.carregar('${c.id}')">Carregar</button><button class="btn peq" onclick="Carteira.extrato('${c.id}')">Extrato</button></div>`];
      }), 'Sem alunos.') +
      `<p class="nota">Os pais carregam o saldo pagando na tesouraria (ou por transferência). Na app veem o saldo, as compras, e podem bloquear produtos e pôr um limite diário. Quando o saldo acaba, recebem um alerta.</p>`;
  },
  carregar(cid) {
    const c = DB.get('criancas', cid);
    UI.modal('Carregar saldo — ' + c.nome, `<p>Saldo atual: <strong>${UI.money(this.saldo(cid))}</strong></p><div class="grade">
      ${UI.campo(`Valor (${DB.data.config.moeda})`, 'valor', '', { tipo: 'number', min: 0, req: true })}
      ${UI.campo('Forma de pagamento', 'metodo', 'Numerário', { tipo: 'select', opcoes: this.METODOS })}
      ${UI.campo('Data', 'data', Util.hoje(), { tipo: 'date', req: true })}
      ${UI.campo('Referência / talão', 'referencia', '')}</div>`, {
      botao: 'Carregar e emitir recibo',
      onSubmit: d => {
        if (!(d.valor > 0)) { UI.toast('Indique o valor.', 'erro'); return false; }
        const cfg = DB.data.config, ano = d.data.slice(0, 4);
        if (String(cfg.anoCarregamento) !== ano) { cfg.anoCarregamento = ano; cfg.proxCarregamento = 1; }
        const numero = `CR ${ano}/${String(cfg.proxCarregamento || 1).padStart(4, '0')}`; cfg.proxCarregamento = (Number(cfg.proxCarregamento) || 1) + 1;
        const m = DB.insert('movimentosCarteira', { criancaId: cid, data: d.data, hora: Util.agora(), tipo: 'Carregamento', valor: d.valor, metodo: d.metodo, referencia: d.referencia, numero, descricao: 'Carregamento de saldo', operador: App.user.nome });
        Notif.criar(cid, 'carregamento', 'Saldo carregado', `Foram carregados ${UI.num(d.valor)} ${cfg.moeda} no cartão de ${c.nome}. Saldo: ${UI.num(this.saldo(cid))} ${cfg.moeda}.`);
        UI.toast('Saldo carregado.');
        setTimeout(() => { App.render(); this.recibo(m.id); }, 0);
      }
    });
  },
  recibo(id) {
    const m = DB.get('movimentosCarteira', id), c = DB.get('criancas', m.criancaId) || {}, cfg = DB.data.config, e = c.encarregado1 || {};
    UI.modal('Recibo de carregamento', `<div class="fatura">
      <div class="fat-topo"><div><h2>${UI.esc(cfg.nome)}</h2><p>${[cfg.morada, [cfg.nif ? 'NIF: ' + cfg.nif : '', cfg.telefone ? 'Tel.: ' + cfg.telefone : ''].filter(Boolean).join(' · ')].filter(Boolean).map(x => UI.esc(x)).join('<br>')}</p></div>
        <div class="fat-num"><strong>RECIBO DE CARREGAMENTO</strong><br>Nº ${UI.esc(m.numero || '')}<br>Data: ${UI.data(m.data)} ${UI.esc(m.hora || '')}</div></div>
      <div class="fat-cliente"><div><span>Encarregado</span><strong>${UI.esc(e.nome || '—')}</strong></div><div><span>Aluno</span><strong>${UI.esc(c.nome || '')}</strong><small>Cartão ${UI.esc(c.cartao?.codigo || '—')}</small></div></div>
      <table class="fat-itens"><tbody><tr><td>Carregamento de saldo do cartão do aluno</td><td class="dir">${UI.money(m.valor)}</td></tr></tbody>
        <tfoot><tr><td>TOTAL RECEBIDO</td><td class="dir">${UI.money(m.valor)}</td></tr></tfoot></table>
      <p class="fat-rodape">Forma de pagamento: ${UI.esc(m.metodo || '')}${m.referencia ? ' · Ref.: ' + UI.esc(m.referencia) : ''}<br>Valor para compras na loja escolar. Emitido por: ${UI.esc(m.operador || '')}.</p>
      <div class="fat-assin"><div>A Tesouraria</div><div>O(A) Encarregado(a)</div></div></div>`, {
      largo: true, rodape: `<button type="button" class="btn prim" onclick="window.print()">Imprimir / Guardar PDF</button>`
    });
  },
  extrato(cid) {
    const c = DB.get('criancas', cid), l = DB.list('movimentosCarteira').filter(m => m.criancaId === cid).sort((a, b) => (b.data + (b.hora || '')).localeCompare(a.data + (a.hora || '')));
    UI.modal('Extrato — ' + c.nome, `<p>Saldo atual: <strong>${UI.money(this.saldo(cid))}</strong></p>` +
      UI.tabela(['Data', 'Movimento', 'Descrição', 'Valor', ''], l.map(m => [`${UI.data(m.data)} <small>${UI.esc(m.hora || '')}</small>`, UI.badge(m.tipo, m.valor >= 0 ? 'verde' : 'azul'), UI.esc(m.descricao || ''),
        `<strong class="${m.valor < 0 ? 'txt-vermelho' : 'txt-verde'}">${m.valor > 0 ? '+' : ''}${UI.money(m.valor)}</strong>`,
        m.tipo === 'Carregamento' ? `<button type="button" class="btn peq" onclick="Carteira.recibo('${m.id}')">Recibo</button>` : '']), 'Sem movimentos.'), {
      largo: true, rodape: `<button type="button" class="btn" onclick="Carteira.ajuste('${cid}')">Acerto / devolução</button><button type="button" class="btn prim" onclick="Carteira.carregar('${cid}')">Carregar</button>`
    });
  },
  ajuste(cid) {
    const c = DB.get('criancas', cid);
    UI.modal('Acerto de saldo — ' + c.nome, `<div class="grade">
      ${UI.campo('Tipo', 'tipo', 'Devolução ao encarregado', { tipo: 'select', opcoes: ['Devolução ao encarregado', 'Correção (aumentar)', 'Correção (diminuir)'], largo: true })}
      ${UI.campo(`Valor (${DB.data.config.moeda})`, 'valor', '', { tipo: 'number', min: 0, req: true })}
      ${UI.campo('Forma (se devolução)', 'metodo', 'Numerário', { tipo: 'select', opcoes: this.METODOS })}
      ${UI.campo('Motivo', 'descricao', '', { req: true, largo: true })}</div>`, {
      onSubmit: d => {
        if (!(d.valor > 0)) { UI.toast('Indique o valor.', 'erro'); return false; }
        const neg = d.tipo !== 'Correção (aumentar)';
        if (neg && d.valor > this.saldo(cid)) { UI.toast('O valor é maior do que o saldo.', 'erro'); return false; }
        DB.insert('movimentosCarteira', { criancaId: cid, data: Util.hoje(), hora: Util.agora(), tipo: d.tipo.startsWith('Devolução') ? 'Devolução' : 'Acerto', valor: neg ? -d.valor : d.valor, metodo: d.tipo.startsWith('Devolução') ? d.metodo : '', descricao: d.descricao, operador: App.user.nome });
        UI.toast('Acerto registado.'); App.render();
      }
    });
  }
};

Pages.cartoes = { titulo: 'Cartões dos alunos', icone: '🪪', area: 'administracao', render: el => Cartao.renderCartoes(el) };
Pages.posto = { titulo: 'Posto de entrada', icone: '📲', area: 'administracao', render: el => Cartao.renderPosto(el) };
Pages.venda = { titulo: 'Venda com cartão', icone: '💳', area: 'cantina', render: el => Cartao.renderVenda(el) };
Pages.carteiras = { titulo: 'Carteiras (saldo)', icone: '👛', area: 'tesouraria', render: el => Carteira.render(el) };
