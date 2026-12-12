/* =========================================================
   APLICAÇÃO — login, permissões por área, menu e navegação

   Modo por módulo: cada atalho/app abre o sistema "fechado" num módulo.
     index.html?modulo=administracao | tesouraria | estoque | rh
     admin.html (ou ?modulo=admin)  → app do Administrador (tudo)
     index.html sem parâmetro        → sistema completo (cada um vê a sua área)
   ========================================================= */

const MENU = [
  { titulo: null, itens: ['painel'] },
  { titulo: 'Secretaria', area: 'administracao', itens: ['criancas', 'presencas', 'posto', 'cartoes', 'transporte', 'viaturas', 'eventos', 'alertasPais', 'pedidosPais', 'acessosPais', 'siteColégio', 'reclamacoes'] },
  { titulo: 'Académico', area: 'academico', itens: ['turmasAcad', 'provas', 'pautas', 'boletins', 'horarios', 'professores', 'disciplinas', 'matriculas'] },
  { titulo: 'O meu RH', area: 'professor', itens: ['meuRH', 'meuSalario'] },
  { titulo: 'Tesouraria', area: 'tesouraria', itens: ['cobrancas', 'previsoes', 'faturas', 'carteiras', 'caixa', 'despesas', 'contabilidade'] },
  { titulo: 'Cantina', area: 'cantina', itens: ['venda', 'ementa', 'produtosCantina'] },
  { titulo: 'Armazém', area: 'estoque', itens: ['produtos', 'movimentos'] },
  { titulo: 'Recursos Humanos', area: 'rh', itens: ['funcionarios', 'presencasFunc', 'ausencias', 'salarios', 'professoresRH'] },
  { titulo: 'Administrador', area: 'admin', itens: ['utilizadores', 'configuracoes', 'atualizacoes', 'backup'] }
];

const MODULOS = { professor: 'Professor', administracao: 'Secretaria', tesouraria: 'Tesouraria', estoque: 'Armazém', rh: 'Recursos Humanos', cantina: 'Cantina', admin: 'Administrador' };

