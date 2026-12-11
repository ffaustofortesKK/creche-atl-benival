/* =========================================================
   LIGAÇÃO COM OS PAIS (lado da escola)
   - Notificações que aparecem na app dos encarregados
   - Acessos dos pais (telefone + PIN)
   - Eventos (passeios, festas, reuniões) com valor a pagar
   - Avisos aos pais
   ========================================================= */

const Notif = {
  TIPOS: { entrada: ['Entrada', 'verde'], saida: ['Saída', 'azul'], compra: ['Compra', 'cinza'], carregamento: ['Carregamento', 'verde'], saldo_baixo: ['Saldo baixo', 'amarelo'], saldo_esgotado: ['Saldo esgotado', 'vermelho'], saldo_insuficiente: ['Saldo insuficiente', 'vermelho'], produto_bloqueado: ['Produto bloqueado', 'vermelho'], alergia: ['Alergia', 'vermelho'], limite_diario: ['Limite diário', 'amarelo'], evento: ['Evento', 'azul'], aviso: ['Aviso', 'azul'], pagamento: ['Pagamento', 'verde'], propina: ['Propina', 'amarelo'] },
  criar(criancaId, tipo, titulo, mensagem, extra = {}) {
    const n = { id: Util.uid(), criancaId, data: Util.hoje(), hora: Util.agora(), tipo, titulo, mensagem, lida: false, ...extra };
    DB.data.notificacoes.push(n); DB.save(); return n;
  },
  // Apaga notificações com mais de 6 meses para a base de dados não crescer sem fim
  limpar() {
    const lim = Util.addDias(Util.hoje(), -180), antes = DB.list('notificacoes').length;
    DB.data.notificacoes = DB.list('notificacoes').filter(n => n.data >= lim);
    if (DB.data.notificacoes.length !== antes) DB.save();
  }
};

