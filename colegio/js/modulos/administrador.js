/* =========================================================
   ADMINISTRADOR (acesso total) + Painel inicial
   Utilizadores e perfis, configurações do colégio, cópias de segurança
   ========================================================= */

const PERFIS = { admin: 'Administrador (acesso total)', administracao: 'Secretaria', professor: 'Professor', tesouraria: 'Tesouraria', estoque: 'Armazém', rh: 'Recursos Humanos', cantina: 'Cantina' };

const Admin = {
  /* ================= PAINEL ================= */
  renderPainel(el) {
    const u = App.user, h = Util.hoje(), mes = Util.mesAtual(), cfg = DB.data.config;
    if (u.perfil === 'professor') {
      el.innerHTML = UI.cabecalho(`Olá, ${u.nome}`, `${cfg.nome} · Ano letivo ${Acad.ano()} · ${Acad.tri()}.º trimestre`) + Acad.painelProfessor();
      return;
    }
    let kpis = '', alertas = [];
    if (App.pode('administracao')) {
      const cs = DB.list('criancas').filter(c => c.ativo);
      const pres = DB.list('presencas').filter(p => p.data === h && p.entrada && !p.saida).length;
      const rec = DB.list('reclamacoes').filter(r => r.estado !== 'Resolvida').length;
      kpis += App.pode('academico') ? '' : UI.cartao('Alunos ativos', cs.length, `${cs.filter(c => c.transporte?.usa).length} usam transporte`) + UI.cartao('No colégio agora', pres, `de ${cs.length}`, 'verde');
      if (rec) alertas.push(['✉️', `${rec} reclamação(ões) por resolver`, 'reclamacoes', 'amarelo']);
      const ped = PaisEscola.pendentesAutorizados().length;
      if (ped) alertas.push(['📋', `${ped} pedido(s) dos pais para alterar autorizados a recolher`, 'pedidosPais', 'vermelho']);
      Via.alertas().forEach(v => Via.alertasViatura(v).forEach(([t, c]) => alertas.push(['🚌', `${v.marca} ${v.modelo} (${v.matricula}): ${t.toLowerCase()}`, 'viaturas', c])));
      Adm.alertasSeguro().forEach(c => { const s = Adm.estadoSeguro(c); alertas.push(['🛡️', `${c.nome}: ${s[0].toLowerCase()}`, 'criancas', s[1]]); });
    }
    if (App.pode('tesouraria')) {
      const at = Tes.atrasoPorCrianca(), tot = Object.values(at).reduce((s, x) => s + x.total, 0);
      const recebido = Util.soma(DB.list('faturas').filter(f => !f.anulada && f.data.slice(0, 7) === mes), 'total');
      kpis += UI.cartao('Propinas em atraso', UI.money(tot), `${Object.keys(at).length} aluno(s)`, tot ? 'vermelho' : 'verde') + UI.cartao('Recebido este mês', UI.money(recebido), UI.mes(mes), 'verde');
      kpis += UI.cartao('Saldo em caixa', UI.money(Cx.saldo()), `${Cx.abertas().length} saída(s) por justificar`, Cx.saldo() < 0 ? 'vermelho' : '');
      Cx.atrasadas().forEach(s => alertas.push(['💸', `Saída de caixa ${Cx.numero(s)} (${s.entregueA}, ${UI.num(s.valor)} ${cfg.moeda}) por justificar desde ${UI.data(s.data)}`, 'caixa', 'amarelo']));
      Object.entries(at).forEach(([cid, x]) => alertas.push(['💰', `${Adm.nome(cid)}: ${x.n} pagamento(s) em atraso (${UI.num(x.total)} ${cfg.moeda}, ${x.dias} dias)`, 'cobrancas', 'vermelho']));
    }
    if (App.pode('estoque')) {
      const al = Est.alertas();
      kpis += UI.cartao('Produtos em alerta', al.length, 'stock baixo ou validade', al.length ? 'amarelo' : '');
      al.forEach(p => alertas.push(['📦', `${p.nome}: ${Est.alertasProduto(p).map(a => a[0].toLowerCase()).join(', ')}`, 'produtos', Est.alertasProduto(p)[0][1]]));
    }
    if (App.pode('rh')) {
      const f = DB.list('funcionarios').filter(x => x.ativo), aus = RH.ausentesHoje();
      const fh = RH.faltasHoje().length;
      kpis += UI.cartao('Funcionários', f.length, [aus.length ? `${aus.length} de férias/licença` : '', fh ? `${fh} falta(s) hoje` : ''].filter(Boolean).join(' · ') || 'sem faltas hoje', aus.length || fh ? 'amarelo' : '');
      RH.alertasContrato().forEach(x => alertas.push(['👥', `${x.nome}: ${RH.estadoContrato(x)[0].toLowerCase()}`, 'funcionarios', RH.estadoContrato(x)[1]]));
    }
    alertas.sort((a, b) => (a[3] === 'vermelho' ? 0 : 1) - (b[3] === 'vermelho' ? 0 : 1));
    const atalhos = [
      ['administracao', 'presencas', '🕘 Registar entrada/saída'], ['administracao', 'criancas', '🧑‍🎓 Novo aluno'], ['administracao', 'matriculas', '🎓 Matrículas'], ['administracao', 'horarios', '🗓️ Horários'],
      ['tesouraria', 'cobrancas', '💰 Receber pagamento'], ['estoque', 'produtos', '📦 Ver estoque'], ['rh', 'presencasFunc', '🕘 Faltas dos colaboradores'], ['tesouraria', 'caixa', '💸 Saída de caixa']
    ].filter(a => App.pode(a[0]));
    const academico = App.pode('academico');
    el.innerHTML = UI.cabecalho(academico ? 'Painel do colégio' : `Olá, ${u.nome}`, academico ? `${UI.esc(u.nome)} · ${UI.esc(PERFIS[u.perfil])}` : `${cfg.nome} · ${new Date().toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}`) +
      Atualizacao.quadroPainel() + (academico ? Acad.painelGestao() + (kpis ? '<h3 class="pg-titulo">Gestão</h3>' : '') : '') +
      `<div class="kpis">${kpis}</div>
      <div class="painel-grid"><section class="cartao"><h3>Alertas ${alertas.length ? UI.badge(alertas.length, 'vermelho') : ''}</h3>
        ${alertas.length ? `<ul class="lista-alertas">${alertas.map(([i, t, p, c]) => `<li class="${c}"><a href="#/${p}">${i} ${UI.esc(t)}</a></li>`).join('')}</ul>` : '<p class="painel-ok">✔ Está tudo em ordem.</p>'}</section>
        <section class="cartao"><h3>Atalhos</h3><div class="atalhos">${atalhos.map(a => `<a class="btn" href="#/${a[1]}">${a[2]}</a>`).join('')}</div>
        <p class="suave">Perfil: <strong>${UI.esc(PERFIS[u.perfil])}</strong></p></section></div>`;
  },

  /* ================= UTILIZADORES ================= */
  renderUtilizadores(el) {
    el.innerHTML = UI.cabecalho('Utilizadores e acessos', 'Cada pessoa entra com o seu utilizador e só vê a sua área. O Administrador vê tudo.',
      `<button class="btn prim" onclick="Admin.formUser()">+ Novo utilizador</button>`) +
      `<div class="perfis-info">${Object.entries({ admin: 'Tudo: Secretaria, Tesouraria, Armazém, RH e configurações', administracao: 'Alunos, posto de entrada com cartão, cartões, transporte, eventos, avisos e app dos pais', tesouraria: 'Propinas, faturas, carteiras (saldo), caixa, despesas, contabilidade', estoque: 'Produtos e movimentos do armazém', rh: 'Funcionários, presenças e faltas, férias, salários', cantina: 'Venda com cartão e ementa da cantina' }).map(([k, v]) => `<div><strong>${PERFIS[k]}</strong><small>${v}</small></div>`).join('')}</div>` +
      UI.tabela(['Nome', 'Utilizador', 'Perfil', 'Estado', ''], DB.list('users').map(x => [
        `<strong>${UI.esc(x.nome)}</strong>${x.id === App.user.id ? ' ' + UI.badge('Você', 'azul') : ''}`, `<code>${UI.esc(x.username)}</code>`, UI.esc(PERFIS[x.perfil]),
        x.ativo ? UI.badge('Ativo', 'verde') : UI.badge('Bloqueado', 'cinza'),
        `<div class="acoes-linha"><button class="btn peq" onclick="Admin.formUser('${x.id}')">Editar</button>${x.id === App.user.id ? '' : `<button class="btn peq perigo" onclick="Admin.eliminarUser('${x.id}')">Eliminar</button>`}</div>`
      ]));
  },
  adminsAtivos(excepto) { return DB.list('users').filter(x => x.perfil === 'admin' && x.ativo && x.id !== excepto).length; },
  formUser(id) {
    const x = id ? DB.get('users', id) : { perfil: 'administracao', ativo: true };
    UI.modal(id ? 'Editar utilizador' : 'Novo utilizador', `<div class="grade">
      ${UI.campo('Nome', 'nome', x.nome, { req: true })}
      ${UI.campo('Nome de utilizador (login)', 'username', x.username, { req: true })}
      ${UI.campo('Perfil / área', 'perfil', x.perfil, { tipo: 'select', opcoes: Object.entries(PERFIS) })}
      ${UI.campo('Professor (só para o perfil Professor)', 'funcionarioId', x.funcionarioId || '', { tipo: 'select', opcoes: [['', '—'], ...Acad.professores().map(p => [p.id, p.nome])], ajuda: 'Liga o utilizador ao professor do RH: verá só as suas turmas' })}
      ${UI.campo(id ? 'Nova senha (deixe vazio para manter)' : 'Senha', '_senha', '', { tipo: 'password', req: !id })}
      ${UI.campo('Utilizador ativo (pode entrar)', 'ativo', x.ativo, { tipo: 'checkbox', largo: true })}</div>`, {
      onSubmit: (d, form) => {
        d.username = d.username.toLowerCase();
        if (DB.list('users').some(u => u.username === d.username && u.id !== id)) { UI.toast('Esse nome de utilizador já existe.', 'erro'); return false; }
        if (id && x.perfil === 'admin' && (d.perfil !== 'admin' || !d.ativo) && !this.adminsAtivos(id)) { UI.toast('Tem de existir pelo menos um Administrador ativo.', 'erro'); return false; }
        if (d.perfil === 'professor' && !d.funcionarioId) { UI.toast('Escolha o professor a que este utilizador pertence.', 'erro'); return false; }
        const s = form.elements._senha.value;
        if (s && s.length < 4) { UI.toast('A senha deve ter pelo menos 4 caracteres.', 'erro'); return false; }
        if (s) d.senha = Util.hash(s);
        if (id) DB.update('users', id, d); else DB.insert('users', d);
        if (id === App.user.id) App.user = DB.get('users', id);
        UI.toast('Utilizador guardado.'); App.render();
      }
    });
  },
  eliminarUser(id) {
    const x = DB.get('users', id);
    if (x.perfil === 'admin' && !this.adminsAtivos(id)) { UI.toast('Tem de existir pelo menos um Administrador ativo.', 'erro'); return; }
    UI.confirmar(`Eliminar o utilizador ${x.nome}?`, () => { DB.remove('users', id); App.render(); }, 'Eliminar');
  },
  minhaSenha() {
    UI.modal('Alterar a minha senha', `<div class="grade">${UI.campo('Senha atual', '_atual', '', { tipo: 'password', req: true, largo: true })}${UI.campo('Nova senha', '_nova', '', { tipo: 'password', req: true })}${UI.campo('Repetir nova senha', '_rep', '', { tipo: 'password', req: true })}</div>`, {
      onSubmit: (d, f) => {
        const u = DB.get('users', App.user.id), e = f.elements;
        if (Util.hash(e._atual.value) !== u.senha) { UI.toast('A senha atual está errada.', 'erro'); return false; }
        if (e._nova.value.length < 4) { UI.toast('A nova senha deve ter pelo menos 4 caracteres.', 'erro'); return false; }
        if (e._nova.value !== e._rep.value) { UI.toast('As senhas não coincidem.', 'erro'); return false; }
        u.senha = Util.hash(e._nova.value); DB.save(); UI.toast('Senha alterada.');
      }
    });
  },

  /* ================= CONFIGURAÇÕES ================= */
  renderConfig(el) {
    const c = DB.data.config;
    el.innerHTML = UI.cabecalho('Configurações', 'Dados do colégio usados nas faturas, mensagens de WhatsApp e cobranças') +
      `<form id="form-config" class="cartao">${UI.grupo('Dados do colégio',
        UI.campo('Nome do colégio', 'nome', c.nome, { req: true, largo: true }) + UI.campo('NIF', 'nif', c.nif) + UI.campo('Telefone', 'telefone', c.telefone) +
        UI.campo('WhatsApp (reclamações e avisos)', 'whatsapp', c.whatsapp, { ajuda: 'Número que os pais usam para falar com o colégio' }) + UI.campo('E-mail', 'email', c.email) +
        UI.campo('Morada', 'morada', c.morada, { largo: true }))}
      ${UI.grupo('Propinas e faturação',
        UI.campo('Moeda', 'moeda', c.moeda) + UI.campo('Indicativo do país (WhatsApp)', 'indicativo', c.indicativo, { ajuda: 'Angola: 244' }) +
        UI.campo('Dia de vencimento das propinas', 'diaVencimento', c.diaVencimento, { tipo: 'number', min: 1, ajuda: 'Entre 1 e 28' }) +
        UI.campo('Propina mensal padrão', 'propinaPadrao', c.propinaPadrao, { tipo: 'number', min: 0 }) +
        UI.campo('Série das faturas', 'serieFatura', c.serieFatura) + UI.campo('Próximo número de fatura', 'proxFatura', c.proxFatura, { tipo: 'number', min: 1 }) +
        UI.campo('IBAN do colégio (mostrado aos pais para pagamentos e carregamentos)', 'iban', c.iban, { largo: true }) +
        UI.campo('Faturação automática: criar sozinho as propinas e o transporte de cada mês', 'faturacaoAuto', c.faturacaoAuto, { tipo: 'checkbox', largo: true }))}
      ${UI.grupo('Multa por atraso nas propinas',
        UI.campo('Cobrar multa às propinas pagas depois do dia de vencimento', 'multaAtiva', c.multaAtiva, { tipo: 'checkbox', largo: true }) +
        UI.campo('Tipo de multa', 'multaTipo', c.multaTipo || 'Valor fixo', { tipo: 'select', opcoes: ['Valor fixo', 'Percentagem da propina'] }) +
        UI.campo(`Valor da multa (${c.moeda} ou %)`, 'multaValor', c.multaValor || 0, { tipo: 'number', min: 0, ajuda: 'Pagamento sem multa do dia 1 ao dia de vencimento acima' }))}
      ${UI.grupo('Cartão do aluno e app dos pais',
        UI.campo(`Avisar os pais quando o saldo ficar abaixo de (${c.moeda})`, 'saldoMinimo', c.saldoMinimo, { tipo: 'number', min: 0 }) +
        UI.campo('Endereço da app dos pais', 'linkAppPais', c.linkAppPais, { largo: true, ph: 'https://ffaustofortesKK.github.io/creche-atl-benival/colegio/pais.html', ajuda: 'Deixe vazio para usar o endereço do GitHub Pages' }))}
      ${UI.grupo('Turmas', UI.campo('Turmas (separadas por vírgula)', '_turmas', c.turmas.join(', '), { largo: true }))}
      <div class="acoes"><button type="submit" class="btn prim">Guardar configurações</button></div></form><br>${Nuvem.htmlConfig()}`;
    const fn = document.getElementById('form-nuvem'); if (fn) fn.addEventListener('submit', e => { e.preventDefault(); this.ligarNuvem(e.target); });
    document.getElementById('form-config').addEventListener('submit', e => {
      e.preventDefault();
      const d = UI.lerForm(e.target);
      d.turmas = e.target.elements._turmas.value.split(',').map(s => s.trim()).filter(Boolean);
      d.diaVencimento = Math.min(28, Math.max(1, d.diaVencimento || 10));
      d.multaValor = Number(d.multaValor) || 0;
      if (d.multaAtiva && !DB.data.config.multaAtiva) d.multaDesde = Util.mesAtual();
      Object.assign(DB.data.config, d); DB.save();
      Tes.aplicarMultas();
      if (d.faturacaoAuto) Tes.gerarCobrancas(Util.mesAtual());
      UI.toast('Configurações guardadas.'); App.render();
    });
  },

  async ligarNuvem(f) {
    const d = UI.lerForm(f), chave = f.elements._chave.value.trim(), senha = f.elements._senha.value;
    const botao = f.querySelector('button[type=submit]'); botao.disabled = true; botao.textContent = 'A ligar…';
    try {
      await Nuvem.ligar(d.url, chave, d.email, senha, d.modo);
      UI.toast('Ligação online ativa.');
      if (d.modo === 'receber') { UI.toast('Dados recebidos. Entre de novo.'); App.sair(); return; }
      App.render();
    } catch (e) {
      Nuvem.cfg = null; botao.disabled = false; botao.textContent = 'Ligar';
      UI.toast('Não foi possível ligar: ' + (e.message || e), 'erro');
    }
  },
  desligarNuvem() {
    UI.confirmar('Desligar a ligação online neste aparelho? Os dados ficam neste aparelho, mas deixam de sincronizar.', () => { Nuvem.desligar(); UI.toast('Ligação desligada.'); App.render(); }, 'Desligar');
  },

  /* ================= CÓPIA DE SEGURANÇA ================= */
  renderBackup(el) {
    const n = c => DB.list(c).length;
    el.innerHTML = UI.cabecalho('Cópia de segurança', 'Os dados ficam guardados neste computador/navegador. Faça cópias regularmente.') +
      `<div class="painel-grid"><section class="cartao"><h3>Exportar</h3><p>Descarrega um ficheiro com todos os dados (${n('criancas')} alunos, ${n('faturas')} faturas, ${n('produtos')} produtos, ${n('funcionarios')} funcionários).</p>
          <button class="btn prim" onclick="Admin.exportar()">Descarregar cópia (.json)</button></section>
        <section class="cartao"><h3>Importar</h3><p>Repõe os dados a partir de uma cópia. <strong>Substitui</strong> todos os dados atuais.</p>
          <input type="file" accept=".json,application/json" id="ficheiro-import"><button class="btn" onclick="Admin.importar()">Importar cópia</button></section>
        <section class="cartao"><h3>Começar a usar a sério</h3><p>Apaga os alunos, pagamentos, armazém e funcionários de demonstração. Mantém os utilizadores e as configurações.</p>
          <button class="btn perigo" onclick="Admin.limpar()">Apagar dados de demonstração</button></section>
        <section class="cartao"><h3>Repor demonstração</h3><p>Volta ao estado inicial com dados de exemplo e os utilizadores padrão.</p>
          <button class="btn" onclick="Admin.repor()">Repor dados de exemplo</button></section></div>`;
  },
  exportar() {
    const blob = new Blob([JSON.stringify(DB.data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `colégio-copia-${Util.hoje()}.json`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    UI.toast('Cópia descarregada.');
  },
  importar() {
    const f = document.getElementById('ficheiro-import').files[0];
    if (!f) { UI.toast('Escolha primeiro o ficheiro.', 'erro'); return; }
    const r = new FileReader();
    r.onload = () => {
      let d; try { d = JSON.parse(r.result); } catch (e) { UI.toast('Ficheiro inválido.', 'erro'); return; }
      if (!d || !d.config || !Array.isArray(d.users)) { UI.toast('Este ficheiro não é uma cópia do colégio.', 'erro'); return; }
      UI.confirmar('Substituir todos os dados atuais por esta cópia?', () => { DB.data = d; DB.normalizar(); DB.save(); UI.toast('Cópia importada. Entre novamente.'); App.sair(); }, 'Importar');
    };
    r.readAsText(f);
  },
  limpar() { UI.confirmar('Apagar todas os alunos, pagamentos, faturas, armazém, funcionários e registos? Os utilizadores e as configurações mantêm-se. Esta ação não pode ser desfeita.', () => { DB.limparTudo(); UI.toast('Dados apagados. Pode começar a registar.'); App.render(); }, 'Apagar tudo'); },
  repor() { UI.confirmar('Repor os dados de exemplo? Os dados atuais serão perdidos.', () => { DB.repor(); App.init(true); UI.toast('Dados de exemplo repostos.'); }, 'Repor'); }
};

Pages.painel = { titulo: 'Painel', icone: '🏠', area: 'geral', render: el => Admin.renderPainel(el) };
Pages.utilizadores = { titulo: 'Utilizadores', icone: '🔑', area: 'admin', render: el => Admin.renderUtilizadores(el) };
Pages.configuracoes = { titulo: 'Configurações', icone: '⚙️', area: 'admin', render: el => Admin.renderConfig(el) };
Pages.backup = { titulo: 'Cópia de segurança', icone: '💾', area: 'admin', render: el => Admin.renderBackup(el) };

/* =========================================================
   ATUALIZAÇÕES DO PROGRAMA
   O Administrador confirma a versão nova; todos os programas (outros
   módulos, outros PCs ligados online, telemóvel) passam a mostrar o aviso.
   - Programas abertos pela internet (GitHub Pages / telemóvel): recarregam.
   - PCs instalados: o atalho descarrega a versão nova do GitHub ao abrir.
   ========================================================= */
const Atualizacao = {
  remota: null, erro: '',
  num(v) { return String(v || '0').split('.').map(x => String(Number(x) || 0).padStart(6, '0')).join('.'); },
  maior(a, b) { return this.num(a) > this.num(b); },
  local() { return /^file:/.test(location.protocol); },
  precisa() { const p = DB.data && DB.data.config.versaoPedida; return !!p && this.maior(p, VERSAO_APP); },
  async verificar() {
    this.erro = '';
    try {
      const r = await fetch(FONTE_ATUALIZACAO + '?t=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) throw new Error('Erro ' + r.status);
      this.remota = await r.json();
    } catch (e) { this.remota = null; this.erro = 'Não foi possível consultar o GitHub (sem internet ou bloqueado).'; }
    App.render();
  },
  render(el) {
    const r = this.remota, cfg = DB.data.config, nova = r && this.maior(r.versao, VERSAO_APP), pedida = cfg.versaoPedida;
    el.innerHTML = UI.cabecalho('Atualizações do programa', 'Atualize todos os programas do colégio (módulos, cantina, telemóvel) para a versão mais recente',
      `<button class="btn" onclick="Atualizacao.verificar()">Procurar atualizações</button>`) +
      `<div class="kpis">${UI.cartao('Versão deste programa', UI.esc(VERSAO_APP), this.local() ? 'instalado neste PC' : 'aberto pela internet')}
        ${UI.cartao('Versão mais recente', r ? UI.esc(r.versao) : '—', r ? 'publicada em ' + UI.data(r.data) : (this.erro || 'carregue em "Procurar atualizações"'), nova ? 'amarelo' : r ? 'verde' : '')}
        ${UI.cartao('Versão pedida a todos', pedida ? UI.esc(pedida) : '—', pedida ? 'os programas mais antigos mostram o aviso' : '', 'azul')}</div>` +
      (r ? `<section class="cartao"><h3>${nova ? '🆕 Há uma versão nova' : '✔ Este programa está atualizado'}</h3>
          ${r.notas && r.notas.length ? `<ul class="lista-simples">${r.notas.map(n => `<li>${UI.esc(n)}</li>`).join('')}</ul>` : ''}
          <div class="acoes" style="margin-top:12px">${this.maior(r.versao, pedida || '0') ? `<button class="btn prim" onclick="Atualizacao.pedirATodos()">Atualizar todos os programas para a versão ${UI.esc(r.versao)}</button>` : '<span class="suave">Todos os programas já foram avisados desta versão.</span>'}</div></section>` : '') +
      `<section class="cartao" style="margin-top:16px"><h3>Como funciona</h3><ol class="lista-simples">
        <li>Quando carrega em <strong>Atualizar todos os programas</strong>, todos os programas do colégio mostram o aviso "Há uma atualização": os outros módulos deste PC, os outros PCs e o telemóvel, se a ligação online estiver ativa.</li>
        <li>Nos <strong>PCs instalados</strong>, basta fechar o programa e voltar a abri-lo pelo atalho. O atalho descarrega a versão nova do GitHub (precisa de internet) e os dados não são tocados. Também pode usar <em>Menu Iniciar → Colegio Santa Maria Gaspar → Atualizar</em>.</li>
        <li>No <strong>telemóvel</strong> e nos programas abertos pela internet, o botão "Atualizar agora" recarrega a versão nova.</li></ol>
        <p class="nota">Os PCs instalados antes desta versão precisam de correr o instalador novo uma vez (o instalar.bat do ZIP mais recente). Os dados mantêm-se.</p></section>`;
  },
  pedirATodos() {
    const v = this.remota.versao;
    UI.confirmar(`Pedir a todos os programas que atualizem para a versão ${v}?`, () => {
      DB.data.config.versaoPedida = v; DB.save();
      UI.toast('Pedido enviado. Os programas vão mostrar o aviso.');
      if (this.maior(v, VERSAO_APP)) this.aplicarAqui(); else App.render();
    }, 'Atualizar todos');
  },
  /* ---------- Botão "Atualizar sistema" no topo (só Administrador) ---------- */
  ehAdmin() { return !!(App.user && App.user.perfil === 'admin'); },
  temNova() { return !!(this.remota && this.maior(this.remota.versao, VERSAO_APP)); },
  botaoTopo() {
    if (!this.ehAdmin()) return '';
    const nova = this.temNova();
    return `<button class="btn peq ${nova ? 'btn-atualizar-novo' : ''}" onclick="Atualizacao.janela()" title="Atualizar todo o sistema do colégio">🔄 ${nova ? 'Nova versão!' : 'Atualizar sistema'}</button>`;
  },
  // Quadro no Painel do Administrador: versão atual e botão grande para atualizar todo o sistema
  quadroPainel() {
    if (!this.ehAdmin()) return '';
    const nova = this.temNova(), r = this.remota;
    return `<div class="quadro-atualizar ${nova ? 'novo' : ''}"><div class="qa-ic">🔄</div>
      <div class="qa-txt"><strong>${nova ? `Há uma versão nova do sistema: ${UI.esc(r.versao)}` : 'Atualização do sistema'}</strong>
        <small>${nova ? UI.esc((r.notas || [])[0] || 'Melhorias e correções.') : `Versão instalada: ${UI.esc(VERSAO_APP)}. Carregue para procurar alterações e atualizar todos os programas.`}</small></div>
      <button class="btn ${nova ? 'prim' : ''}" onclick="Atualizacao.janela()">🔄 ${nova ? 'Atualizar todo o sistema' : 'Atualizar sistema'}</button></div>`;
  },
  // Ao entrar como Administrador, procura sozinho uma versão nova (uma vez por sessão).
  async verificarSilencioso() {
    if (!this.ehAdmin() || this._auto) return; this._auto = true;
    try { const r = await fetch(FONTE_ATUALIZACAO + '?t=' + Date.now(), { cache: 'no-store' }); if (r.ok) { this.remota = await r.json(); if (this.temNova()) App.render(); } } catch (e) { }
  },
  async janela() {
    UI.modal('🔄 Atualizar o sistema', '<p>A procurar a versão mais recente…</p>', { rodape: '' });
    await this.verificar();
    const r = this.remota, pedida = DB.data.config.versaoPedida, nova = this.temNova();
    const corpo = !r ? `<div class="painel-alerta"><p>${UI.esc(this.erro || 'Não foi possível consultar as atualizações.')}</p></div><p>Verifique a internet e tente de novo.</p>`
      : `<div class="kpis">${UI.cartao('Este programa', UI.esc(VERSAO_APP), '', nova ? 'amarelo' : 'verde')}${UI.cartao('Versão mais recente', UI.esc(r.versao), 'publicada em ' + UI.data(r.data), nova ? 'amarelo' : 'verde')}</div>
        <h4>${nova ? '🆕 O que há de novo' : '✔ O sistema está atualizado'}</h4>
        ${nova && r.notas && r.notas.length ? `<ul class="lista-simples">${r.notas.slice(0, 8).map(n => `<li>${UI.esc(n)}</li>`).join('')}</ul>` : ''}
        <p class="nota">Ao atualizar, <b>todos os programas do colégio</b> (Secretaria, Tesouraria, Cantina, RH, Armazém, outros computadores e telemóveis ligados) recebem o aviso "Há uma atualização" e atualizam com um toque. <b>Os dados não são apagados.</b></p>`;
    const rodape = !r ? `<button type="button" class="btn prim" onclick="Atualizacao.janela()">Tentar de novo</button>`
      : (nova || this.maior(r.versao, pedida || '0')) ? `<button type="button" class="btn prim" onclick="UI.fechar();Atualizacao.atualizarTudo()">🔄 Atualizar todo o sistema para a versão ${UI.esc(r.versao)}</button>`
      : `<button type="button" class="btn" onclick="UI.fechar();Atualizacao.aplicarAqui()">Recarregar este aparelho</button>`;
    UI.modal('🔄 Atualizar o sistema', corpo, { rodape });
  },
  atualizarTudo() {
    const v = this.remota && this.remota.versao; if (!v) return;
    DB.data.config.versaoPedida = v; DB.save();
    UI.toast('Atualização enviada a todos os programas do colégio.');
    if (this.maior(v, VERSAO_APP)) setTimeout(() => this.aplicarAqui(), 600); else App.render();
  },
  async aplicarAqui() {
    if (this.local()) {
      UI.modal('Atualizar este programa', `<p>Feche este programa e abra-o de novo pelo atalho no Ambiente de Trabalho. A versão nova é descarregada e instalada ao abrir (precisa de internet). Os dados não são apagados.</p>`,
        { rodape: `<button type="button" class="btn prim" onclick="window.close()">Fechar o programa</button>` });
      return;
    }
    try {
      if ('serviceWorker' in navigator) { const rs = await navigator.serviceWorker.getRegistrations(); await Promise.all(rs.map(r => r.unregister())); }
      if (window.caches) { const ks = await caches.keys(); await Promise.all(ks.map(k => caches.delete(k))); }
    } catch (e) { }
    location.reload();
  }
};
Pages.atualizacoes = { titulo: 'Atualizações', icone: '🔄', area: 'admin', render: el => { Atualizacao.render(el); if (!Atualizacao.remota && !Atualizacao.erro && !Atualizacao._pedido) { Atualizacao._pedido = true; Atualizacao.verificar(); } } };
