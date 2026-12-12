/* =========================================================
   Dados que um encarregado pode ver (só os seus filhos).
   Usado pela app dos pais (modo neste aparelho) e pela escola
   para montar as "atualizações por WhatsApp".
   Mesmo conteúdo que a função pais_dados do supabase.sql.
   ========================================================= */
const PaisDados = {
  // pinHash em vigor: o mais recente entre o da escola e o mudado pelo pai
  pinEmVigor(data, tel) {
    const a = (data.acessosPais || []).find(x => x.telefone === tel), p = (data.pinsPais || []).find(x => x.id === tel);
    return p && (p.definidoEm || '') > (a && a.pinDefinidoEm || '') ? p.pinHash : a && a.pinHash;
  },
  // Notas e provas dos filhos (ano letivo atual) para a app dos pais
  academico(L, ids, cfg) {
    const ano = cfg.anoLetivo || '', filhos = L('criancas').filter(c => ids.includes(c.id)), turmas = [...new Set(filhos.map(c => c.turma))];
    const provas = L('provas').filter(p => turmas.includes(p.turma) && (!ano || p.anoLetivo === ano)).map(p => ({ id: p.id, turma: p.turma, disciplinaId: p.disciplinaId, trimestre: p.trimestre, tipo: p.tipo, data: p.data, titulo: p.titulo || '', anoLetivo: p.anoLetivo }));
    const pids = new Set(provas.map(p => p.id));
    return {
      anoLetivo: ano, trimestre: cfg.trimestreAtual || 1, escalas: cfg.escalas || null,
      turmas: L('turmas').filter(t => turmas.includes(t.nome) && (!ano || t.anoLetivo === ano)).map(t => ({ nome: t.nome, classe: t.classe })),
      disciplinas: L('disciplinas').filter(d => d.ativa !== false).map(d => ({ id: d.id, nome: d.nome, classes: d.classes || [], ordem: d.ordem || 0 })),
      provas, notas: L('notasProvas').filter(n => ids.includes(n.criancaId) && pids.has(n.provaId)).map(n => ({ provaId: n.provaId, criancaId: n.criancaId, valor: n.valor }))
    };
  },
  montar(data, tel, compacto) {
    const L = c => data[c] || [], a = L('acessosPais').find(x => x.telefone === tel);
    if (!a || a.ativo === false) return null;
    const ids = a.criancaIds || [], de = c => ids.includes(c.criancaId), cfg = data.config || {}, h = Util.hoje();
    const ord = (l, k) => l.slice().sort((x, y) => String(y[k] || '').localeCompare(String(x[k] || '')));
    const lim = (l, n) => compacto ? l.slice(0, n) : l;
    const prefs = {}; L('preferenciasPais').filter(p => ids.includes(p.id)).forEach(p => prefs[p.id] = p);
    const tira = (o, ...k) => { const r = { ...o }; k.forEach(x => delete r[x]); return r; };
    return {
      encarregado: { nome: a.nome, telefone: tel },
      escola: { nome: cfg.nome, telefone: cfg.telefone, whatsapp: cfg.whatsapp, morada: cfg.morada, moeda: cfg.moeda, iban: cfg.iban, indicativo: cfg.indicativo },
      criancas: L('criancas').filter(c => ids.includes(c.id)).map(c => ({ id: c.id, nome: c.nome, turma: c.turma, dataNasc: c.dataNasc, cartao: c.cartao && c.cartao.codigo, alergias: c.saude && c.saude.alergias, transporte: !!(c.transporte && c.transporte.usa), saude: c.saude || {}, seguro: c.seguro || {}, autorizados: c.autorizados || '', foto: c.foto || '', autorizaSite: c.autorizaSite })),
      pedidos: lim(L('pedidosPerfil').filter(de).sort((x, y) => (y.data + y.hora).localeCompare(x.data + x.hora)), 10).map(p => compacto && p.tipo === 'foto' ? { ...p, dados: {} } : p).slice(0, 30),
      cobrancas: ord(L('cobrancas').filter(c => de(c) && !c.anulada), 'vencimento').map(c => compacto ? tira(c, 'criadoEm', 'faturaId') : c).slice(0, compacto ? 40 : 1e9),
      faturas: lim(ord(L('faturas').filter(de), 'data'), 24).map(f => compacto ? tira(f, 'clienteTelefone', 'clienteNif', 'operador') : f).slice(0, 60),
      movimentos: lim(L('movimentosCarteira').filter(de).sort((x, y) => (y.data + (y.hora || '')).localeCompare(x.data + (x.hora || ''))), 80).map(m => compacto ? tira(m, 'itens', 'operador') : m),
      presencas: lim(ord(L('presencas').filter(de), 'data'), 60).map(p => compacto ? { criancaId: p.criancaId, data: p.data, entrada: p.entrada, saida: p.saida } : p).slice(0, 90),
      notificacoes: lim(L('notificacoes').filter(de).sort((x, y) => (y.data + y.hora).localeCompare(x.data + x.hora)), 60).slice(0, 150),
      preferencias: prefs,
      eventos: L('eventos').filter(e => e.data >= Util.addDias(h, compacto ? -14 : -60)).sort((x, y) => x.data.localeCompare(y.data)).map(e => compacto ? tira(e, 'criadoPor', 'criadoEm', 'gerarCobranca', 'noSite') : e),
      respostas: L('respostasEventos').filter(de),
      ementa: L('ementa').filter(e => e.data >= Util.addDias(h, -1) && e.data <= Util.addDias(h, compacto ? 7 : 14)).map(e => ({ id: e.id, data: e.data, refeicao: e.refeicao, prato: e.prato, descricao: e.descricao, preco: Number(e.preco) || 0, disponivel: e.disponivel !== false, ordem: e.ordem, alergenios: e.alergenios || [] })).sort((x, y) => (x.data + (x.ordem || 0)).localeCompare(y.data + (y.ordem || 0))),
      academico: PaisDados.academico(L, ids, cfg),
      produtos: L('produtos').filter(p => p.venda && Number(p.precoVenda) > 0).map(p => ({ id: p.id, nome: p.nome, categoria: p.categoria, precoVenda: Number(p.precoVenda), descricao: p.descricao || '', alergenios: p.alergenios || [], disponivel: p.controlaStock === false || Number(p.quantidade) > 0 }))
    };
  }
};