const PaisEscola = {
  filtroNotif: '',

  telNorm(t) { const d = String(t || '').replace(/\D/g, ''); return d.slice(-9); },
  pinHash(tel, pin) { return sha256(this.telNorm(tel) + ':' + String(pin)); },
  pinNovo() { let p; do { p = String(Math.floor(100000 + Math.random() * 900000)); } while (/^(\d)\1+$/.test(p)); return p; },
  linkApp() {
    const cfg = DB.data.config;
    let base = cfg.linkAppPais || '';
    // Só usa o endereço atual quando o sistema está aberto no próprio site da creche (GitHub Pages).
    // Aberto no PC, na pré-visualização ou noutro sítio, usa sempre o endereço público da app.
    if (!base) { try { if (/\.github\.io$/i.test(location.hostname)) base = location.href.replace(/[^/]*([?#].*)?$/, '') + 'pais.html'; } catch (e) { } }
    if (!base) base = 'https://ffaustofortesKK.github.io/creche-atl-benival/pais.html';
    const s = Nuvem.codigoPais();
    return s ? base + '#s=' + s : base;
  },

  // Encarregados com telefone, agrupados (um pai com 2 filhos = 1 acesso)
  encarregados() {
    const m = {};
    DB.list('criancas').filter(c => c.ativo).forEach(c => {
      [c.encarregado1, c.encarregado2].forEach(e => {
        if (!e || !e.nome) return;
        [e.telefone, e.whatsapp].map(t => this.telNorm(t)).filter(t => t.length === 9).forEach(t => {
          const x = m[t] = m[t] || { telefone: t, nome: e.nome, whatsapp: e.whatsapp || e.telefone, criancas: [] };
          if (!x.criancas.includes(c.id)) x.criancas.push(c.id);
        });
      });
    });
    return Object.values(m).sort((a, b) => a.nome.localeCompare(b.nome));
  },
  // Mantém atualizada a lista de filhos de cada acesso
  sincronizarAcessos() {
    const enc = {}; this.encarregados().forEach(e => enc[e.telefone] = e);
    let mudou = false;
    DB.list('acessosPais').forEach(a => {
      const ids = (enc[a.telefone] ? enc[a.telefone].criancas : []).slice().sort();
      if (JSON.stringify(ids) !== JSON.stringify((a.criancaIds || []).slice().sort())) { a.criancaIds = ids; mudou = true; }
    });
    return mudou;
  },

  /* ================= ACESSOS DOS PAIS ================= */
  renderAcessos(el) {
    if (this.sincronizarAcessos()) DB.save();
    const enc = this.encarregados(), acessos = {}; DB.list('acessosPais').forEach(a => acessos[a.telefone] = a);
    const ativos = DB.list('acessosPais').filter(a => a.ativo !== false).length;
    el.innerHTML = UI.cabecalho('App dos encarregados', 'Dê acesso aos pais: entram na app com o número de telefone e um PIN',
      `<a class="btn" href="pais.html" target="_blank" rel="noopener">Ver a app dos pais</a><button class="btn" onclick="PaisEscola.cartaGeral()">Instruções para os pais</button><button class="btn" onclick="PaisEscola.receberAlteracoes()">📥 Receber alterações dos pais</button><button class="btn prim" onclick="PaisEscola.enviarATodas()">📤 Enviar atualização a todas</button>`) +
      `<div class="kpis">${UI.cartao('Encarregados com telefone', enc.length)}${UI.cartao('Com acesso ativo', ativos, '', 'verde')}${UI.cartao('Sem acesso', enc.filter(e => !acessos[e.telefone]).length, '', 'amarelo')}
        ${UI.cartao('Ligação online', Nuvem.ativa() ? 'Ligada' : 'Desligada', Nuvem.ativa() ? 'os pais veem os dados' : 'ver Configurações', Nuvem.ativa() ? 'verde' : 'vermelho')}</div>` +
      (Nuvem.ativa() ? '' : `<div class="painel-ok" style="background:#eff6ff;color:#1e3a8a"><strong>Sem ligação online: use as atualizações por WhatsApp.</strong> Carregue em "📤 Atualização" num encarregado (ou "Enviar atualização a todas"). O pai recebe um link com os dados dos filhos, protegido pelo PIN dele. O que o pai mudar na app (bloqueios, ficha, eventos) chega-lhe por WhatsApp num código: cole-o em "📥 Receber alterações dos pais". Com a <a href="#/configuracoes">ligação online</a> tudo passa a ser automático.</div>`) +
      UI.tabela(['Encarregado', 'Telefone', 'Filhos', 'Acesso', ''], enc.map(e => {
        const a = acessos[e.telefone];
        return [`<strong>${UI.esc(e.nome)}</strong>`, UI.esc(e.telefone), e.criancas.map(id => UI.esc(Adm.nome(id))).join('<br>'),
          !a ? UI.badge('Sem acesso', 'cinza') : a.ativo === false ? UI.badge('Bloqueado', 'vermelho') : UI.badge('Ativo desde ' + UI.data(a.criadoEm), 'verde'),
          `<div class="acoes-linha">${!a ? `<button class="btn prim peq" onclick="PaisEscola.criarAcesso('${e.telefone}')">Criar acesso</button>`
            : `${a.ativo === false ? '' : `<button class="btn peq prim" onclick="PaisEscola.enviarAtualizacao('${e.telefone}')">📤 Atualização</button>`}<button class="btn peq" onclick="PaisEscola.criarAcesso('${e.telefone}')">Novo PIN</button><button class="btn peq ${a.ativo === false ? '' : 'perigo'}" onclick="PaisEscola.alternar('${a.id}')">${a.ativo === false ? 'Ativar' : 'Bloquear'}</button>`}</div>`];
      }), 'Não há encarregados com telefone registado. Preencha o telefone na ficha de cada criança.') +
      `<p class="nota">O PIN só é mostrado uma vez, quando é criado. Se o encarregado o esquecer, carregue em "Novo PIN". O sistema guarda apenas um código cifrado do PIN.</p>`;
  },
  gerarAcesso(tel) {
    const e = this.encarregados().find(x => x.telefone === tel); if (!e) return null;
    const pin = this.pinNovo();
    let a = DB.list('acessosPais').find(x => x.telefone === tel);
    if (!a) a = DB.insert('acessosPais', { id: 'tel' + tel, telefone: tel, criadoEm: Util.hoje() });
    Object.assign(a, { nome: e.nome, pinHash: this.pinHash(tel, pin), ativo: true, criancaIds: e.criancas.slice().sort(), pinDefinidoEm: new Date().toISOString() });
    DB.save();
    return { enc: e, pin };
  },
  criarAcesso(tel) { const r = this.gerarAcesso(tel); if (r) this.mostrarPin(r.enc, r.pin); },
  mensagemAcesso(e, pin) {
    const cfg = DB.data.config, link = this.linkApp();
    return `Olá ${e.nome}! A ${cfg.nome} tem uma app para acompanhar ${e.criancas.map(id => Adm.nome(id)).join(' e ')}: presenças, propinas, saldo do cartão e eventos.\n\n1) Abra: ${link}\n2) Entre com o telefone ${e.telefone} e o PIN ${pin}\n3) No Android carregue em "Instalar aplicação"; no iPhone use Partilhar > Adicionar ao ecrã principal.\n\nGuarde o PIN só para si.`;
  },
  mostrarPin(e, pin) {
    const msg = this.mensagemAcesso(e, pin);
    UI.modal('Acesso criado — ' + e.nome, `<div class="pin-caixa"><small>PIN de acesso</small><strong>${pin.replace(/(\d{3})(\d{3})/, '$1 $2')}</strong><small>Telefone: ${UI.esc(e.telefone)}</small></div>
      <p class="nota">Anote ou envie agora: o PIN não volta a ser mostrado.</p>${this.htmlCarta(e, pin)}`, {
      largo: true, rodape: `${UI.btnWa(e.whatsapp, msg, 'Enviar por WhatsApp')}<button type="button" class="btn prim" onclick="window.print()">Imprimir carta</button>`
    });
    App.render();
  },
  htmlCarta(e, pin) {
    const cfg = DB.data.config, link = this.linkApp();
    return `<div class="fatura carta-pais"><div class="fat-topo"><div><h2>${UI.esc(cfg.nome)}</h2><p>${UI.esc(cfg.telefone || '')}</p></div><div class="fat-num"><strong>APP DOS ENCARREGADOS</strong><br>${UI.data(Util.hoje())}</div></div>
      <div class="carta-corpo"><div class="ca-qr">${QR.svg(link, 150, 'L')}</div><div>
        <p>Caro(a) <strong>${UI.esc(e ? e.nome : 'Encarregado(a)')}</strong>,</p>
        <p>Pode acompanhar no telemóvel ${e ? '<strong>' + e.criancas.map(id => UI.esc(Adm.nome(id))).join(' e ') + '</strong>' : 'o seu filho'}: entradas e saídas, propinas, saldo do cartão, compras e eventos.</p>
        <ol><li>Aponte a câmara do telemóvel para o código QR (ou abra <code>${UI.esc(link.split('#')[0])}</code>).</li>
          <li>Entre com o seu telefone ${e ? '<strong>' + UI.esc(e.telefone) + '</strong>' : ''} e o PIN${pin ? ': <strong>' + pin + '</strong>' : ' que recebeu da escola'}.</li>
          <li>Android: "Instalar aplicação". iPhone: Partilhar → "Adicionar ao ecrã principal".</li></ol></div></div></div>`;
  },
  /* ---------- Atualizações por WhatsApp (sem ligação online) ---------- */
  async linkPacote(tel) {
    const pinHash = PaisDados.pinEmVigor(DB.data, tel), d = PaisDados.montar(DB.data, tel, true);
    if (!pinHash || !d) throw new Error('Este encarregado não tem acesso ativo.');
    d.geradoEm = new Date().toISOString();
    const cif = await Pacote.cifrar(d, pinHash, tel);
    return { link: this.linkApp().split('#')[0] + '#p=' + tel + '.' + cif, d };
  },
  mensagemPacote(e, link) {
    const cfg = DB.data.config, agora = `${UI.data(Util.hoje())} às ${Util.agora()}`;
    return `${cfg.nome}: atualização da app dos encarregados (${agora}).\n\nAbra o link e entre com o seu telefone e PIN:\n${link}`;
  },
  async enviarAtualizacao(tel) {
    const e = this.encarregados().find(x => x.telefone === tel) || { nome: '', whatsapp: tel, criancas: [] };
    UI.modal('Atualização para ' + e.nome, '<p>A preparar…</p>', {});
    try {
      const { link } = await this.linkPacote(tel), msg = this.mensagemPacote(e, link);
      UI.modal('Atualização para ' + e.nome, `<p>Dados de <strong>${UI.esc(e.criancas.map(id => Adm.nome(id)).join(' e '))}</strong> até agora (${UI.data(Util.hoje())} ${Util.agora()}): presenças, propinas, saldo, ementa, eventos e avisos.</p>
        <p class="nota">O link vai protegido: só abre com o telefone e o PIN do encarregado. Tamanho: ${Math.round(link.length / 1000)} mil caracteres.</p>
        <textarea id="link-pacote" rows="3" style="width:100%;font-size:12px" readonly>${UI.esc(link)}</textarea>`, {
        rodape: `<button type="button" class="btn" onclick="navigator.clipboard&&navigator.clipboard.writeText(document.getElementById('link-pacote').value).then(()=>UI.toast('Link copiado.'))">Copiar link</button>${UI.btnWa(e.whatsapp || tel, msg, 'Enviar por WhatsApp')}`
      });
    } catch (x) { UI.fechar(); UI.toast(x.message, 'erro'); }
  },
  async enviarATodas() {
    const ativos = DB.list('acessosPais').filter(a => a.ativo !== false && (a.criancaIds || []).length);
    if (!ativos.length) { UI.toast('Ainda não há encarregados com acesso. Crie os acessos primeiro.', 'erro'); return; }
    UI.modal('Enviar atualização a todas as famílias', `<p>A preparar ${ativos.length} atualização(ões)…</p>`, {});
    const linhas = [];
    for (const a of ativos) {
      const e = this.encarregados().find(x => x.telefone === a.telefone) || { nome: a.nome, whatsapp: a.telefone, criancas: a.criancaIds };
      try { const { link } = await this.linkPacote(a.telefone); linhas.push([UI.esc(e.nome), UI.esc(e.criancas.map(id => Adm.nome(id)).join(', ')), UI.btnWa(e.whatsapp || a.telefone, this.mensagemPacote(e, link), 'Enviar')]); }
      catch (x) { linhas.push([UI.esc(e.nome), '', UI.badge('Erro', 'vermelho')]); }
    }
    UI.modal('Enviar atualização a todas as famílias', `<p class="nota">Carregue em "Enviar" em cada família: abre o WhatsApp com a mensagem pronta; carregue em enviar no WhatsApp e volte aqui para a seguinte.</p>` +
      UI.tabela(['Encarregado', 'Filhos', ''], linhas), { largo: true });
  },
  receberAlteracoes() {
    UI.modal('Receber alterações dos pais', `<p>Cole aqui a mensagem que o encarregado enviou por WhatsApp (pode colar várias de uma vez). O código começa por <code>BNV1:</code>.</p>
      <textarea name="_codigos" rows="7" style="width:100%" placeholder="Cole a mensagem aqui"></textarea>`, {
      botao: 'Importar alterações',
      onSubmit: (d, f) => { this.importarAlteracoes(f.elements._codigos.value); return false; }
    });
  },
  async importarAlteracoes(texto) {
    const codigos = [...String(texto).matchAll(/BNV1:(\d{9})\.([nz]\.[A-Za-z0-9_-]+)/g)];
    if (!codigos.length) { UI.toast('Não encontrei nenhum código BNV1 na mensagem.', 'erro'); return; }
    const cfg = DB.data.config; cfg.codigosPais = cfg.codigosPais || [];
    const res = [];
    for (const [, tel, cif] of codigos) {
      const id = sha256(cif).slice(0, 16), a = DB.list('acessosPais').find(x => x.telefone === tel);
      if (cfg.codigosPais.includes(id)) { res.push([UI.esc(tel), UI.badge('Já tinha sido importado', 'cinza')]); continue; }
      if (!a || a.ativo === false) { res.push([UI.esc(tel), UI.badge('Encarregado sem acesso', 'vermelho')]); continue; }
      let p;
      try { p = await Pacote.decifrar(cif, PaisDados.pinEmVigor(DB.data, tel), tel); }
      catch (x) { res.push([UI.esc(a.nome), UI.badge('Código inválido (o PIN mudou?)', 'vermelho')]); continue; }
      const feitos = this.aplicarAcoes(a, p.acoes || []);
      cfg.codigosPais.push(id); cfg.codigosPais = cfg.codigosPais.slice(-300);
      res.push([UI.esc(a.nome), feitos.length ? feitos.map(t => UI.esc(t)).join('<br>') : 'Sem alterações']);
    }
    this.processarPedidos();
    DB.save();
    UI.modal('Alterações recebidas', UI.tabela(['Encarregado', 'O que foi aplicado'], res) + (this.pendentesAutorizados().length ? `<p class="nota">Há pedidos de autorizados a recolher à espera de confirmação em <a href="#/pedidosPais" onclick="UI.fechar()">Fichas dos pais</a>.</p>` : ''), { largo: true });
    App.render();
  },
  // mesmas regras das funções pais_* da base de dados online
  aplicarAcoes(a, acoes) {
    const ok = cid => (a.criancaIds || []).includes(cid), feitos = [];
    const prefs = cid => { let p = DB.get('preferenciasPais', cid); if (!p) { p = { id: cid, bloqueados: [], limiteDiario: 0 }; DB.data.preferenciasPais.push(p); } if (!Array.isArray(p.bloqueados)) p.bloqueados = []; return p; };
    (Array.isArray(acoes) ? acoes : []).slice(0, 100).forEach(x => {
      if (!x || !ok(x.crianca)) return;
      const nome = Adm.nome(x.crianca);
      if (x.tipo === 'bloquear' && typeof x.produto === 'string') {
        const p = prefs(x.crianca); p.bloqueados = p.bloqueados.filter(i => i !== x.produto); if (x.bloquear) p.bloqueados.push(x.produto);
        const pr = DB.get('produtos', x.produto) || DB.get('ementa', x.produto);
        feitos.push(`${nome}: ${x.bloquear ? 'bloqueou' : 'desbloqueou'} ${pr ? (pr.nome || pr.prato) : 'um produto'}`);
      } else if (x.tipo === 'limite') {
        prefs(x.crianca).limiteDiario = Math.max(0, Number(x.valor) || 0); feitos.push(`${nome}: limite diário ${UI.num(x.valor)}`);
      } else if (x.tipo === 'evento' && ['Vai', 'Não vai'].includes(x.resposta) && DB.get('eventos', x.evento)) {
        const id = x.evento + '_' + x.crianca, r = { id, eventoId: x.evento, criancaId: x.crianca, resposta: x.resposta, data: Util.hoje(), por: a.nome }, i = DB.data.respostasEventos.findIndex(y => y.id === id);
        if (i >= 0) DB.data.respostasEventos[i] = r; else DB.data.respostasEventos.push(r);
        feitos.push(`${nome}: ${x.resposta} — "${DB.get('eventos', x.evento).titulo}"`);
      } else if (x.tipo === 'perfil' && ['saude', 'seguro', 'autorizados', 'foto', 'site'].includes(x.perfil) && JSON.stringify(x.dados || {}).length < 80000) {
        DB.data.pedidosPerfil.push({ id: Util.uid(), criancaId: x.crianca, tipo: x.perfil, dados: x.dados, por: a.nome, telefone: a.telefone, data: Util.hoje(), hora: Util.agora(), estado: 'Pendente' });
        feitos.push(`${nome}: ficha — ${{ saude: 'saúde', seguro: 'seguro', autorizados: 'autorizados a recolher (confirmar)', foto: 'foto', site: 'publicação no site' }[x.perfil]}`);
      }
    });
    return feitos;
  },

  cartaGeral() { UI.modal('Instruções para os pais', this.htmlCarta(null, null), { largo: true, rodape: `<button type="button" class="btn prim" onclick="window.print()">Imprimir</button>` }); },
  alternar(id) { const a = DB.get('acessosPais', id); a.ativo = a.ativo === false; DB.save(); UI.toast(a.ativo ? 'Acesso ativado.' : 'Acesso bloqueado.'); App.render(); },

  /* ================= FICHAS ATUALIZADAS PELOS PAIS ================= */
  CAMPOS: {
    saude: ['tipoSanguineo', 'alergias', 'medicacao', 'doencas', 'hospital', 'contactoEmergencia', 'vacinas'],
    seguro: ['tem', 'seguradora', 'apolice', 'cobertura', 'validade', 'contacto']
  },
  // só os campos permitidos, como texto curto (ou sim/não)
  limparDados(tipo, d) {
    d = d || {};
    if (tipo === 'autorizados') return String(d.autorizados || '').slice(0, 2000);
    if (tipo === 'foto') return String(d.foto || '');
    if (tipo === 'site') return d.autorizaSite === true;
    const o = {};
    this.CAMPOS[tipo].forEach(k => { o[k] = (k === 'vacinas' || k === 'tem') ? !!d[k] : String(d[k] ?? '').trim().slice(0, 300); });
    if (tipo === 'seguro' && o.validade && !/^\d{4}-\d{2}-\d{2}$/.test(o.validade)) o.validade = '';
    return o;
  },
  aplicarPedido(p) {
    const c = DB.get('criancas', p.criancaId); if (!c) return false;
    const v = this.limparDados(p.tipo, p.dados);
    if (p.tipo === 'autorizados') c.autorizados = v;
    else if (p.tipo === 'foto') { if (!UI.fotoValida(v)) return false; c.foto = v; }
    else if (p.tipo === 'site') { c.autorizaSite = v; if (!v) SiteEscola.retirarCrianca(c.id); }
    else c[p.tipo] = Object.assign({}, c[p.tipo] || {}, v);
    c.atualizadoPelosPais = { tipo: p.tipo, por: p.por, em: p.data + ' ' + (p.hora || '') };
    return true;
  },
  // Saúde e seguro: aplicados logo. Autorizados a recolher: esperam pela secretaria.
  processarPedidos() {
    let mudou = false;
    DB.list('pedidosPerfil').filter(p => p.estado === 'Pendente' && p.tipo !== 'autorizados').forEach(p => {
      if (this.aplicarPedido(p)) {
        Object.assign(p, { estado: 'Aplicado', aplicadoEm: Util.hoje() });
        Notif.criar(p.criancaId, 'aviso', 'Ficha atualizada', `${{ saude: 'Os dados de saúde', seguro: 'Os dados do seguro', foto: 'A nova foto', site: 'A sua escolha sobre a publicação no site' }[p.tipo] || 'Os dados'} de ${Adm.nome(p.criancaId)} foram guardados.`);
      } else Object.assign(p, { estado: 'Recusado', motivo: p.tipo === 'foto' ? 'Imagem inválida' : 'Criança não encontrada' });
      mudou = true;
    });
    return mudou;
  },
  pendentesAutorizados() { return DB.list('pedidosPerfil').filter(p => p.estado === 'Pendente' && p.tipo === 'autorizados'); },
  renderPedidos(el) {
    if (this.processarPedidos()) DB.save();
    const pend = this.pendentesAutorizados(), hist = DB.list('pedidosPerfil').filter(p => p.estado !== 'Pendente').sort((a, b) => (b.data + b.hora).localeCompare(a.data + a.hora)).slice(0, 60);
    const nomeTipo = { saude: 'Saúde', seguro: 'Seguro', autorizados: 'Autorizados a recolher', foto: 'Foto', site: 'Publicação no site' };
    const linhas = t => String(t || '').split('\n').map(x => x.trim()).filter(Boolean);
    el.innerHTML = UI.cabecalho('Fichas enviadas pelos pais', 'Saúde e seguro entram logo na ficha. Os autorizados a recolher precisam da sua confirmação.') +
      (pend.length ? pend.map(p => {
        const c = DB.get('criancas', p.criancaId) || {}, antes = linhas(c.autorizados), depois = linhas((p.dados || {}).autorizados);
        return `<div class="cartao pedido"><h3>${UI.esc(c.nome || '—')} ${UI.badge('Autorizados a recolher', 'amarelo')}</h3>
          <p class="suave">Pedido de <strong>${UI.esc(p.por)}</strong> (${UI.esc(p.telefone || '')}) em ${UI.data(p.data)} ${UI.esc(p.hora || '')}</p>
          <div class="pedido-dif"><div><h4>Atual</h4>${antes.length ? `<ul class="lista-simples">${antes.map(x => `<li>${UI.esc(x)}</li>`).join('')}</ul>` : '<p class="suave">Ninguém</p>'}</div>
            <div><h4>Pedido</h4>${depois.length ? `<ul class="lista-simples">${depois.map(x => `<li class="${antes.includes(x) ? '' : 'novo'}">${UI.esc(x)}${antes.includes(x) ? '' : ' ' + UI.badge('novo', 'verde')}</li>`).join('')}</ul>` : '<p class="suave">Ninguém (remover todos)</p>'}</div></div>
          <p class="nota">Antes de aprovar, confirme com o encarregado (por exemplo, por telefone) e peça o BI das pessoas novas quando vierem buscar a criança pela primeira vez.</p>
          <div class="acoes">${UI.btnWa(p.telefone, `Olá ${p.por}, recebemos o seu pedido para alterar as pessoas autorizadas a recolher ${c.nome}. Pode confirmar?`, 'Confirmar por WhatsApp')}
            <button class="btn perigo" onclick="PaisEscola.recusarPedido('${p.id}')">Recusar</button><button class="btn prim" onclick="PaisEscola.aprovarPedido('${p.id}')">Aprovar</button></div></div>`;
      }).join('') : `<div class="painel-ok">✔ Não há pedidos à espera de confirmação.</div>`) +
      `<h3 class="sub">Histórico</h3>` +
      UI.tabela(['Data', 'Criança', 'Ficha', 'Enviado por', 'Estado'], hist.map(p => [`${UI.data(p.data)} <small>${UI.esc(p.hora || '')}</small>`, UI.esc(Adm.nome(p.criancaId)), UI.esc(nomeTipo[p.tipo] || p.tipo), UI.esc(p.por || ''),
        p.estado === 'Recusado' ? UI.badge('Recusado', 'vermelho') + (p.motivo ? `<br><small>${UI.esc(p.motivo)}</small>` : '') : UI.badge(p.estado, 'verde')]), 'Ainda não há fichas enviadas pelos pais.');
  },
  aprovarPedido(id) {
    const p = DB.get('pedidosPerfil', id);
    UI.confirmar('Aprovar? As pessoas da lista passam a poder recolher a criança.', () => {
      this.aplicarPedido(p); Object.assign(p, { estado: 'Aprovado', aplicadoEm: Util.hoje(), aprovadoPor: App.user.nome }); DB.save();
      Notif.criar(p.criancaId, 'aviso', 'Autorizados a recolher atualizados', `A escola confirmou as pessoas autorizadas a recolher ${Adm.nome(p.criancaId)}.`);
      UI.toast('Pedido aprovado.'); App.render();
    }, 'Aprovar');
  },
  recusarPedido(id) {
    const p = DB.get('pedidosPerfil', id);
    UI.modal('Recusar pedido', `<div class="grade">${UI.campo('Motivo (o encarregado vê na app)', 'motivo', '', { largo: true, req: true, ph: 'Ex.: não conseguimos confirmar consigo por telefone' })}</div>`, {
      botao: 'Recusar', onSubmit: d => {
        Object.assign(p, { estado: 'Recusado', motivo: d.motivo, recusadoPor: App.user.nome }); DB.save();
        Notif.criar(p.criancaId, 'aviso', 'Pedido não aceite', `A escola não aceitou a alteração dos autorizados a recolher: ${d.motivo}`);
        UI.toast('Pedido recusado.'); App.render();
      }
    });
  },

  /* ================= EVENTOS ================= */
  TIPOS_EV: ['Passeio', 'Festa', 'Reunião de pais', 'Atividade', 'Feriado / encerramento', 'Outro'],
  criancasDoEvento(ev) { return DB.list('criancas').filter(c => c.ativo && (!ev.turmas || !ev.turmas.length || ev.turmas.includes(c.turma))); },
  renderEventos(el) {
    const h = Util.hoje(), evs = DB.list('eventos').slice().sort((a, b) => a.data.localeCompare(b.data));
    const prox = evs.filter(e => e.data >= h), pass = evs.filter(e => e.data < h).reverse().slice(0, 20);
    const linha = e => {
      const resp = DB.list('respostasEventos').filter(r => r.eventoId === e.id), sim = resp.filter(r => r.resposta === 'Vai').length, nao = resp.filter(r => r.resposta === 'Não vai').length;
      return [`<strong>${UI.esc(e.titulo)}</strong><br><small>${UI.esc(e.tipo)}${e.local ? ' · ' + UI.esc(e.local) : ''}</small>`, `${UI.data(e.data)}<br><small>${UI.esc([e.horaInicio, e.horaFim].filter(Boolean).join(' – '))}</small>`,
        e.turmas && e.turmas.length ? UI.esc(e.turmas.join(', ')) : 'Todas', e.valor ? UI.money(e.valor) : 'Grátis', `${UI.badge(sim + ' vão', 'verde')} ${UI.badge(nao + ' não', 'cinza')}`,
        `<div class="acoes-linha"><button class="btn peq" onclick="PaisEscola.respostas('${e.id}')">Respostas</button><button class="btn peq" onclick="PaisEscola.formEvento('${e.id}')">Editar</button><button class="btn peq perigo" onclick="PaisEscola.eliminarEvento('${e.id}')">Eliminar</button></div>`];
    };
    el.innerHTML = UI.cabecalho('Eventos', 'Passeios, festas, reuniões e atividades. Os pais recebem na app com horário, local e valor a pagar.',
      `<button class="btn prim" onclick="PaisEscola.formEvento()">+ Novo evento</button>`) +
      UI.tabela(['Evento', 'Data e horário', 'Turmas', 'Valor', 'Respostas', ''], prox.map(linha), 'Não há eventos marcados.') +
      (pass.length ? `<h3 class="sub">Eventos passados</h3>` + UI.tabela(['Evento', 'Data e horário', 'Turmas', 'Valor', 'Respostas', ''], pass.map(linha)) : '');
  },
  formEvento(id) {
    const e = id ? DB.get('eventos', id) : { tipo: 'Passeio', data: Util.addDias(Util.hoje(), 7), turmas: [], notificar: true, gerarCobranca: true };
    const turmas = DB.data.config.turmas;
    UI.modal(id ? 'Editar evento' : 'Novo evento', `<div class="grade">
      ${UI.campo('Título', 'titulo', e.titulo, { req: true, largo: true, ph: 'Ex.: Passeio ao Jardim Zoológico' })}
      ${UI.campo('Tipo', 'tipo', e.tipo, { tipo: 'select', opcoes: this.TIPOS_EV })}
      ${UI.campo('Data', 'data', e.data, { tipo: 'date', req: true })}
      ${UI.campo('Hora de início', 'horaInicio', e.horaInicio, { tipo: 'time' })}
      ${UI.campo('Hora de fim', 'horaFim', e.horaFim, { tipo: 'time' })}
      ${UI.campo('Local', 'local', e.local, { largo: true })}
      ${UI.campo('Descrição / o que levar', 'descricao', e.descricao, { tipo: 'textarea', largo: true })}
      ${UI.campo(`Valor a pagar por aluno (${DB.data.config.moeda})`, 'valor', e.valor || 0, { tipo: 'number', min: 0, ajuda: '0 = gratuito' })}
      ${UI.campo('Pagar até', 'prazo', e.prazo, { tipo: 'date' })}
      <div class="campo largo"><label>Turmas (nenhuma marcada = todas)</label><div class="checks-linha">${turmas.map(t => `<label><input type="checkbox" name="_turma" value="${UI.esc(t)}" ${(e.turmas || []).includes(t) ? 'checked' : ''}> ${UI.esc(t)}</label>`).join('')}</div></div>
      ${id ? '' : UI.campo('Criar a cobrança na Tesouraria para cada aluno (se tiver valor)', 'gerarCobranca', e.gerarCobranca, { tipo: 'checkbox', largo: true })}
      ${UI.campo('Mostrar na agenda do site público', 'noSite', e.noSite, { tipo: 'checkbox', largo: true })}
      ${UI.campo(id ? 'Avisar os pais da alteração' : 'Avisar os pais na app', '_notificar', !id, { tipo: 'checkbox', largo: true })}</div>`, {
      largo: true,
      onSubmit: (d, f) => {
        d.turmas = [...f.querySelectorAll('input[name="_turma"]:checked')].map(i => i.value);
        const ev = id ? DB.update('eventos', id, d) : DB.insert('eventos', { ...d, criadoEm: Util.hoje(), criadoPor: App.user.nome });
        const cs = this.criancasDoEvento(ev), cfg = DB.data.config;
        if (!id && d.gerarCobranca && d.valor > 0) {
          cs.forEach(c => DB.data.cobrancas.push({ id: Util.uid(), criancaId: c.id, tipo: 'Atividade extra', referencia: ev.data.slice(0, 7), descricao: ev.titulo, valor: Number(d.valor), vencimento: d.prazo || ev.data, pago: false, criadoEm: Util.hoje(), eventoId: ev.id }));
          DB.save();
        }
        if (f.elements._notificar.checked) {
          const quando = `${UI.data(ev.data)}${ev.horaInicio ? ' às ' + ev.horaInicio : ''}`;
          cs.forEach(c => Notif.criar(c.id, 'evento', (id ? 'Evento alterado: ' : 'Novo evento: ') + ev.titulo, `${ev.tipo} em ${quando}${ev.local ? ', ' + ev.local : ''}.${ev.valor ? ` Valor: ${UI.num(ev.valor)} ${cfg.moeda}${ev.prazo ? ', pagar até ' + UI.data(ev.prazo) : ''}.` : ''}`, { eventoId: ev.id }));
        }
        UI.toast(`Evento guardado${f.elements._notificar.checked ? ` e ${cs.length} família(s) avisada(s)` : ''}.`); App.render();
      }
    });
  },
  respostas(id) {
    const e = DB.get('eventos', id), cs = this.criancasDoEvento(e);
    UI.modal('Respostas — ' + e.titulo, UI.tabela(['Aluno', 'Turma', 'Resposta', 'Pagamento'], cs.map(c => {
      const r = DB.get('respostasEventos', e.id + '_' + c.id), cob = DB.list('cobrancas').find(x => x.eventoId === e.id && x.criancaId === c.id);
      return [UI.esc(c.nome), UI.esc(c.turma), r ? UI.badge(r.resposta, r.resposta === 'Vai' ? 'verde' : 'cinza') : '<span class="suave">Sem resposta</span>', cob ? Tes.badgeEstado(cob) : '—'];
    })), { largo: true });
  },
  eliminarEvento(id) {
    UI.confirmar('Eliminar este evento? As cobranças por pagar deste evento são anuladas.', () => {
      DB.list('cobrancas').filter(c => c.eventoId === id && !c.pago).forEach(c => c.anulada = true);
      DB.remove('eventos', id); UI.toast('Evento eliminado.'); App.render();
    }, 'Eliminar');
  },

  /* ================= AVISOS E ALERTAS ================= */
  renderAlertas(el) {
    const l = DB.list('notificacoes').filter(n => !this.filtroNotif || n.tipo === this.filtroNotif).sort((a, b) => (b.data + b.hora).localeCompare(a.data + a.hora)).slice(0, 200);
    const h = Util.hoje(), hoje = DB.list('notificacoes').filter(n => n.data === h);
    el.innerHTML = UI.cabecalho('Avisos e alertas aos pais', 'Tudo o que os pais recebem na app: entradas, saídas, compras, saldo, eventos e avisos',
      `<button class="btn prim" onclick="PaisEscola.formAviso()">+ Enviar aviso</button>`) +
      `<div class="kpis">${UI.cartao('Enviados hoje', hoje.length)}${UI.cartao('Por ler', DB.list('notificacoes').filter(n => !n.lida).length, 'na app dos pais', 'amarelo')}
        ${UI.cartao('Saldo esgotado hoje', hoje.filter(n => n.tipo === 'saldo_esgotado').length, '', 'vermelho')}${UI.cartao('Compras bloqueadas hoje', hoje.filter(n => n.tipo === 'produto_bloqueado').length, '', 'vermelho')}</div>
      <div class="barra"><select onchange="PaisEscola.filtroNotif=this.value;App.render()"><option value="">Todos os tipos</option>${Object.entries(Notif.TIPOS).map(([k, [t]]) => `<option value="${k}" ${k === this.filtroNotif ? 'selected' : ''}>${t}</option>`).join('')}</select></div>` +
      UI.tabela(['Data', 'Aluno', 'Tipo', 'Mensagem', 'Lida', ''], l.map(n => {
        const c = DB.get('criancas', n.criancaId), t = Notif.TIPOS[n.tipo] || [n.tipo, 'cinza'];
        return [`${UI.data(n.data)}<br><small>${UI.esc(n.hora)}</small>`, UI.esc(c ? c.nome : '—'), UI.badge(t[0], t[1]), `<strong>${UI.esc(n.titulo)}</strong><br><small>${UI.esc(n.mensagem)}</small>`,
          n.lida ? UI.badge('Lida', 'verde') : UI.badge('Por ler', 'cinza'), c ? UI.btnWa(Adm.contacto(c), `${n.titulo}\n${n.mensagem}\n\n${DB.data.config.nome}`, 'WhatsApp') : ''];
      }), 'Ainda não há avisos.') +
      `<p class="nota">Os pais veem estes avisos na app quando a abrem. Para um aviso urgente, use também o botão WhatsApp.</p>`;
  },
  formAviso() {
    const turmas = DB.data.config.turmas;
    UI.modal('Enviar aviso aos pais', `<div class="grade">
      ${UI.campo('Para', 'para', 'todos', { tipo: 'select', opcoes: [['todos', 'Todos os pais'], ...turmas.map(t => ['turma:' + t, 'Turma ' + t]), ...UI.opcoesCriancas(false).map(([v, l]) => ['crianca:' + v, 'Só os pais de ' + l])], largo: true })}
      ${UI.campo('Título', 'titulo', '', { req: true, largo: true, ph: 'Ex.: Reunião de pais na sexta-feira' })}
      ${UI.campo('Mensagem', 'mensagem', '', { tipo: 'textarea', linhas: 5, req: true, largo: true })}</div>`, {
      botao: 'Enviar',
      onSubmit: d => {
        const cs = DB.list('criancas').filter(c => c.ativo && (d.para === 'todos' || (d.para.startsWith('turma:') && c.turma === d.para.slice(6)) || (d.para.startsWith('crianca:') && c.id === d.para.slice(8))));
        if (!cs.length) { UI.toast('Não há alunos para este destino.', 'erro'); return false; }
        const grupo = Util.uid();
        cs.forEach(c => DB.data.notificacoes.push({ id: Util.uid(), criancaId: c.id, data: Util.hoje(), hora: Util.agora(), tipo: 'aviso', titulo: d.titulo, mensagem: d.mensagem, lida: false, grupo, autor: App.user.nome }));
        DB.save(); UI.toast(`Aviso enviado a ${cs.length} família(s).`); App.render();
      }
    });
  },

  /* Dados de exemplo das novas funções (só para a base de dados de demonstração) */
  prepararDemo() {
    const cs = DB.list('criancas'), ana = cs.find(c => c.nome === 'Ana Sofia Mendes'), mig = cs.find(c => c.nome === 'Miguel Afonso'), leo = cs.find(c => c.nome === 'Leonor Cassoma');
    if (!ana) return;
    const h = Util.hoje(), cfg = DB.data.config;
    cs.forEach(c => { if (!c.cartao) Cartao.emitir(c); });
    const p = (nome, preco, qtd, cat = 'Lanches e bebidas') => { const x = { id: Util.uid(), nome, categoria: cat, unidade: 'unidade', quantidade: qtd, minimo: 5, preco: Math.round(preco * 0.6), venda: true, precoVenda: preco, local: 'Cantina' }; DB.data.produtos.push(x); return x; };
    const sumo = p('Sumo natural', 300, 40, 'Bebidas'), bol = p('Bolachas', 200, 60, 'Snacks'), iog = p('Iogurte', 250, 24, 'Sobremesas'), choc = p('Chocolate', 350, 30, 'Snacks'), agua = p('Água 0,5 L', 100, 80, 'Bebidas');
    const sopa = p('Sopa de legumes', 500, 0, 'Refeições'); Object.assign(sopa, { controlaStock: false, descricao: 'Abóbora, cenoura, batata' });
    const gel = p('Gelatina de morango', 200, 0, 'Sobremesas'); Object.assign(gel, { controlaStock: false });
    const bamend = p('Bolachas de amendoim', 250, 30, 'Snacks'); bamend.alergenios = ['Amendoim'];
    p('Caderno', 500, 20, 'Material didático');
    const mov = (c, dias, tipo, valor, desc, extra = {}) => DB.data.movimentosCarteira.push({ id: Util.uid(), criancaId: c.id, data: Util.addDias(h, dias), hora: '10:1' + Math.abs(dias % 10), tipo, valor, descricao: desc, operador: 'Tesouraria', ...extra });
    mov(ana, -6, 'Carregamento', 5000, 'Carregamento de saldo', { metodo: 'Numerário', numero: 'CR ' + h.slice(0, 4) + '/0001' });
    mov(ana, -5, 'Compra', -500, '1× Sumo natural, 1× Bolachas', { itens: [{ produtoId: sumo.id, nome: sumo.nome, qtd: 1, preco: 300 }, { produtoId: bol.id, nome: bol.nome, qtd: 1, preco: 200 }] });
    mov(ana, -2, 'Compra', -250, '1× Iogurte', { itens: [{ produtoId: iog.id, nome: iog.nome, qtd: 1, preco: 250 }] });
    if (mig) { mov(mig, -4, 'Carregamento', 1000, 'Carregamento de saldo', { metodo: 'Multicaixa / TPA', numero: 'CR ' + h.slice(0, 4) + '/0002' }); mov(mig, -1, 'Compra', -1000, '2× Chocolate, 1× Bolachas, 1× Água 0,5 L', {}); }
    cfg.proxCarregamento = 3; cfg.anoCarregamento = h.slice(0, 4);
    DB.data.preferenciasPais.push({ id: ana.id, bloqueados: [choc.id], limiteDiario: 1000 });
    if (leo) DB.data.preferenciasPais.push({ id: leo.id, bloqueados: [iog.id, choc.id], limiteDiario: 0 });
    DB.data.acessosPais.push({ id: 'tel923456789', telefone: '923456789', nome: 'Joana Mendes', pinHash: this.pinHash('923456789', '123456'), ativo: true, criancaIds: [ana.id], criadoEm: h });
    const ev = { id: Util.uid(), titulo: 'Festa de Natal', tipo: 'Festa', data: Util.addDias(h, 8), horaInicio: '15:00', horaFim: '18:00', local: 'Pátio da creche', descricao: 'Apresentação das turmas e lanche partilhado. As crianças podem vir com roupa de festa.', valor: 3000, prazo: Util.addDias(h, 5), turmas: [], criadoEm: h };
    DB.data.eventos.push(ev);
    cs.forEach(c => DB.data.cobrancas.push({ id: Util.uid(), criancaId: c.id, tipo: 'Atividade extra', referencia: ev.data.slice(0, 7), descricao: ev.titulo, valor: 3000, vencimento: ev.prazo, pago: false, criadoEm: h, eventoId: ev.id }));
    DB.data.eventos.push({ id: Util.uid(), titulo: 'Reunião de pais', tipo: 'Reunião de pais', data: Util.addDias(h, 14), horaInicio: '17:30', horaFim: '18:30', local: 'Sala polivalente', descricao: 'Avaliação do trimestre.', valor: 0, turmas: [], criadoEm: h });
    const n = (c, dias, hora, tipo, titulo, mensagem, lida) => DB.data.notificacoes.push({ id: Util.uid(), criancaId: c.id, data: Util.addDias(h, dias), hora, tipo, titulo, mensagem, lida });
    n(ana, -6, '10:10', 'carregamento', 'Saldo carregado', `Foram carregados 5 000,00 ${cfg.moeda} no cartão de Ana Sofia Mendes.`, true);
    n(ana, -3, '10:32', 'produto_bloqueado', 'Tentativa de compra bloqueada', 'Ana Sofia Mendes tentou comprar "Chocolate", que bloqueou na app. A compra não foi feita.', false);
    n(ana, 0, '07:41', 'entrada', 'Entrada na escola', 'Ana Sofia Mendes entrou na escola às 07:41.', false);
    cs.forEach(c => n(c, 0, '09:00', 'evento', 'Novo evento: Festa de Natal', `Festa em ${UI.data(ev.data)} às 15:00, Pátio da creche. Valor: 3 000,00 ${cfg.moeda}, pagar até ${UI.data(ev.prazo)}.`, false));
    const pa = Adm.presenca(ana.id, h) || DB.insert('presencas', { criancaId: ana.id, data: h });
    Object.assign(pa, { entrada: '07:41', entreguePor: 'Cartão do aluno', viaCartao: true });
    DB.save();
  }
};

Pages.eventos = { titulo: 'Eventos', icone: '🎉', area: 'administracao', render: el => PaisEscola.renderEventos(el) };
Pages.alertasPais = { titulo: 'Avisos aos pais', icone: '📣', area: 'administracao', render: el => PaisEscola.renderAlertas(el) };
Pages.pedidosPais = { titulo: 'Fichas dos pais', icone: '📋', area: 'administracao', render: el => PaisEscola.renderPedidos(el) };
Pages.acessosPais = { titulo: 'App dos encarregados', icone: '📱', area: 'administracao', render: el => PaisEscola.renderAcessos(el) };
