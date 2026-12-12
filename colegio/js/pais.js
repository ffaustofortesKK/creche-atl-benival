/* =========================================================
   APP DOS ENCARREGADOS DE EDUCAÇÃO
   Online: fala com a base de dados (funções pais_* do supabase.sql).
   Sem ligação configurada: modo de demonstração com os dados deste aparelho.
   ========================================================= */

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ls = { get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }, del(k) { try { localStorage.removeItem(k); } catch (e) { } } };
const hoje = () => Util.hoje();
const fotoOk = f => typeof f === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(f) && f.length < 80000;
const avatar = c => fotoOk(c.foto) ? `<img class="p-avatar" src="${c.foto}" alt="">` : `<div class="p-avatar">${esc(c.nome.charAt(0))}</div>`;
// reduz a foto para 160×160 (JPEG) antes de enviar
const reduzirFoto = ficheiro => new Promise((ok, erro) => {
  if (!ficheiro || !/^image\//.test(ficheiro.type)) return erro(new Error('Escolha uma fotografia.'));
  const r = new FileReader();
  r.onload = () => { const img = new Image(); img.onload = () => { const l = Math.min(img.width, img.height), cv = document.createElement('canvas'); cv.width = cv.height = 160; const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 160, 160); g.drawImage(img, (img.width - l) / 2, (img.height - l) / 2, l, l, 0, 0, 160, 160); ok(cv.toDataURL('image/jpeg', 0.75)); }; img.onerror = () => erro(new Error('Imagem inválida.')); img.src = r.result; };
  r.onerror = () => erro(new Error('Não foi possível ler a imagem.')); r.readAsDataURL(ficheiro);
});
const dataPt = d => d ? d.split('-').reverse().join('/') : '—';
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const diaPt = d => { const x = new Date(d + 'T00:00:00'); return `${DIAS[x.getDay()]}, ${x.getDate()} de ${MESES[x.getMonth()].toLowerCase()}`; };