/* =========================================================
   PACOTES CIFRADOS (atualizações por WhatsApp, sem servidor)
   Cifra AES-GCM com uma chave derivada do PIN do encarregado:
   quem receber o link sem saber o PIN não consegue ler os dados.
   ========================================================= */
const Pacote = {
  b64(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); },
  unb64(t) { t = String(t).replace(/-/g, '+').replace(/_/g, '/'); while (t.length % 4) t += '='; const s = atob(t), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; },
  async fluxo(bytes, Classe) { const s = new Blob([bytes]).stream().pipeThrough(new Classe('deflate-raw')); return new Uint8Array(await new Response(s).arrayBuffer()); },
  async chave(pinHash, tel) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pinHash), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: new TextEncoder().encode('smg:' + tel), iterations: 100000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  },
  // devolve "z.<base64>" (comprimido) ou "n.<base64>"
  async cifrar(obj, pinHash, tel) {
    let bytes = new TextEncoder().encode(JSON.stringify(obj)), modo = 'n';
    if (typeof CompressionStream !== 'undefined') { try { bytes = await this.fluxo(bytes, CompressionStream); modo = 'z'; } catch (e) { } }
    const iv = crypto.getRandomValues(new Uint8Array(12)), k = await this.chave(pinHash, tel);
    const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, bytes)), u = new Uint8Array(12 + c.length);
    u.set(iv); u.set(c, 12);
    return modo + '.' + this.b64(u);
  },
  async decifrar(texto, pinHash, tel) {
    const [modo, dados] = String(texto).split('.'), u = this.unb64(dados), k = await this.chave(pinHash, tel);
    let bytes;
    try { bytes = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12) }, k, u.subarray(12))); }
    catch (e) { throw new Error('PIN_ERRADO'); }
    if (modo === 'z') bytes = await this.fluxo(bytes, DecompressionStream);
    return JSON.parse(new TextDecoder().decode(bytes));
  }
};