const App = {
  user: null,
  iniciado: false,
  instalarEvento: null,
  modulo: (() => {
    let m = window.CRECHE_MODULO || '';
    try { m = m || new URLSearchParams(location.search).get('modulo') || ''; } catch (e) { }
    return MODULOS[m] ? m : '';
  })(),
  get chaveSessao() { return 'colegio_smg_sessao' + (this.modulo ? '_' + this.modulo : ''); },

  // Quem pode entrar nesta app
  podeEntrar(u) {
    if (!this.modulo) return true;
    if (this.modulo === 'admin') return u.perfil === 'admin';
    return u.perfil === 'admin' || u.perfil === this.modulo;
  },
  // O que se vê: numa app de módulo só esse módulo; no sistema completo o Administrador vê tudo
  // Áreas extra de cada perfil: a Secretaria e o Professor também usam o Académico
  AREAS_EXTRA: { administracao: ['academico'], professor: ['academico'] },
  areasDe(perfil) { return [perfil, ...(this.AREAS_EXTRA[perfil] || [])]; },
  pode(area) {
    if (!this.user) return false;
    if (area === 'geral') return true;
    const minhas = this.user.perfil === 'admin' ? null : this.areasDe(this.user.perfil);
    if (this.modulo && this.modulo !== 'admin') return this.areasDe(this.modulo).includes(area) && (!minhas || minhas.includes(area));
    return !minhas || minhas.includes(area);
  },
  // páginas de gestão (disciplinas, professores, matrículas) não aparecem ao professor
  podePagina(p) { return p && this.pode(p.area) && !(p.gestao && this.user.perfil === 'professor') && !(p.soProfessor && this.user.perfil !== 'professor'); },

  init(reiniciar) {
    if (!reiniciar) DB.load();
    if (DB.data.demo) { delete DB.data.demo; Tes.prepararDemo(); DB.save(); }
    // dados de exemplo das funções novas (cartão, carteira, cantina, eventos), só na base de demonstração
    if (!DB.data.config.demoPaisFeito) {
      DB.data.config.demoPaisFeito = true;
      if (DB.list('criancas').some(c => c.nome === 'Ana Sofia Mendes') && !DB.list('movimentosCarteira').length) {
        PaisEscola.prepararDemo(); Cantina.prepararDemo(); Acad.prepararBase(); Acad.prepararDemo();
        if (!DB.list('users').some(u => u.perfil === 'cantina')) DB.data.users.push({ id: Util.uid(), nome: 'Cantina', username: 'cantina', senha: Util.hash('can123'), perfil: 'cantina', ativo: true });
      }
      DB.save();
    }
    Acad.prepararBase(); Acad.sincronizarTurmas();
    if (DB.data.config.faturacaoAuto) Tes.gerarCobrancas(Util.mesAtual());
    Tes.aplicarMultas();
    Notif.limpar();
    if (PaisEscola.processarPedidos()) DB.save();
    this.user = null;
    let id = null; try { id = sessionStorage.getItem(this.chaveSessao) || localStorage.getItem(this.chaveSessao); } catch (e) { }
    const u = id && DB.get('users', id); if (u && u.ativo && this.podeEntrar(u)) this.user = u;
    if (!this.iniciado) {
      window.addEventListener('hashchange', () => this.render());
      // outro programa aberto neste PC gravou: recarrega os dados para não escrever por cima
      window.addEventListener('storage', e => {
        if (e.key !== DB.KEY || !e.newValue) return;
        try { DB.data = JSON.parse(e.newValue); DB.normalizar(); } catch (x) { return; }
        if (this.user) { const u = DB.get('users', this.user.id); if (u) this.user = u; }
        this.atualizarSeLivre();
      });
      document.addEventListener('keydown', e => { if (e.key === 'Escape') UI.fechar(); });
      window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); this.instalarEvento = e; this.render(); });
      this.registarServiceWorker();
      Nuvem.iniciar();
      this.iniciado = true;
    }
    document.title = DB.data.config.nome + (this.modulo ? ' — ' + MODULOS[this.modulo] : ' — Gestão');
    // depois de uma atualização: avisa uma vez
    try {
      const vista = localStorage.getItem('colegio_smg_versao_vista');
      if (vista && vista !== VERSAO_APP) setTimeout(() => UI.toast('Programa atualizado para a versão ' + VERSAO_APP + '.'), 600);
      localStorage.setItem('colegio_smg_versao_vista', VERSAO_APP);
    } catch (e) { }
    this.render();
  },

  registarServiceWorker() {
    try {
      const seguro = location.protocol === 'https:' || location.hostname === 'localhost';
      if (seguro && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
    } catch (e) { }
  },
  instalar() {
    if (!this.instalarEvento) return;
    this.instalarEvento.prompt();
    this.instalarEvento.userChoice.finally(() => { this.instalarEvento = null; this.render(); });
  },
  // depois de receber dados da nuvem: atualiza o ecrã se ninguém estiver a escrever
  atualizarSeLivre() {
    if (!this.user) return;
    if (document.getElementById('modal-root').innerHTML) return;
    const a = document.activeElement;
    if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && a.id !== 'leitor-input' && a.value) return;
    const u = DB.get('users', this.user.id); if (u) this.user = u;
    this.render();
  },
  emModoApp() { try { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch (e) { return false; } },
  ehIphone() { return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); },

  entrar(form) {
    const user = form.elements.user.value.trim().toLowerCase(), senha = form.elements.senha.value;
    const u = DB.list('users').find(x => x.username === user && x.senha === Util.hash(senha));
    if (!u) { UI.toast('Utilizador ou senha incorretos.', 'erro'); return; }
    if (!u.ativo) { UI.toast('Este utilizador está bloqueado. Fale com o Administrador.', 'erro'); return; }
    if (!this.podeEntrar(u)) { UI.toast(`Esta aplicação é só para ${MODULOS[this.modulo]}.`, 'erro'); return; }
    this.user = u;
    try {
      // nas apps instaladas (telemóvel/PC) a sessão mantém-se; no navegador termina ao fechar
      if (this.emModoApp() || this.modulo) localStorage.setItem(this.chaveSessao, u.id);
      sessionStorage.setItem(this.chaveSessao, u.id);
    } catch (e) { }
    location.hash = this.modulo === 'cantina' || u.perfil === 'cantina' ? '#/venda' : '#/painel'; this.render();
  },
  sair() {
    this.user = null;
    try { sessionStorage.removeItem(this.chaveSessao); localStorage.removeItem(this.chaveSessao); } catch (e) { }
    UI.fechar(); history.replaceState(null, '', location.pathname + location.search); this.render();
  },

  contadores() {
    return {
      cobrancas: Object.keys(Tes.atrasoPorCrianca()).length,
      produtos: Est.alertas().length,
      reclamacoes: DB.list('reclamacoes').filter(r => r.estado === 'Aberta').length,
      funcionarios: RH.alertasContrato().length,
      criancas: Adm.alertasSeguro().length,
      viaturas: Via.alertas().length,
      pedidosPais: PaisEscola.pendentesAutorizados().length,
      carteiras: DB.list('criancas').filter(c => c.ativo && c.cartao && Carteira.saldo(c.id) <= 0).length,
      caixa: Cx.abertas().length,
      presencasFunc: RH.faltasHoje().length
    };
  },

  // Tesouraria: símbolo com o número de alunos com propinas em atraso (em todos os ecrãs)
  alertaPropinas() {
    if (!this.pode('tesouraria')) return '';
    const n = Object.keys(Tes.atrasoPorCrianca()).length;
    if (!n) return '';
    return `<a class="alerta-propinas" href="#/cobrancas" title="${n} aluno(s) com propinas em atraso"><span class="ap-ic">💰</span><span class="ap-n">${n}</span><span class="ap-t">${n === 1 ? 'aluno com propina' : 'alunos com propinas'} em atraso</span></a>`;
  },
  /* Aberto a partir da app "SMG — Todas as apps": mostra o botão para voltar à lista. */
  doLancador() { try { if (/[?&]lancador=1/.test(location.search)) sessionStorage.setItem('smg_lancador', '1'); return sessionStorage.getItem('smg_lancador') === '1'; } catch (e) { return false; } },
  botaoLancador() { return this.doLancador() ? `<a class="btn peq" href="instalar.html" title="Voltar à lista de apps">⬅ Apps</a>` : ''; },
  botaoInstalar() {
    if (this.doLancador()) return this.botaoLancador();
    if (this.emModoApp()) return '';
    if (this.instalarEvento) return `<button type="button" class="btn peq instalar" onclick="App.instalar()">⬇ Instalar aplicação</button>`;
    return '';
  },

  renderLogin() {
    const cfg = DB.data.config, m = this.modulo;
    const contas = [['admin', 'admin123', 'Administrador (tudo)', 'admin'], ['administracao', 'adm123', 'Secretaria', 'administracao'],
      ['tesouraria', 'tes123', 'Tesouraria', 'tesouraria'], ['estoque', 'est123', 'Armazém', 'estoque'], ['rh', 'rh123', 'Recursos Humanos', 'rh'], ['cantina', 'can123', 'Cantina', 'cantina'], ['professor', 'prof123', 'Professor (exemplo)', 'professor']]
      .filter(c => this.podeEntrar({ perfil: c[3] }));
    const dicaIphone = this.ehIphone() && !this.emModoApp()
      ? `<p class="dica-instalar">No iPhone: toque em <strong>Partilhar</strong> (quadrado com seta) e depois em <strong>Adicionar ao ecrã principal</strong> para instalar a app.</p>` : '';
    document.getElementById('app').innerHTML = `<div class="login-fundo"><form class="login" id="form-login">
      <div class="login-logo">🎓</div><h1>${UI.esc(cfg.nome)}</h1>
      <p>${m ? 'Módulo: <strong>' + UI.esc(MODULOS[m]) + '</strong>' : 'Sistema de gestão'}</p>
      <label>Utilizador<input name="user" autocomplete="username" autocapitalize="none" required autofocus></label>
      <label>Senha<input name="senha" type="password" autocomplete="current-password" required></label>
      <button class="btn prim grande" type="submit">Entrar</button>
      ${this.botaoInstalar()}${dicaIphone}
      <details class="contas-demo"><summary>Contas iniciais (altere as senhas depois de entrar)</summary>
        <table>${contas.map(c => `<tr><td>${c[0]}</td><td>${c[1]}</td><td>${c[2]}</td></tr>`).join('')}</table></details>
    </form></div>`;
    document.getElementById('form-login').addEventListener('submit', e => { e.preventDefault(); this.entrar(e.target); });
  },

  render() {
    if (!this.user) return this.renderLogin();
    // na app da Cantina (PC da cantina) abre logo o ecrã de venda
    const inicio = this.modulo === 'cantina' || this.user.perfil === 'cantina' ? 'venda' : 'painel';
    let chave = location.hash.replace(/^#\/?/, '') || inicio;
    let p = Pages[chave];
    if (!p || !this.podePagina(p)) { chave = inicio; p = Pages[inicio]; }
    const cont = this.contadores();
    const nav = MENU.filter(g => (!g.area || this.pode(g.area)) && g.itens.some(k => this.podePagina(Pages[k]))).map(g => `
      ${g.titulo ? `<div class="nav-titulo">${UI.esc(g.titulo)}${g.area === 'tesouraria' && cont.cobrancas ? ` <span class="nav-alerta" title="Alunos com propinas em atraso">⚠ ${cont.cobrancas}</span>` : ''}</div>` : ''}
      ${g.itens.filter(k => this.podePagina(Pages[k])).map(k => { const pg = Pages[k]; const n = cont[k]; return `<a href="#/${k}" class="${k === chave ? 'ativo' : ''}" onclick="document.getElementById('lateral').classList.remove('aberta')"><span class="ic">${pg.icone}</span>${UI.esc(pg.titulo)}${n ? `<span class="contador">${n}</span>` : ''}</a>`; }).join('')}`).join('');
    const cfg = DB.data.config;
    document.getElementById('app').innerHTML = `<div class="layout">
      <aside class="lateral" id="lateral"><div class="marca"><span>🎓</span><div><strong>${UI.esc(cfg.nome)}</strong><small>${this.modulo ? UI.esc(MODULOS[this.modulo]) : 'Gestão'}</small></div></div><nav>${nav}</nav></aside>
      <div class="principal"><header class="topo">
        <button class="menu-btn" aria-label="Menu" onclick="document.getElementById('lateral').classList.toggle('aberta')">☰</button>
        <div class="topo-titulo">${p.icone} ${UI.esc(p.titulo)}</div>
        ${this.alertaPropinas()}<div class="topo-user"><span id="estado-nuvem"></span>${Atualizacao.botaoTopo()}${this.botaoInstalar()}<span>${UI.esc(this.user.nome)}<small>${UI.esc(PERFIS[this.user.perfil])}</small></span>
          <button class="btn peq" onclick="Admin.minhaSenha()">Senha</button><button class="btn peq" onclick="App.sair()">Sair</button></div></header>
        ${Atualizacao.precisa() ? `<div class="faixa-atualizacao">🔄 Há uma atualização do programa (versão ${UI.esc(DB.data.config.versaoPedida)}). <button class="btn peq" onclick="Atualizacao.aplicarAqui()">Atualizar agora</button></div>` : ''}
        <main id="conteudo"></main></div></div>`;
    p.render(document.getElementById('conteudo'));
    Nuvem.mostrarEstado();
    Atualizacao.verificarSilencioso();
  }
};

document.addEventListener('DOMContentLoaded', () => App.init());