/* ---------- Fonte dos dados ---------- */
const Fonte = {
  servidor: null,
  iniciar() {
    const m = location.hash.match(/s=([A-Za-z0-9_-]+)/);
    if (m) {
      try { const j = JSON.parse(atob(m[1].replace(/-/g, '+').replace(/_/g, '/'))); if (j.u && j.k) ls.set('smg_pais_servidor', j); } catch (e) { }
      history.replaceState(null, '', location.pathname + location.search);
    }
    // atualização recebida da escola por WhatsApp (sem ligação online): #p=TELEFONE.DADOS_CIFRADOS
    const p = location.hash.match(/p=(\d{9})\.([nz]\.[A-Za-z0-9_-]+)/);
    if (p) {
      const antes = ls.get('smg_pais_pacote');
      ls.set('smg_pais_pacote', { tel: p[1], texto: p[2], recebidoEm: new Date().toISOString() });
      if (antes && antes.tel !== p[1]) { ls.del('smg_pais_fila'); ls.del('smg_pais_lidas'); }
      history.replaceState(null, '', location.pathname + location.search);
    }
    this.servidor = ls.get('smg_pais_servidor');
  },
  modo() { return this.online() ? 'online' : ls.get('smg_pais_pacote') ? 'pacote' : 'local'; },

  /* --- modo "atualização por WhatsApp": dados cifrados com o PIN; o que o pai muda fica numa fila
         que segue para a escola num código, também cifrado --- */
  pacote: {
    async abrir(tel, pinHash) {
      const pk = ls.get('smg_pais_pacote'); if (!pk) throw new Error('SEM_LIGACAO');
      if (pk.tel !== tel) throw new Error('OUTRO_TEL');
      return Pacote.decifrar(pk.texto, pinHash, tel);
    },
    async entrar(tel, pin) {
      const h = sha256(tel + ':' + pin); let d;
      try { d = await this.abrir(tel, h); }
      catch (e) {
        if (e.message === 'PIN_ERRADO') throw new Error('Telefone ou PIN incorretos.');
        if (e.message === 'OUTRO_TEL') throw new Error('A atualização guardada neste telemóvel é de outro número. Entre com o número que recebeu a mensagem da escola.');
        throw e;
      }
      return { token: 'pacote:' + tel, nome: d.encarregado.nome, pinHash: h };
    },
    fila() { return ls.get('smg_pais_fila') || []; },
    guardarFila(f) { ls.set('smg_pais_fila', f); },
    async dados(token) {
      const tel = token.slice(7), s = ls.get('smg_pais_sessao') || {}; let d;
      try { d = await this.abrir(tel, s.pinHash); } catch (e) { throw new Error('SESSAO_EXPIRADA'); }
      // as alterações já enviadas antes desta atualização deixam de ficar pendentes
      const f = this.fila().filter(x => !(x.enviadoEm && x.enviadoEm < d.geradoEm)); this.guardarFila(f);
      this.aplicar(d, f);
      const lidas = ls.get('smg_pais_lidas') || []; d.notificacoes.forEach(n => { if (lidas.includes(n.id)) n.lida = true; });
      d.modoPacote = { geradoEm: d.geradoEm, porEnviar: f.filter(x => !x.enviadoEm).length };
      return d;
    },
    aplicar(d, f) {
      f.forEach(x => {
        if (x.tipo === 'bloquear' || x.tipo === 'limite') {
          const p = d.preferencias[x.crianca] = d.preferencias[x.crianca] || { id: x.crianca, bloqueados: [], limiteDiario: 0 };
          if (x.tipo === 'limite') p.limiteDiario = x.valor;
          else { p.bloqueados = (p.bloqueados || []).filter(i => i !== x.produto); if (x.bloquear) p.bloqueados.push(x.produto); }
        } else if (x.tipo === 'evento') {
          d.respostas = (d.respostas || []).filter(r => !(r.eventoId === x.evento && r.criancaId === x.crianca)).concat([{ id: x.evento + '_' + x.crianca, eventoId: x.evento, criancaId: x.crianca, resposta: x.resposta }]);
        } else if (x.tipo === 'perfil') {
          d.pedidos = [{ id: x.id, criancaId: x.crianca, tipo: x.perfil, dados: x.dados, data: x.data, hora: x.hora, estado: 'Pendente' }].concat(d.pedidos || []);
        }
      });
    },
    juntar(acao) {
      const k = a => a.tipo === 'bloquear' ? 'b' + a.crianca + a.produto : a.tipo === 'limite' ? 'l' + a.crianca : a.tipo === 'evento' ? 'e' + a.evento + a.crianca : 'p' + a.crianca + a.perfil;
      const f = this.fila().filter(x => x.enviadoEm || k(x) !== k(acao));
      const n = { ...acao, id: Util.uid(), data: Util.hoje(), hora: Util.agora() }; f.push(n); this.guardarFila(f); return n;
    },
    async codigo(tel, pinHash) {
      const f = this.fila().filter(x => !x.enviadoEm); if (!f.length) return null;
      return { texto: 'BNV1:' + tel + '.' + await Pacote.cifrar({ tel, criadoEm: new Date().toISOString(), acoes: f }, pinHash, tel), n: f.length };
    },
    marcarEnviado() { const t = new Date().toISOString(); this.guardarFila(this.fila().map(x => x.enviadoEm ? x : { ...x, enviadoEm: t })); }
  },
  online() { return !!(this.servidor && this.servidor.u && this.servidor.k); },
  async rpc(fn, args) {
    const s = this.servidor;
    const r = await fetch(s.u.replace(/\/+$/, '') + '/rest/v1/rpc/' + fn, { method: 'POST', headers: { apikey: s.k, Authorization: 'Bearer ' + s.k, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
    const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { }
    if (!r.ok) { const msg = (j && (j.message || j.hint)) || 'Erro ' + r.status; throw new Error(/SESSAO_EXPIRADA/.test(msg) ? 'SESSAO_EXPIRADA' : msg); }
    if (j && j.erro) throw new Error(j.erro);
    return j;
  },

  /* --- modo de demonstração: mesmos dados que a função pais_dados devolve --- */
  local: {
    pinEmVigor(tel) {
      const a = DB.list('acessosPais').find(x => x.telefone === tel), p = DB.get('pinsPais', tel);
      return p && (p.definidoEm || '') > (a && a.pinDefinidoEm || '') ? p.pinHash : a && a.pinHash;
    },
    entrar(tel, pin) {
      // sem ligação online e sem dados do colégio neste aparelho: o erro não é do PIN
      if (!DB.list('acessosPais').length) throw new Error('SEM_LIGACAO');
      const a = DB.list('acessosPais').find(x => x.telefone === tel);
      if (!a || a.ativo === false || this.pinEmVigor(tel) !== sha256(tel + ':' + pin)) throw new Error('Telefone ou PIN incorretos.');
      return { token: 'local:' + tel, nome: a.nome };
    },
    tel(token) { return String(token).replace('local:', ''); },
    dados(token) {
      DB.load();
      const tel = this.tel(token), a = DB.list('acessosPais').find(x => x.telefone === tel); if (!a || a.ativo === false) throw new Error('SESSAO_EXPIRADA');
      const ids = a.criancaIds || [], de = c => ids.includes(c.criancaId), cfg = DB.data.config, h = hoje();
      const ord = (l, k) => l.slice().sort((x, y) => String(y[k] || '').localeCompare(String(x[k] || '')));
      const prefs = {}; DB.list('preferenciasPais').filter(p => ids.includes(p.id)).forEach(p => prefs[p.id] = p);
      return {
        encarregado: { nome: a.nome, telefone: tel },
        escola: { nome: cfg.nome, telefone: cfg.telefone, whatsapp: cfg.whatsapp, morada: cfg.morada, moeda: cfg.moeda, iban: cfg.iban, indicativo: cfg.indicativo },
        criancas: DB.list('criancas').filter(c => ids.includes(c.id)).map(c => ({ id: c.id, nome: c.nome, turma: c.turma, dataNasc: c.dataNasc, cartao: c.cartao && c.cartao.codigo, alergias: c.saude && c.saude.alergias, transporte: !!(c.transporte && c.transporte.usa), saude: c.saude || {}, seguro: c.seguro || {}, autorizados: c.autorizados || '' })),
        pedidos: DB.list('pedidosPerfil').filter(de).sort((x, y) => (y.data + y.hora).localeCompare(x.data + x.hora)).slice(0, 30),
        cobrancas: ord(DB.list('cobrancas').filter(c => de(c) && !c.anulada), 'vencimento'),
        faturas: ord(DB.list('faturas').filter(de), 'data').slice(0, 60),
        movimentos: DB.list('movimentosCarteira').filter(de).sort((x, y) => (y.data + (y.hora || '')).localeCompare(x.data + (x.hora || ''))),
        presencas: ord(DB.list('presencas').filter(de), 'data').slice(0, 90),
        notificacoes: DB.list('notificacoes').filter(de).sort((x, y) => (y.data + y.hora).localeCompare(x.data + x.hora)).slice(0, 150),
        preferencias: prefs,
        academico: PaisDados.academico(c => DB.list(c), ids, cfg),
        eventos: DB.list('eventos').filter(e => e.data >= Util.addDias(h, -60)).sort((x, y) => x.data.localeCompare(y.data)),
        respostas: DB.list('respostasEventos').filter(de),
        ementa: DB.list('ementa').filter(e => e.data >= Util.addDias(h, -1) && e.data <= Util.addDias(h, 14)).map(e => ({ id: e.id, data: e.data, refeicao: e.refeicao, prato: e.prato, descricao: e.descricao, preco: Number(e.preco) || 0, disponivel: e.disponivel !== false, ordem: e.ordem, alergenios: e.alergenios || [] })).sort((x, y) => (x.data + (x.ordem || 0)).localeCompare(y.data + (y.ordem || 0))),
        produtos: DB.list('produtos').filter(p => p.venda && Number(p.precoVenda) > 0).map(p => ({ id: p.id, nome: p.nome, categoria: p.categoria, precoVenda: Number(p.precoVenda), descricao: p.descricao || '', alergenios: p.alergenios || [], disponivel: p.controlaStock === false || Number(p.quantidade) > 0 }))
      };
    },
    prefs(cid) { let p = DB.get('preferenciasPais', cid); if (!p) { p = { id: cid, bloqueados: [], limiteDiario: 0 }; DB.data.preferenciasPais.push(p); } if (!Array.isArray(p.bloqueados)) p.bloqueados = []; return p; },
    filho(token, cid) { const a = DB.list('acessosPais').find(x => x.telefone === this.tel(token)); if (!a || !(a.criancaIds || []).includes(cid)) throw new Error('Sem permissão'); },
    bloquear(token, cid, pid, bloq) { this.filho(token, cid); const p = this.prefs(cid); p.bloqueados = p.bloqueados.filter(x => x !== pid); if (bloq) p.bloqueados.push(pid); DB.save(); return p; },
    limite(token, cid, v) { this.filho(token, cid); const p = this.prefs(cid); p.limiteDiario = Math.max(0, Number(v) || 0); DB.save(); return p; },
    lidas(token, ids) { const a = DB.list('acessosPais').find(x => x.telefone === this.tel(token)); DB.list('notificacoes').forEach(n => { if (ids.includes(n.id) && a.criancaIds.includes(n.criancaId)) n.lida = true; }); DB.save(); },
    responder(token, ev, cid, r) {
      this.filho(token, cid); const id = ev + '_' + cid, a = DB.list('acessosPais').find(x => x.telefone === this.tel(token));
      const d = { id, eventoId: ev, criancaId: cid, resposta: r, data: hoje(), por: a.nome }, i = DB.data.respostasEventos.findIndex(x => x.id === id);
      if (i >= 0) DB.data.respostasEventos[i] = d; else DB.data.respostasEventos.push(d); DB.save(); return d;
    },
    atualizarPerfil(token, cid, tipo, dados) {
      this.filho(token, cid); if (!['saude', 'seguro', 'autorizados', 'foto', 'site'].includes(tipo)) throw new Error('Tipo inválido');
      const a = DB.list('acessosPais').find(x => x.telefone === this.tel(token));
      const d = { id: Util.uid(), criancaId: cid, tipo, dados, por: a.nome, telefone: a.telefone, data: hoje(), hora: Util.agora(), estado: 'Pendente' };
      DB.data.pedidosPerfil.push(d); DB.save(); return d;
    },
    mudarPin(token, atual, novo) {
      const tel = this.tel(token);
      if (this.pinEmVigor(tel) !== sha256(tel + ':' + atual)) throw new Error('O PIN atual está errado.');
      if (!/^\d{6}$/.test(novo)) throw new Error('O novo PIN deve ter 6 números.');
      const d = { id: tel, telefone: tel, pinHash: sha256(tel + ':' + novo), definidoEm: new Date().toISOString() }, i = DB.data.pinsPais.findIndex(x => x.id === tel);
      if (i >= 0) DB.data.pinsPais[i] = d; else DB.data.pinsPais.push(d); DB.save();
    }
  },

  async entrar(tel, pin) { const m = this.modo(); return m === 'online' ? this.rpc('pais_entrar', { p_telefone: tel, p_pin: pin }) : m === 'pacote' ? this.pacote.entrar(tel, pin) : this.local.entrar(tel, pin); },
  async dados(t) { const m = this.modo(); return m === 'online' ? this.rpc('pais_dados', { p_token: t }) : m === 'pacote' ? this.pacote.dados(t) : this.local.dados(t); },
  prefsAtual(c) { const p = (P.d && P.d.preferencias[c]) || {}; return { id: c, bloqueados: (p.bloqueados || []).slice(), limiteDiario: Number(p.limiteDiario) || 0 }; },
  async bloquear(t, c, p, b) {
    const m = this.modo(); if (m === 'online') return this.rpc('pais_bloquear', { p_token: t, p_crianca: c, p_produto: p, p_bloquear: b });
    if (m === 'pacote') { this.pacote.juntar({ tipo: 'bloquear', crianca: c, produto: p, bloquear: b }); const r = this.prefsAtual(c); r.bloqueados = r.bloqueados.filter(i => i !== p); if (b) r.bloqueados.push(p); P.d.modoPacote.porEnviar = this.pacote.fila().filter(x => !x.enviadoEm).length; return r; }
    return this.local.bloquear(t, c, p, b);
  },
  async limite(t, c, v) {
    const m = this.modo(); if (m === 'online') return this.rpc('pais_limite', { p_token: t, p_crianca: c, p_valor: v });
    if (m === 'pacote') { this.pacote.juntar({ tipo: 'limite', crianca: c, valor: Math.max(0, Number(v) || 0) }); const r = this.prefsAtual(c); r.limiteDiario = Math.max(0, Number(v) || 0); P.d.modoPacote.porEnviar = this.pacote.fila().filter(x => !x.enviadoEm).length; return r; }
    return this.local.limite(t, c, v);
  },
  async lidas(t, ids) {
    const m = this.modo(); if (m === 'online') return this.rpc('pais_marcar_lidas', { p_token: t, p_ids: ids });
    if (m === 'pacote') { ls.set('smg_pais_lidas', [...new Set([...(ls.get('smg_pais_lidas') || []), ...ids])].slice(-500)); return; }
    return this.local.lidas(t, ids);
  },
  async responder(t, e, c, r) {
    const m = this.modo(); if (m === 'online') return this.rpc('pais_responder_evento', { p_token: t, p_evento: e, p_crianca: c, p_resposta: r });
    if (m === 'pacote') { this.pacote.juntar({ tipo: 'evento', evento: e, crianca: c, resposta: r }); P.d.modoPacote.porEnviar = this.pacote.fila().filter(x => !x.enviadoEm).length; return { id: e + '_' + c, eventoId: e, criancaId: c, resposta: r }; }
    return this.local.responder(t, e, c, r);
  },
  async atualizarPerfil(t, c, tipo, d) {
    const m = this.modo(); if (m === 'online') return this.rpc('pais_atualizar_perfil', { p_token: t, p_crianca: c, p_tipo: tipo, p_dados: d });
    if (m === 'pacote') { const n = this.pacote.juntar({ tipo: 'perfil', crianca: c, perfil: tipo, dados: d }); P.d.modoPacote.porEnviar = this.pacote.fila().filter(x => !x.enviadoEm).length; return { id: n.id, criancaId: c, tipo, dados: d, data: n.data, hora: n.hora, estado: 'Pendente' }; }
    return this.local.atualizarPerfil(t, c, tipo, d);
  },
  async mudarPin(t, a, n) {
    const m = this.modo(); if (m === 'online') return this.rpc('pais_mudar_pin', { p_token: t, p_atual: a, p_novo: n });
    if (m === 'pacote') throw new Error('Para mudar o PIN, peça um PIN novo à escola (com a ligação online poderá mudá-lo aqui).');
    return this.local.mudarPin(t, a, n);
  },
  async sair(t) { if (this.online()) { try { await this.rpc('pais_sair', { p_token: t }); } catch (e) { } } }
};

/* ---------- App ---------- */
const P = {
  sessao: null, d: null, filho: null, aba: 'inicio', carregando: false, instalarEvento: null, vistas: {},

  async iniciar() {
    Fonte.iniciar();
    if (Fonte.modo() === 'local') DB.load();
    this.sessao = ls.get('smg_pais_sessao');
    // sessão de outro modo ou de outro número: pede para entrar de novo
    if (this.sessao) { const m = Fonte.modo(), t = String(this.sessao.token); const pk = ls.get('smg_pais_pacote'); if ((m === 'pacote') !== t.startsWith('pacote:') || (m === 'pacote' && pk && t.slice(7) !== pk.tel)) { this.sessao = null; ls.del('smg_pais_sessao'); } }
    window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); this.instalarEvento = e; this.render(); });
    try { if (/^https?:/.test(location.protocol) && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { }); } catch (e) { }
    window.addEventListener('focus', () => this.atualizar(true));
    // link de atualização aberto com a app já aberta
    window.addEventListener('hashchange', () => {
      if (!/[#&]p=\d{9}\./.test(location.hash) && !/[#&]s=/.test(location.hash)) return;
      Fonte.iniciar();
      const pk = ls.get('smg_pais_pacote');
      if (this.sessao && pk && String(this.sessao.token) !== 'pacote:' + pk.tel) { this.sessao = null; ls.del('smg_pais_sessao'); this.d = null; }
      if (this.sessao) { this.toast('Atualização recebida.'); this.atualizar(); } else this.render();
    });
    setInterval(() => this.atualizar(true), 60000);
    if (this.sessao) await this.atualizar(); else this.render();
  },
  multaDe(x) { return x && !x.pago && !x.multaIsenta ? Number(x.multa || 0) : 0; },
  devido(x) { return Number(x.valor || 0) + this.multaDe(x); },
  moeda() { return (this.d && this.d.escola && this.d.escola.moeda) || 'Kz'; },
  money(v) { return Number(v || 0).toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ' + esc(this.moeda()); },
  toast(m, erro) { const t = document.createElement('div'); t.className = 'toast' + (erro ? ' erro' : ''); t.textContent = m; document.getElementById('toast-root').appendChild(t); setTimeout(() => t.remove(), 3200); },

  async atualizar(silencioso) {
    if (!this.sessao || this.carregando) return;
    this.carregando = true;
    try {
      const antes = this.d ? this.d.notificacoes.filter(n => !n.lida).map(n => n.id) : null;
      this.d = await Fonte.dados(this.sessao.token);
      if (!this.filho || !this.d.criancas.some(c => c.id === this.filho)) this.filho = this.d.criancas[0] && this.d.criancas[0].id;
      if (antes) this.notificarSistema(this.d.notificacoes.filter(n => !n.lida && !antes.includes(n.id)));
      if (this.aba === 'alertas') this.marcarLidas();
    } catch (e) {
      if (e.message === 'SESSAO_EXPIRADA') { this.sessao = null; ls.del('smg_pais_sessao'); this.toast('A sessão terminou. Entre de novo.', true); }
      else if (!silencioso) this.toast('Sem ligação: ' + e.message, true);
    } finally { this.carregando = false; }
    if (!silencioso || !document.querySelector('input:focus')) this.render();
  },
  notificarSistema(novas) {
    if (!novas.length || !('Notification' in window) || Notification.permission !== 'granted') return;
    novas.slice(0, 3).forEach(n => { try { new Notification(n.titulo, { body: n.mensagem, icon: 'icons/pais-192.png', tag: n.id }); } catch (e) { } });
  },

  async entrar(f) {
    const tel = f.tel.value.replace(/\D/g, '').slice(-9), pin = f.pin.value.trim(), b = f.querySelector('button');
    if (tel.length !== 9 || !/^\d{4,8}$/.test(pin)) { this.toast('Escreva o telefone (9 números) e o PIN.', true); return; }
    b.disabled = true; b.textContent = 'A entrar…';
    try {
      const r = await Fonte.entrar(tel, pin);
      this.sessao = { token: r.token, nome: r.nome, telefone: tel, pinHash: r.pinHash }; ls.set('smg_pais_sessao', this.sessao);
      this.aba = 'inicio'; await this.atualizar();
    } catch (e) {
      if (e.message === 'SEM_LIGACAO') this.avisoSemLigacao();
      else this.toast(e.message, true);
      b.disabled = false; b.textContent = 'Entrar';
    }
  },
  msgOk(m) { return Fonte.modo() === 'pacote' ? 'Guardado. Falta enviar à escola: use o botão azul no topo.' : m; },
  faixaModo() {
    const m = Fonte.modo();
    if (m === 'online') return '';
    if (m === 'local') return '<div class="p-demo">Modo de demonstração: dados deste aparelho</div>';
    const mp = this.d.modoPacote || {}, g = mp.geradoEm ? new Date(mp.geradoEm) : null;
    const quando = g ? `${g.toLocaleDateString('pt-PT')} às ${g.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })}` : '';
    let envio = '';
    if (mp.porEnviar) {
      envio = this.envio ? `<a class="p-btn prim" href="${esc(this.envio)}" target="_blank" rel="noopener" onclick="P.enviado()">Abrir o WhatsApp e enviar</a>`
        : `<button class="p-btn prim" onclick="P.prepararEnvio()">📤 Enviar ${mp.porEnviar} alteração(ões) à escola</button>`;
    }
    return `<div class="p-pacote"><span>📅 Dados de ${esc(quando)}. Para dados mais recentes, peça à escola uma atualização.</span>${envio}</div>`;
  },
  async prepararEnvio() {
    try {
      const c = await Fonte.pacote.codigo(this.sessao.telefone, this.sessao.pinHash); if (!c) return;
      const e = this.d.escola || {}, wa = String(e.indicativo || '244') + String(e.whatsapp || e.telefone || '').replace(/\D/g, '').slice(-9);
      const msg = `Alterações da app dos encarregados (${this.d.encarregado.nome}). Por favor não altere o código abaixo.\n\n${c.texto}`;
      this.envio = `https://wa.me/${wa}?text=${encodeURIComponent(msg)}`; this.render();
    } catch (x) { this.toast(x.message, true); }
  },
  enviado() { setTimeout(() => { Fonte.pacote.marcarEnviado(); this.envio = null; if (this.d.modoPacote) this.d.modoPacote.porEnviar = 0; this.toast('Enviado. A escola vai registar as alterações.'); this.render(); }, 400); },
  avisoSemLigacao() {
    const el = document.getElementById('aviso-ligacao'); if (!el) return;
    el.hidden = false;
    el.innerHTML = `<b>Esta app ainda não está ligada ao colégio.</b> O telefone e o PIN podem estar certos: os dados ainda estão só no computador do colégio.
      Para a app funcionar no seu telemóvel, o colégio tem de ativar a <b>ligação online</b> e enviar-lhe o link novo (a carta ou a mensagem de WhatsApp gerada depois de ligar).`;
  },
  async sair() { await Fonte.sair(this.sessao.token); this.sessao = null; this.d = null; ls.del('smg_pais_sessao'); this.render(); },

  /* ---------- Ações ---------- */
  async bloquear(pid, bloq) {
    try { const p = await Fonte.bloquear(this.sessao.token, this.filho, pid, bloq); this.d.preferencias[this.filho] = p; this.toast(this.msgOk(bloq ? 'Bloqueado. A escola não vai vender.' : 'Desbloqueado.')); this.render(); }
    catch (e) { this.toast(e.message, true); }
  },
  async guardarLimite(f) {
    try { const p = await Fonte.limite(this.sessao.token, this.filho, Number(f.limite.value) || 0); this.d.preferencias[this.filho] = p; this.toast(this.msgOk('Limite guardado.')); this.render(); }
    catch (e) { this.toast(e.message, true); }
  },
  async responder(ev, r) {
    try { const d = await Fonte.responder(this.sessao.token, ev, this.filho, r); this.d.respostas = this.d.respostas.filter(x => x.id !== d.id).concat([d]); this.toast(this.msgOk('Resposta enviada à escola.')); this.render(); }
    catch (e) { this.toast(e.message, true); }
  },
  async marcarLidas() {
    const ids = this.d.notificacoes.filter(n => !n.lida && n.criancaId === this.filho).map(n => n.id);
    if (!ids.length) return;
    try { await Fonte.lidas(this.sessao.token, ids); this.d.notificacoes.forEach(n => { if (ids.includes(n.id)) n.lida = true; }); } catch (e) { }
  },
  async mudarPin(f) {
    try { await Fonte.mudarPin(this.sessao.token, f.atual.value, f.novo.value); this.toast('PIN alterado.'); f.reset(); }
    catch (e) { this.toast(e.message, true); }
  },
  async enviarFicha(f) {
    const tipo = f.dataset.tipo, el = f.elements, txt = n => (el[n] ? el[n].value.trim() : '');
    let dados;
    if (tipo === 'saude') dados = { tipoSanguineo: txt('tipoSanguineo'), alergias: txt('alergias'), medicacao: txt('medicacao'), doencas: txt('doencas'), hospital: txt('hospital'), contactoEmergencia: txt('contactoEmergencia'), vacinas: !!(el.vacinas && el.vacinas.checked) };
    else if (tipo === 'foto') { if (!this.novaFoto) { this.toast('Escolha primeiro a foto.', true); return; } dados = { foto: this.novaFoto }; }
    else if (tipo === 'site') { const v = f.querySelector('input[name="site"]:checked'); if (!v) { this.toast('Escolha Sim ou Não.', true); return; } dados = { autorizaSite: v.value === 'sim' }; }
    else if (tipo === 'seguro') dados = { tem: !!el.tem.checked, seguradora: txt('seguradora'), apolice: txt('apolice'), cobertura: txt('cobertura'), validade: txt('validade'), contacto: txt('contacto') };
    else {
      const linhas = this.lerAutorizados();
      if (linhas.some(l => !l.nome || !l.telefone)) { this.toast('Em cada pessoa, preencha o nome e o telefone.', true); return; }
      dados = { autorizados: linhas.map(l => `${l.nome}${l.parentesco ? ' (' + l.parentesco + ')' : ''} — ${l.telefone}${l.bi ? ' — BI ' + l.bi : ''}`).join('\n') };
    }
    const b = f.querySelector('button[type=submit]'); b.disabled = true;
    try {
      const p = await Fonte.atualizarPerfil(this.sessao.token, this.filho, tipo, dados);
      this.d.pedidos = [p].concat(this.d.pedidos || []);
      this.toast(this.msgOk(tipo === 'autorizados' ? 'Enviado. A secretaria vai confirmar.' : 'Enviado. A ficha é atualizada em breve.'));
      if (tipo === 'foto') { const c = this.d.criancas.find(x => x.id === this.filho); if (c) c.foto = this.novaFoto; this.novaFoto = null; }
      this.autRows = null; this.render();
    } catch (e) { this.toast(e.message, true); b.disabled = false; }
  },
  lerAutorizados() {
    return [...document.querySelectorAll('.p-aut')].map(r => ({ nome: r.querySelector('[data-k=nome]').value.trim(), parentesco: r.querySelector('[data-k=parentesco]').value.trim(), telefone: r.querySelector('[data-k=telefone]').value.trim(), bi: r.querySelector('[data-k=bi]').value.trim() }))
      .filter(l => l.nome || l.telefone || l.bi);
  },
  addAutorizado() { this.autRows = this.lerAutorizados(); this.autRows.push({ nome: '', parentesco: '', telefone: '', bi: '' }); this.render(); },
  remAutorizado(i) { this.autRows = this.lerAutorizados(); this.autRows.splice(i, 1); this.render(); },
  async pedirNotificacoes() {
    if (!('Notification' in window)) { this.toast('Este telemóvel não permite notificações nesta app.', true); return; }
    const r = await Notification.requestPermission(); this.toast(r === 'granted' ? 'Notificações ativadas.' : 'Notificações não autorizadas.', r !== 'granted'); this.render();
  },
  ir(aba) { this.aba = aba; if (aba === 'alertas') this.marcarLidas(); this.render(); window.scrollTo(0, 0); },
  escolherFilho(id) { this.filho = id; this.autRows = null; this.render(); },

  /* ---------- Ecrãs ---------- */
  render() {
    const app = document.getElementById('app');
    if (!this.sessao || !this.d) return this.renderLogin(app);
    const c = this.d.criancas.find(x => x.id === this.filho);
    const naoLidas = this.d.notificacoes.filter(n => !n.lida && n.criancaId === this.filho).length;
    const abas = [['inicio', '🏠', 'Início'], ['notas', '📘', 'Notas'], ['propinas', '💰', 'Propinas'], ['carteira', '👛', 'Saldo'], ['cantina', '🍽️', 'Cantina'], ['eventos', '🎉', 'Eventos'], ['alertas', '🔔', 'Alertas']];
    const corpo = !c ? `<div class="p-vazio">Ainda não há alunos associados ao seu número. Fale com a escola.</div>` : this['ecra_' + this.aba](c);
    app.innerHTML = `<header class="p-topo"><div class="p-escola"><span>🎓</span><div><strong>${esc(this.d.escola.nome || 'Escola')}</strong><small>Olá, ${esc((this.d.encarregado.nome || '').split(' ')[0])}</small></div></div>
        <button class="p-ic" aria-label="Atualizar" onclick="P.atualizar()">↻</button><button class="p-ic" aria-label="Conta" onclick="P.ir('conta')">👤</button></header>
      ${this.faixaModo()}
      ${this.d.criancas.length > 1 ? `<nav class="p-filhos">${this.d.criancas.map(x => `<button class="${x.id === this.filho ? 'ativo' : ''}" onclick="P.escolherFilho('${x.id}')">${esc(x.nome.split(' ')[0])}</button>`).join('')}</nav>` : ''}
      <main class="p-main">${corpo}</main>
      <nav class="p-abas">${abas.map(([k, i, t]) => `<button class="${k === this.aba ? 'ativo' : ''}" onclick="P.ir('${k}')"><span>${i}</span>${t}${k === 'alertas' && naoLidas ? `<b>${naoLidas}</b>` : ''}</button>`).join('')}</nav>`;
  },
  renderLogin(app) {
    const iphone = /iphone|ipad|ipod/i.test(navigator.userAgent), standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    let nome = 'App dos encarregados'; if (Fonte.modo() === 'local') { try { nome = DB.data.config.nome; } catch (e) { } }
    app.innerHTML = `<div class="p-login"><form id="f-login" class="p-cartao">
      <div class="p-logo">🎓</div><h1>${esc(nome)}</h1><p>Acompanhe o seu filho: notas, provas, presenças, propinas, saldo do cartão, cantina e eventos.</p>
      <label>Telefone<input name="tel" type="tel" inputmode="tel" autocomplete="tel" placeholder="9xx xxx xxx" required></label>
      <label>PIN<input name="pin" type="password" inputmode="numeric" autocomplete="current-password" placeholder="6 números" required></label>
      <button class="p-btn prim" type="submit">Entrar</button>
      ${this.instalarEvento && !standalone ? `<button type="button" class="p-btn" onclick="P.instalarEvento.prompt()">⬇ Instalar a app</button>` : ''}
      ${iphone && !standalone ? `<p class="p-dica">No iPhone: toque em <b>Partilhar</b> e depois em <b>Adicionar ao ecrã principal</b>.</p>` : ''}
      <p id="aviso-ligacao" class="p-aviso" hidden></p>
      ${Fonte.modo() === 'pacote' ? `<p class="p-dica">Recebeu uma atualização da escola. Entre com o seu telefone e PIN para a ver.</p>` : ''}
      ${Fonte.modo() === 'local' && DB.list('acessosPais').some(a => a.telefone === '923456789') ? `<p class="p-dica">Demonstração: telefone <b>923456789</b>, PIN <b>123456</b>. O PIN verdadeiro é dado pela escola.</p>` : ''}
      <p class="p-mini">Esqueceu o PIN? Peça um novo na secretaria.</p></form></div>`;
    document.getElementById('f-login').addEventListener('submit', e => { e.preventDefault(); this.entrar(e.target); });
  },

  estadoCob(c) { if (c.pago) return ['Paga', 'verde']; if (hoje() > c.vencimento) return ['Em atraso', 'vermelho']; return ['Por pagar', 'amarelo']; },
  saldo(cid) { return this.d.movimentos.filter(m => m.criancaId === cid).reduce((s, m) => s + Number(m.valor), 0); },
  prefs(cid) { const p = this.d.preferencias[cid] || {}; return { bloqueados: p.bloqueados || [], limiteDiario: Number(p.limiteDiario) || 0 }; },

  ecra_inicio(c) {
    const h = hoje(), p = this.d.presencas.find(x => x.criancaId === c.id && x.data === h), s = this.saldo(c.id);
    const pend = this.d.cobrancas.filter(x => x.criancaId === c.id && !x.pago), atr = pend.filter(x => h > x.vencimento);
    const ev = this.d.eventos.filter(e => e.data >= h && (!e.turmas || !e.turmas.length || e.turmas.includes(c.turma))).slice(0, 2);
    const hist = this.d.presencas.filter(x => x.criancaId === c.id).slice(0, 15);
    const ementa = this.d.ementa.filter(e => e.data === h);
    return `<section class="p-cartao p-crianca">${avatar(c)}<div><h2>${esc(c.nome)}</h2><p>${esc(c.turma || '')}${c.cartao ? ' · Cartão ' + esc(c.cartao) : ''}</p>${c.alergias ? `<span class="p-tag vermelho">Alergia: ${esc(c.alergias)}</span>` : ''}</div></section>
      <section class="p-cartao p-hoje ${p && p.entrada && !p.saida ? 'dentro' : ''}"><small>Hoje, ${esc(diaPt(h))}</small>
        <strong>${!p || !p.entrada ? 'Ainda não entrou na escola' : !p.saida ? 'Está na escola' : 'Já saiu da escola'}</strong>
        <div class="p-linhas"><div><span>Entrada</span><b>${esc(p && p.entrada || '—')}</b></div><div><span>Saída</span><b>${esc(p && p.saida || '—')}</b></div></div></section>
      <div class="p-grelha"><button class="p-cartao p-kpi" onclick="P.ir('carteira')"><small>Saldo do cartão</small><strong class="${s <= 0 ? 'neg' : ''}">${this.money(s)}</strong></button>
        <button class="p-cartao p-kpi ${atr.length ? 'alerta' : ''}" onclick="P.ir('propinas')"><small>${atr.length ? 'Em atraso' : 'Por pagar'}</small><strong>${this.money((atr.length ? atr : pend).reduce((t, x) => t + this.devido(x), 0))}</strong></button></div>
      <button class="p-cartao p-link" onclick="P.ir('ficha')"><span>📋</span><div><b>Ficha de ${esc(c.nome.split(' ')[0])}</b><small>Saúde, autorizados a recolher e seguro</small></div><span>›</span></button>
      ${ementa.length ? `<section class="p-cartao"><h3>🍽️ Ementa de hoje</h3>${ementa.map(e => `<div class="p-item"><div><small>${esc(e.refeicao)}</small><b>${esc(e.prato)}</b></div></div>`).join('')}</section>` : ''}
      ${ev.length ? `<section class="p-cartao"><h3>🎉 Próximos eventos</h3>${ev.map(e => `<div class="p-item" onclick="P.ir('eventos')"><div><b>${esc(e.titulo)}</b><small>${esc(diaPt(e.data))}${e.horaInicio ? ' · ' + esc(e.horaInicio) : ''}</small></div>${e.valor ? `<span>${this.money(e.valor)}</span>` : ''}</div>`).join('')}</section>` : ''}
      <section class="p-cartao"><h3>🕘 Entradas e saídas</h3>${hist.length ? hist.map(x => `<div class="p-item"><div><b>${esc(dataPt(x.data))}</b><small>${esc(diaPt(x.data).split(',')[0])}</small></div><span>${esc(x.entrada || '—')} → ${esc(x.saida || '—')}</span></div>`).join('') : '<p class="p-suave">Sem registos.</p>'}</section>`;
  },
  triNotas: 0,
  ecra_notas(c) {
    const a = this.d.academico;
    if (!a || !a.disciplinas) return '<section class="p-cartao"><p class="p-suave">As notas ainda não estão disponíveis. Peça uma atualização à escola.</p></section>';
    const t = (a.turmas || []).find(x => x.nome === c.turma), classe = t ? t.classe : '', escN = Notas.escala(classe, a.escalas);
    const ds = a.disciplinas.filter(d => !d.classes.length || d.classes.includes(classe)).sort((x, y) => (x.ordem || 0) - (y.ordem || 0));
    const tri = this.triNotas || Number(a.trimestre) || 1, fmt = v => v == null ? '—' : String(v).replace('.', ','), cl = v => v == null ? '' : Notas.positiva(v, escN) ? 'pos' : 'neg';
    const linhas = ds.map(d => ({ d, r: Notas.trimestre(a.provas, a.notas, c.id, d.id, c.turma, tri, a.anoLetivo), f: Notas.final(a.provas, a.notas, c.id, d.id, c.turma, a.anoLetivo) })).filter(x => x.r.mt != null || x.f.mf != null || a.provas.some(p => p.disciplinaId === x.d.id && p.turma === c.turma));
    const h = hoje(), prox = a.provas.filter(p => p.turma === c.turma && p.data >= h).sort((x, y) => x.data.localeCompare(y.data)).slice(0, 6);
    const nome = id => (a.disciplinas.find(d => d.id === id) || {}).nome || '';
    const recentes = a.notas.filter(n => n.criancaId === c.id).map(n => ({ n, p: a.provas.find(p => p.id === n.provaId) })).filter(x => x.p).sort((x, y) => y.p.data.localeCompare(x.p.data)).slice(0, 8);
    return `<section class="p-cartao"><h3>📝 Próximas provas</h3>${prox.length ? prox.map(p => `<div class="p-item"><div><b>${esc(nome(p.disciplinaId))}</b><small>${esc(p.titulo || p.tipo)}</small></div><span class="p-tag azul">${esc(dataPt(p.data))}</span></div>`).join('') : '<p class="p-suave">Nenhuma prova marcada.</p>'}</section>
      <section class="p-cartao"><h3>📘 Notas — ${esc(c.turma || '')} · ${esc(a.anoLetivo || '')}</h3>
        <div class="p-abas-tri">${[1, 2, 3].map(i => `<button class="p-btn ${i === tri ? 'prim' : ''}" onclick="P.triNotas=${i};P.render()">${i}.º trim.</button>`).join('')}</div>
        ${linhas.length ? `<table class="p-tabela"><thead><tr><th>Disciplina</th><th>MAC</th><th>NPP</th><th>NPT</th><th>Média</th></tr></thead><tbody>${linhas.map(x => `<tr><td>${esc(x.d.nome)}</td><td class="${cl(x.r.mac)}">${fmt(x.r.mac)}</td><td class="${cl(x.r.npp)}">${fmt(x.r.npp)}</td><td class="${cl(x.r.npt)}">${fmt(x.r.npt)}</td><td><b class="${cl(x.r.mt)}">${fmt(x.r.mt)}</b></td></tr>`).join('')}</tbody></table>
        <p class="p-suave">Escala 0–${escN} · positiva a partir de ${escN / 2}. MAC = avaliação contínua, NPP = prova do professor, NPT = prova trimestral.</p>` : '<p class="p-suave">Ainda não há notas lançadas.</p>'}</section>
      <section class="p-cartao"><h3>🗓️ Ano letivo</h3>${linhas.length ? `<table class="p-tabela"><thead><tr><th>Disciplina</th><th>1.º</th><th>2.º</th><th>3.º</th><th>Final</th></tr></thead><tbody>${linhas.map(x => `<tr><td>${esc(x.d.nome)}</td><td class="${cl(x.f.t1)}">${fmt(x.f.t1)}</td><td class="${cl(x.f.t2)}">${fmt(x.f.t2)}</td><td class="${cl(x.f.t3)}">${fmt(x.f.t3)}</td><td><b class="${cl(x.f.mf)}">${fmt(x.f.mf)}</b></td></tr>`).join('')}</tbody></table>` : '<p class="p-suave">Sem notas.</p>'}</section>
      <section class="p-cartao"><h3>Últimas notas</h3>${recentes.length ? recentes.map(x => `<div class="p-item"><div><b>${esc(nome(x.p.disciplinaId))}</b><small>${esc(x.p.titulo || x.p.tipo)} · ${esc(dataPt(x.p.data))}</small></div><b class="${cl(Number(x.n.valor))}">${fmt(x.n.valor)}</b></div>`).join('') : '<p class="p-suave">Sem notas.</p>'}</section>`;
  },
  ecra_propinas(c) {
    const h = hoje(), pend = this.d.cobrancas.filter(x => x.criancaId === c.id && !x.pago).sort((a, b) => a.vencimento.localeCompare(b.vencimento));
    const fats = this.d.faturas.filter(f => f.criancaId === c.id && !f.anulada), e = this.d.escola;
    return `<section class="p-cartao"><h3>Por pagar</h3>${pend.length ? pend.map(x => { const [t, cor] = this.estadoCob(x); return `<div class="p-item"><div><b>${esc(x.descricao)}</b><small>Vence ${esc(dataPt(x.vencimento))}</small></div><div class="p-dir"><span>${this.money(this.devido(x))}</span>${this.multaDe(x) ? `<small class="p-multa">inclui multa de ${this.money(this.multaDe(x))}</small>` : ''}<span class="p-tag ${cor}">${t}${t === 'Em atraso' ? ' · ' + Util.diffDias(x.vencimento, h) + ' dias' : ''}</span></div></div>`; }).join('')
        + `<div class="p-total">Total <b>${this.money(pend.reduce((s, x) => s + this.devido(x), 0))}</b></div>${pend.some(x => !this.multaDe(x) && x.tipo === 'Propina' && h <= x.vencimento) ? '<p class="p-suave">Pague até à data de vencimento para evitar multa por atraso.</p>' : ''}` : '<p class="p-ok">✔ Está tudo pago. Obrigado!</p>'}</section>
      <section class="p-cartao"><h3>Como pagar</h3><p>Na tesouraria da escola${e.iban ? `, ou por transferência para o IBAN <b class="p-iban">${esc(e.iban)}</b> indicando o nome do aluno` : ''}. Depois do pagamento recebe a fatura-recibo.</p>
        ${e.whatsapp ? `<a class="p-btn" href="https://wa.me/${esc(String(e.indicativo || '244') + String(e.whatsapp).replace(/\D/g, '').slice(-9))}" target="_blank" rel="noopener">Falar com a escola no WhatsApp</a>` : ''}</section>
      <section class="p-cartao"><h3>Pagamentos feitos</h3>${fats.length ? fats.map(f => `<div class="p-item"><div><b>${esc(f.numero)}</b><small>${esc(dataPt(f.data))} · ${esc(f.metodo)}</small><small>${esc(f.itens.map(i => i.descricao).join(', '))}</small></div><span>${this.money(f.total)}</span></div>`).join('') : '<p class="p-suave">Ainda sem pagamentos.</p>'}</section>`;
  },
  ecra_carteira(c) {
    const s = this.saldo(c.id), pr = this.prefs(c.id), movs = this.d.movimentos.filter(m => m.criancaId === c.id).slice(0, 60);
    const gastoHoje = -movs.filter(m => m.tipo === 'Compra' && m.data === hoje()).reduce((t, m) => t + Number(m.valor), 0), e = this.d.escola;
    return `<section class="p-cartao p-saldo"><small>Saldo do cartão de ${esc(c.nome.split(' ')[0])}</small><strong class="${s <= 0 ? 'neg' : ''}">${this.money(s)}</strong><small>Gasto hoje: ${this.money(gastoHoje)}${pr.limiteDiario ? ' de ' + this.money(pr.limiteDiario) : ''}</small></section>
      ${s <= 0 ? '<div class="p-aviso">O saldo terminou. Carregue para que possa comprar na escola.</div>' : ''}
      <section class="p-cartao"><h3>Carregar saldo</h3><p>Pague na tesouraria${e.iban ? ` ou transfira para o IBAN <b class="p-iban">${esc(e.iban)}</b>` : ''} indicando o cartão <b>${esc(c.cartao || '—')}</b>. O saldo aparece aqui depois de a escola registar o pagamento.</p></section>
      <section class="p-cartao"><h3>Limite por dia</h3><form id="f-limite" class="p-form-linha"><input name="limite" type="number" inputmode="numeric" min="0" step="50" value="${pr.limiteDiario || ''}" placeholder="Sem limite"><button class="p-btn prim" type="submit">Guardar</button></form><p class="p-suave">O máximo que pode gastar por dia. Vazio ou 0 = sem limite.</p></section>
      <section class="p-cartao"><h3>Movimentos</h3>${movs.length ? movs.map(m => `<div class="p-item"><div><b>${esc(m.tipo === 'Compra' ? m.descricao : m.tipo)}</b><small>${esc(dataPt(m.data))} ${esc(m.hora || '')}${m.tipo !== 'Compra' && m.descricao ? ' · ' + esc(m.descricao) : ''}</small></div><span class="${m.valor < 0 ? 'neg' : 'pos'}">${m.valor > 0 ? '+' : ''}${this.money(m.valor)}</span></div>`).join('') : '<p class="p-suave">Sem movimentos.</p>'}</section>`;
  },
  ecra_cantina(c) {
    const pr = this.prefs(c.id), h = hoje(), dias = [...new Set(this.d.ementa.filter(e => e.data >= h).map(e => e.data))].slice(0, 7);
    const alergiaTxt = (c.saude || {}).alergias || c.alergias || '';
    const alg = item => Alergias.conflito(alergiaTxt, item);
    const tog = (id, nome, item) => { const a = item ? alg(item) : []; if (a.length) return `<span class="p-tag vermelho p-alg">⚠ Alergia: ${esc(a.join(', '))}<br>A escola não vende</span>`; const b = pr.bloqueados.includes(id); return `<button class="p-tog ${b ? 'bloq' : ''}" onclick="P.bloquear('${esc(id)}',${!b})" aria-label="${b ? 'Desbloquear' : 'Bloquear'} ${esc(nome)}">${b ? '⛔ Bloqueado' : '✔ Pode comprar'}</button>`; };
    const cats = {}; this.d.produtos.forEach(p => (cats[p.categoria || 'Outros'] = cats[p.categoria || 'Outros'] || []).push(p));
    return `<section class="p-cartao"><p class="p-suave">Bloqueie o que ${esc(c.nome.split(' ')[0])} não pode comprar ou comer. A escola recusa a venda e recebe um aviso aqui.${alergiaTxt ? ` Por causa da alergia registada (<b>${esc(alergiaTxt)}</b>), o que a contém é recusado automaticamente.` : ''}</p></section>
      <section class="p-cartao"><h3>🍽️ Ementa</h3>${dias.length ? dias.map(d => `<h4 class="p-dia">${esc(diaPt(d))}${d === h ? ' · hoje' : ''}</h4>${this.d.ementa.filter(e => e.data === d).map(e => `<div class="p-item ${pr.bloqueados.includes(e.id) ? 'p-bloq' : ''}"><div><small>${esc(e.refeicao)}</small><b>${esc(e.prato)}</b>${e.descricao ? `<small>${esc(e.descricao)}</small>` : ''}<small>${e.preco ? this.money(e.preco) : 'Incluído'}</small></div>${e.preco ? tog(e.id, e.prato, e) : (alg(e).length ? tog(e.id, e.prato, e) : '')}</div>`).join('')}`).join('') : '<p class="p-suave">A escola ainda não publicou a ementa.</p>'}</section>
      <section class="p-cartao"><h3>🧃 Produtos à venda</h3>${Object.keys(cats).length ? Object.entries(cats).map(([k, l]) => `<h4 class="p-dia">${esc(k)}</h4>${l.map(p => `<div class="p-item ${pr.bloqueados.includes(p.id) ? 'p-bloq' : ''}"><div><b>${esc(p.nome)}</b><small>${this.money(p.precoVenda)}${p.disponivel ? '' : ' · esgotado'}</small></div>${tog(p.id, p.nome, p)}</div>`).join('')}`).join('') : '<p class="p-suave">Não há produtos à venda.</p>'}</section>`;
  },
  ecra_eventos(c) {
    const h = hoje(), evs = this.d.eventos.filter(e => !e.turmas || !e.turmas.length || e.turmas.includes(c.turma));
    const prox = evs.filter(e => e.data >= h), pass = evs.filter(e => e.data < h).reverse().slice(0, 5);
    const card = e => {
      const r = this.d.respostas.find(x => x.eventoId === e.id && x.criancaId === c.id), cob = this.d.cobrancas.find(x => x.eventoId === e.id && x.criancaId === c.id);
      const futuro = e.data >= h;
      return `<section class="p-cartao p-evento"><div class="p-ev-data"><b>${new Date(e.data + 'T00:00:00').getDate()}</b><small>${MESES[Number(e.data.slice(5, 7)) - 1].slice(0, 3)}</small></div><div class="p-ev-corpo">
        <small>${esc(e.tipo || '')}</small><h3>${esc(e.titulo)}</h3><p>🕘 ${esc(diaPt(e.data))}${e.horaInicio ? ', ' + esc(e.horaInicio) + (e.horaFim ? '–' + esc(e.horaFim) : '') : ''}${e.local ? '<br>📍 ' + esc(e.local) : ''}</p>
        ${e.descricao ? `<p>${esc(e.descricao)}</p>` : ''}
        ${e.valor ? `<p>💰 <b>${this.money(e.valor)}</b>${e.prazo ? ' · pagar até ' + esc(dataPt(e.prazo)) : ''} ${cob ? `<span class="p-tag ${this.estadoCob(cob)[1]}">${this.estadoCob(cob)[0]}</span>` : ''}</p>` : '<p>Gratuito</p>'}
        ${futuro ? `<div class="p-resp"><button class="p-btn ${r && r.resposta === 'Vai' ? 'prim' : ''}" onclick="P.responder('${esc(e.id)}','Vai')">✔ Vai participar</button><button class="p-btn ${r && r.resposta === 'Não vai' ? 'prim' : ''}" onclick="P.responder('${esc(e.id)}','Não vai')">Não vai</button></div>` : ''}</div></section>`;
    };
    return (prox.length ? prox.map(card).join('') : '<section class="p-cartao"><p class="p-suave">Não há eventos marcados.</p></section>') + (pass.length ? '<h4 class="p-dia">Eventos passados</h4>' + pass.map(card).join('') : '');
  },
  ecra_alertas(c) {
    const l = this.d.notificacoes.filter(n => n.criancaId === c.id);
    const ic = { alergia: '⚠️', entrada: '🟢', saida: '🔵', compra: '🛒', carregamento: '💳', saldo_baixo: '⚠️', saldo_esgotado: '🔴', saldo_insuficiente: '🔴', produto_bloqueado: '⛔', limite_diario: '⚠️', evento: '🎉', aviso: '📣', pagamento: '✅', propina: '💰' };
    return `<section class="p-cartao">${l.length ? l.map(n => `<div class="p-alerta ${n.lida ? '' : 'nova'}"><span>${ic[n.tipo] || '🔔'}</span><div><b>${esc(n.titulo)}</b><p>${esc(n.mensagem)}</p><small>${esc(dataPt(n.data))} ${esc(n.hora || '')}</small></div></div>`).join('') : '<p class="p-suave">Sem alertas.</p>'}</section>`;
  },
  ecra_ficha(c) {
    const pedidos = (this.d.pedidos || []).filter(p => p.criancaId === c.id);
    const pend = t => pedidos.find(p => p.tipo === t && p.estado === 'Pendente');
    // enquanto a escola não aplica, mostra o que o pai enviou
    const s = Object.assign({}, c.saude || {}, (pend('saude') || {}).dados || {}), g = Object.assign({}, c.seguro || {}, (pend('seguro') || {}).dados || {});
    const ultimo = t => pedidos.find(p => p.tipo === t && p.estado !== 'Pendente');
    const estado = t => {
      const p = pend(t), u = ultimo(t);
      if (p) return `<p class="p-pend">⏳ Alteração enviada em ${esc(dataPt(p.data))} ${esc(p.hora || '')}${t === 'autorizados' ? ' — a aguardar confirmação da secretaria' : ' — será aplicada em breve'}.</p>`;
      if (u && u.estado === 'Recusado') return `<p class="p-aviso">A escola não aceitou a última alteração${u.motivo ? ': ' + esc(u.motivo) : ''}.</p>`;
      return '';
    };
    const v = (k, o) => esc(o[k] || '');
    const pa = pend('autorizados');
    if (!this.autRows) {
      const txt = pa ? (pa.dados && pa.dados.autorizados) || '' : c.autorizados || '';
      this.autRows = String(txt).split('\n').map(l => l.trim()).filter(Boolean).map(l => {
        const m = l.match(/^(.*?)\s*(?:\((.*?)\))?\s*(?:[—-]\s*([^—]*?))?\s*(?:—\s*BI\s*(.*))?$/) || [];
        return { nome: (m[1] || l).trim(), parentesco: (m[2] || '').trim(), telefone: (m[3] || '').trim(), bi: (m[4] || '').trim() };
      });
      if (!this.autRows.length) this.autRows.push({ nome: '', parentesco: '', telefone: '', bi: '' });
    }
    const SANGUE = ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
    return `<button class="p-voltar" onclick="P.autRows=null;P.ir('inicio')">‹ Voltar</button>
      <section class="p-cartao"><h3>📋 Ficha de ${esc(c.nome)}</h3><p class="p-suave">Mantenha estes dados atualizados. A escola usa-os em caso de urgência e à saída.</p></section>
      <form class="p-cartao p-form" id="f-ficha-foto" data-tipo="foto"><h3>📷 Foto</h3>${estado('foto')}
        <div class="p-foto-linha"><div id="p-foto-previa">${avatar(this.novaFoto ? { ...c, foto: this.novaFoto } : c)}</div>
        <label class="p-btn">Escolher foto<input type="file" accept="image/*" id="p-foto-ficheiro" hidden></label></div>
        <p class="p-suave">Use uma foto recente, de frente. Aparece no cartão e ajuda a escola a identificar ${esc(c.nome.split(' ')[0])}.</p>
        <button class="p-btn prim" type="submit">Enviar foto</button></form>
      <form class="p-cartao p-form" id="f-ficha-site" data-tipo="site"><h3>🌐 Publicação no site</h3>${estado('site')}
        <p class="p-suave">Autoriza que o nome (primeiro nome e inicial) e fotos de ${esc(c.nome.split(' ')[0])} apareçam no site da escola, por exemplo no quadro de honra ou na galeria?</p>
        <label class="p-check"><input type="radio" name="site" value="sim" ${c.autorizaSite === true ? 'checked' : ''}> Sim, autorizo</label>
        <label class="p-check"><input type="radio" name="site" value="nao" ${c.autorizaSite === false ? 'checked' : ''}> Não autorizo</label>
        <button class="p-btn prim" type="submit">Guardar escolha</button></form>
      <form class="p-cartao p-form" id="f-ficha-saude" data-tipo="saude"><h3>❤️ Saúde</h3>${estado('saude')}
        <label>Tipo sanguíneo<select name="tipoSanguineo">${SANGUE.map(x => `<option ${x === (s.tipoSanguineo || '') ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
        <label>Alergias<input name="alergias" value="${v('alergias', s)}" placeholder="Ex.: amendoim, lactose, penicilina"></label>
        <label>Medicação regular<input name="medicacao" value="${v('medicacao', s)}"></label>
        <label>Doenças ou condições<input name="doencas" value="${v('doencas', s)}" placeholder="Ex.: asma"></label>
        <label>Hospital / médico de referência<input name="hospital" value="${v('hospital', s)}"></label>
        <label>Contacto de emergência<input name="contactoEmergencia" type="tel" value="${v('contactoEmergencia', s)}"></label>
        <label class="p-check"><input type="checkbox" name="vacinas" ${s.vacinas ? 'checked' : ''}> Vacinas em dia</label>
        <button class="p-btn prim" type="submit">Enviar dados de saúde</button></form>
      <form class="p-cartao p-form" id="f-ficha-aut" data-tipo="autorizados"><h3>🧑‍🤝‍🧑 Autorizados a recolher</h3>${estado('autorizados')}
        <p class="p-suave">Pessoas que podem ir buscar ${esc(c.nome.split(' ')[0])}, além dos encarregados. Por segurança, a secretaria confirma antes de passar a valer.</p>
        ${this.autRows.map((r, i) => `<div class="p-aut"><input data-k="nome" value="${esc(r.nome)}" placeholder="Nome completo"><div class="p-aut-l"><input data-k="parentesco" value="${esc(r.parentesco)}" placeholder="Parentesco"><input data-k="telefone" type="tel" value="${esc(r.telefone)}" placeholder="Telefone"></div><input data-k="bi" value="${esc(r.bi)}" placeholder="Nº do BI (opcional)"><button type="button" class="p-rem" onclick="P.remAutorizado(${i})">Remover</button></div>`).join('')}
        <button type="button" class="p-btn" onclick="P.addAutorizado()">+ Adicionar pessoa</button>
        <button class="p-btn prim" type="submit">Enviar para confirmação</button></form>
      <form class="p-cartao p-form" id="f-ficha-seguro" data-tipo="seguro"><h3>🛡️ Seguro</h3>${estado('seguro')}
        <label class="p-check"><input type="checkbox" name="tem" ${g.tem ? 'checked' : ''}> ${esc(c.nome.split(' ')[0])} tem seguro</label>
        <label>Seguradora<input name="seguradora" value="${v('seguradora', g)}"></label>
        <label>Nº da apólice<input name="apolice" value="${v('apolice', g)}"></label>
        <label>Cobertura<input name="cobertura" value="${v('cobertura', g)}" placeholder="Ex.: acidentes pessoais, assistência médica"></label>
        <label>Válido até<input name="validade" type="date" value="${v('validade', g)}"></label>
        <label>Contacto da seguradora<input name="contacto" type="tel" value="${v('contacto', g)}"></label>
        <button class="p-btn prim" type="submit">Enviar dados do seguro</button></form>`;
  },
  ecra_conta() {
    const perm = 'Notification' in window ? Notification.permission : 'indisponivel';
    return `<section class="p-cartao"><h3>${esc(this.d.encarregado.nome)}</h3><p class="p-suave">Telefone ${esc(this.d.encarregado.telefone)}</p></section>
      <section class="p-cartao"><h3>Notificações</h3><p class="p-suave">Com a app aberta, o telemóvel avisa quando chega um alerta novo (entrada, saída, saldo, compras bloqueadas).</p>
        ${perm === 'granted' ? '<p class="p-ok">✔ Ativadas</p>' : perm === 'indisponivel' ? '<p class="p-suave">Não disponível neste telemóvel.</p>' : `<button class="p-btn prim" onclick="P.pedirNotificacoes()">Ativar notificações</button>`}</section>
      <section class="p-cartao"><h3>Mudar PIN</h3><form id="f-pin" class="p-form"><input name="atual" type="password" inputmode="numeric" placeholder="PIN atual" required><input name="novo" type="password" inputmode="numeric" placeholder="Novo PIN (6 números)" pattern="\\d{6}" required><button class="p-btn prim" type="submit">Mudar PIN</button></form></section>
      <section class="p-cartao"><h3>${esc(this.d.escola.nome || '')}</h3><p class="p-suave">${esc(this.d.escola.morada || '')}<br>${esc(this.d.escola.telefone || '')}</p></section>
      <button class="p-btn perigo" onclick="P.sair()">Sair</button>`;
  }
};

// formulários das abas (delegação)
document.addEventListener('change', async e => {
  if (e.target.id !== 'p-foto-ficheiro') return;
  try { P.novaFoto = await reduzirFoto(e.target.files[0]); document.getElementById('p-foto-previa').innerHTML = `<img class="p-avatar" src="${P.novaFoto}" alt="">`; }
  catch (x) { P.toast(x.message, true); }
});
document.addEventListener('submit', e => {
  if (e.target.id === 'f-limite') { e.preventDefault(); P.guardarLimite(e.target); }
  if (e.target.id === 'f-pin') { e.preventDefault(); P.mudarPin(e.target); }
  if (e.target.id && e.target.id.startsWith('f-ficha')) { e.preventDefault(); P.enviarFicha(e.target); }
});
document.addEventListener('DOMContentLoaded', () => P.iniciar());
