/* =========================================================
   LIGAÇÃO ONLINE (Supabase)
   Sincroniza os dados entre todos os computadores do colégio e
   deixa a app dos pais ler os dados dos seus filhos.

   - Cada registo (aluno, fatura, produto…) é uma linha na tabela "registos".
   - Ao guardar, só os registos alterados são enviados.
   - De 15 em 15 segundos recebe o que os outros computadores e os pais mudaram.
   - Os dados de ligação ficam só neste aparelho (não vão para a nuvem).
   ========================================================= */

const Nuvem = {
  KEY: 'colegio_smg_nuvem',
  cfg: null,
  meta: null,        // { hashes: {"colecao/id": "hash"}, ultimo: "ISO" }
  aCorrer: false,
  temporizador: null,
  intervalo: null,
  estado: 'desligada', // desligada | ok | a-sincronizar | erro
  erro: '',
  ultimaSync: '',

  carregar() {
    try { this.cfg = JSON.parse(localStorage.getItem(this.KEY) || 'null'); } catch (e) { this.cfg = null; }
    try { this.meta = JSON.parse(localStorage.getItem(this.KEY + '_meta') || 'null'); } catch (e) { this.meta = null; }
    if (!this.meta) this.meta = { hashes: {}, ultimo: '1970-01-01T00:00:00Z' };
  },
  guardarCfg() { try { localStorage.setItem(this.KEY, JSON.stringify(this.cfg)); } catch (e) { } },
  guardarMeta() { try { localStorage.setItem(this.KEY + '_meta', JSON.stringify(this.meta)); } catch (e) { } },
  ativa() { return !!(this.cfg && this.cfg.ativa && this.cfg.url && this.cfg.chave && this.cfg.refresh); },
  codigoPais() {
    if (!this.cfg || !this.cfg.url || !this.cfg.chave) return '';
    return btoa(JSON.stringify({ u: this.cfg.url, k: this.cfg.chave })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  },

  /* ---------- Pedidos HTTP ---------- */
  async pedido(metodo, caminho, corpo, extra = {}, semToken) {
    const h = { apikey: this.cfg.chave, 'Content-Type': 'application/json', ...extra };
    h.Authorization = 'Bearer ' + (semToken ? this.cfg.chave : await this.token());
    const r = await fetch(this.cfg.url.replace(/\/+$/, '') + caminho, { method: metodo, headers: h, body: corpo == null ? undefined : JSON.stringify(corpo) });
    const txt = await r.text(); let j = null; try { j = txt ? JSON.parse(txt) : null; } catch (e) { }
    if (!r.ok) throw new Error((j && (j.error_description || j.msg || j.message || j.error)) || ('Erro ' + r.status));
    return j;
  },
  async token() {
    if (this.cfg.acesso && this.cfg.expira > Date.now() + 60000) return this.cfg.acesso;
    const j = await this.pedido('POST', '/auth/v1/token?grant_type=refresh_token', { refresh_token: this.cfg.refresh }, {}, true);
    Object.assign(this.cfg, { acesso: j.access_token, refresh: j.refresh_token, expira: Date.now() + j.expires_in * 1000 }); this.guardarCfg();
    return j.access_token;
  },

  /* ---------- Ligar / desligar ---------- */
  async ligar(url, chave, email, senha, modo) {
    url = url.trim().replace(/\/+$/, ''); chave = chave.trim();
    this.cfg = { url, chave, email, ativa: false };
    const j = await this.pedido('POST', '/auth/v1/token?grant_type=password', { email, password: senha }, {}, true);
    Object.assign(this.cfg, { acesso: j.access_token, refresh: j.refresh_token, expira: Date.now() + j.expires_in * 1000 });
    // confirma que esta conta tem acesso aos dados da escola
    await this.pedido('GET', '/rest/v1/registos?select=id&limit=1');
    const ok = await this.pedido('POST', '/rest/v1/rpc/e_escola', {});
    if (ok !== true) throw new Error('Esta conta não está autorizada. Confirme o e-mail na lista "contas_escola" do script SQL.');
    this.meta = { hashes: {}, ultimo: '1970-01-01T00:00:00Z' };
    if (modo === 'receber') {
      const users = DB.data.users, cfgLocal = DB.data.config;
      DB.data = { users: [], config: {} }; DB.normalizar();
      await this.receber(true);
      if (!DB.list('users').length) { DB.data.users = users; DB.data.config = Object.assign(cfgLocal, DB.data.config); }
      this.meta.hashes = this.hashesLocais();
    }
    this.cfg.ativa = true; this.guardarCfg(); this.guardarMeta();
    DB.save(true);
    await this.sincronizar();
    this.iniciar();
  },
  desligar() {
    clearInterval(this.intervalo); this.intervalo = null;
    this.cfg = null; this.meta = { hashes: {}, ultimo: '1970-01-01T00:00:00Z' };
    try { localStorage.removeItem(this.KEY); localStorage.removeItem(this.KEY + '_meta'); } catch (e) { }
    this.estado = 'desligada';
  },
  iniciar() {
    this.carregar();
    if (!this.ativa()) { this.estado = 'desligada'; return; }
    if (!this.intervalo) {
      this.intervalo = setInterval(() => this.sincronizar(), 15000);
      window.addEventListener('focus', () => this.sincronizar());
      window.addEventListener('online', () => this.sincronizar());
    }
    this.sincronizar();
  },
  // chamado a cada DB.save(): envia passados 1,5 s (junta várias alterações seguidas)
  agendar() {
    if (!this.ativa()) return;
    clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => this.sincronizar(), 1500);
  },

  /* ---------- Sincronização ---------- */
  hash(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36) + '.' + s.length; },
  registosLocais() {
    const m = { 'config/config': DB.data.config };
    DB.COLECOES.forEach(c => DB.list(c).forEach(r => { if (r && r.id) m[c + '/' + r.id] = r; }));
    return m;
  },
  hashesLocais() { const h = {}; Object.entries(this.registosLocais()).forEach(([k, v]) => h[k] = this.hash(JSON.stringify(v))); return h; },

  async sincronizar() {
    if (!this.ativa() || this.aCorrer) return;
    if (!navigator.onLine) { this.estado = 'erro'; this.erro = 'Sem internet'; this.mostrarEstado(); return; }
    this.aCorrer = true; this.estado = 'a-sincronizar'; this.mostrarEstado();
    try {
      await this.enviar();
      let mudou = await this.receber();
      if (typeof PaisEscola !== 'undefined' && PaisEscola.processarPedidos()) { DB.save(); mudou = true; }
      this.estado = 'ok'; this.erro = ''; this.ultimaSync = Util.agora();
      if (mudou) App.atualizarSeLivre();
    } catch (e) {
      this.estado = 'erro'; this.erro = e.message || String(e);
    } finally { this.aCorrer = false; this.mostrarEstado(); }
  },
  async enviar() {
    if (typeof PaisEscola !== 'undefined' && PaisEscola.sincronizarAcessos()) DB.save(true);
    const locais = this.registosLocais(), envio = [], novos = {};
    Object.entries(locais).forEach(([k, v]) => {
      const h = this.hash(JSON.stringify(v)); novos[k] = h;
      if (this.meta.hashes[k] !== h) { const [colecao, ...id] = k.split('/'); envio.push({ colecao, id: id.join('/'), dados: v, apagado: false }); }
    });
    Object.keys(this.meta.hashes).forEach(k => { if (!(k in locais)) { const [colecao, ...id] = k.split('/'); envio.push({ colecao, id: id.join('/'), dados: {}, apagado: true }); } });
    for (let i = 0; i < envio.length; i += 400) {
      await this.pedido('POST', '/rest/v1/registos?on_conflict=colecao,id', envio.slice(i, i + 400), { Prefer: 'resolution=merge-duplicates,return=minimal' });
    }
    if (envio.length) { this.meta.hashes = novos; this.guardarMeta(); }
  },
  async receber(tudo) {
    let mudou = false;
    for (let volta = 0; volta < 50; volta++) {
      const l = await this.pedido('GET', `/rest/v1/registos?select=colecao,id,dados,apagado,atualizado_em&atualizado_em=gt.${encodeURIComponent(this.meta.ultimo)}&order=atualizado_em.asc&limit=1000`);
      if (!l || !l.length) break;
      l.forEach(r => {
        const k = r.colecao + '/' + r.id;
        if (r.colecao === 'config') { if (!r.apagado) DB.data.config = Object.assign(DB.configPadrao(), r.dados); }
        else if (DB.COLECOES.includes(r.colecao)) {
          const col = DB.data[r.colecao], i = col.findIndex(x => x.id === r.id);
          if (r.apagado) { if (i >= 0) col.splice(i, 1); }
          else if (i >= 0) col[i] = r.dados; else col.push(r.dados);
        } else return;
        if (r.apagado) delete this.meta.hashes[k]; else this.meta.hashes[k] = this.hash(JSON.stringify(r.colecao === 'config' ? DB.data.config : r.dados));
        mudou = true;
      });
      this.meta.ultimo = l[l.length - 1].atualizado_em;
      if (l.length < 1000) break;
    }
    if (mudou) { DB.normalizar(); DB.save(true); this.guardarMeta(); }
    return mudou || !!tudo;
  },

  mostrarEstado() {
    const el = document.getElementById('estado-nuvem'); if (!el) return;
    const t = { ok: ['☁ Sincronizado ' + this.ultimaSync, 'verde'], 'a-sincronizar': ['☁ A sincronizar…', 'azul'], erro: ['⚠ Sem ligação', 'vermelho'], desligada: ['', ''] }[this.estado];
    el.innerHTML = t[0] ? `<span class="badge ${t[1]}" title="${UI.esc(this.erro)}">${t[0]}</span>` : '';
  },

  /* ---------- Página nas Configurações ---------- */
  htmlConfig() {
    const c = this.cfg || {};
    if (this.ativa()) {
      return `<section class="cartao" id="nuvem"><h3>☁ Ligação online ${UI.badge('Ligada', 'verde')}</h3>
        <p>Projeto: <code>${UI.esc(c.url)}</code><br>Conta: <strong>${UI.esc(c.email)}</strong><br>Estado: ${UI.esc({ ok: 'sincronizado às ' + this.ultimaSync, 'a-sincronizar': 'a sincronizar', erro: 'erro — ' + this.erro, desligada: '' }[this.estado])}</p>
        <div class="acoes"><button class="btn prim" onclick="Nuvem.sincronizar().then(()=>App.render())">Sincronizar agora</button><button class="btn perigo" onclick="Admin.desligarNuvem()">Desligar neste aparelho</button></div>
        <p class="nota">Os pais entram na app com este endereço (já leva a ligação): <code>${UI.esc(PaisEscola.linkApp())}</code></p></section>`;
    }
    return `<section class="cartao" id="nuvem"><h3>☁ Ligação online ${UI.badge('Desligada', 'cinza')}</h3>
      <p>Liga todos os computadores do colégio aos mesmos dados e permite que os pais vejam os dados dos filhos na app. Siga primeiro o guia <strong>LIGACAO-ONLINE.md</strong> (criar o projeto gratuito no Supabase e correr o script <code>supabase.sql</code>).</p>
      <form id="form-nuvem"><div class="grade">
        ${UI.campo('Project URL', 'url', c.url || '', { req: true, ph: 'https://xxxxxxxx.supabase.co', largo: true })}
        ${UI.campo('Chave pública (anon / publishable key)', '_chave', '', { req: true, largo: true, ajuda: 'Supabase → Project Settings → API Keys. Escreva-a só aqui, nunca numa conversa.' })}
        ${UI.campo('E-mail da conta do colégio', 'email', c.email || '', { tipo: 'email', req: true })}
        ${UI.campo('Senha da conta do colégio', '_senha', '', { tipo: 'password', req: true, ajuda: 'Não fica guardada.' })}
        ${UI.campo('Este aparelho', 'modo', 'enviar', { tipo: 'select', largo: true, opcoes: [['enviar', 'É o computador principal: enviar os dados deste computador para a nuvem'], ['receber', 'É outro computador/telemóvel: receber os dados que já estão na nuvem (apaga os dados locais)']] })}
      </div><div class="acoes"><button type="submit" class="btn prim">Ligar</button></div></form></section>`;
  }
};
