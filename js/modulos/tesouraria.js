/* =========================================================
   MÓDULO TESOURARIA
   Propinas e transporte (cobranças mensais automáticas), alertas de atraso,
   pagamentos com fatura-recibo automática, faturas e despesas
   ========================================================= */

const Tes = {
  METODOS: ['Numerário', 'Multicaixa / TPA', 'Transferência bancária', 'Depósito bancário', 'Multicaixa Express'],
  TIPOS: ['Propina', 'Transporte', 'Matrícula', 'Uniforme', 'Material escolar', 'Alimentação', 'Atividade extra', 'Outro'],
  CAT_DESPESA: ['Alimentação', 'Salários', 'Renda', 'Água e luz', 'Combustível', 'Manutenção', 'Material', 'Limpeza e higiene', 'Impostos', 'Outros'],
  filtro: { mes: '', estado: '', tipo: '', q: '' },
  filtroFat: { mes: '', q: '' },
  mesDesp: '',

  /* ---------- Regras ---------- */
  estado(c) { if (c.anulada) return 'Anulada'; if (c.pago) return 'Paga'; if (Util.hoje() > c.vencimento) return 'Em atraso'; return 'Pendente'; },
  diasAtraso(c) { return Math.max(0, Util.diffDias(c.vencimento, Util.hoje())); },
  badgeEstado(c) {
    const e = this.estado(c);
    return UI.badge(e === 'Em atraso' ? `Em atraso · ${this.diasAtraso(c)} dias` : e, { Paga: 'verde', 'Em atraso': 'vermelho', Pendente: 'amarelo', Anulada: 'cinza' }[e]);
  },
  emAtraso() { return DB.list('cobrancas').filter(c => this.estado(c) === 'Em atraso'); },
  atrasoPorCrianca() {
    const m = {};
    this.emAtraso().forEach(c => {
      const x = m[c.criancaId] = m[c.criancaId] || { total: 0, n: 0, itens: [], dias: 0 };
      x.total += Number(c.valor); x.n++; x.itens.push(c); x.dias = Math.max(x.dias, this.diasAtraso(c));
    });
    return m;
  },
  vencimento(ym) { const dia = Math.min(28, Math.max(1, Number(DB.data.config.diaVencimento) || 10)); return ym + '-' + Util.pad(dia); },

  // Cria as cobranças do mês (propina + transporte) para cada criança ativa. Não duplica.
  gerarCobrancas(ym, soCriancaId) {
    let n = 0; const cfg = DB.data.config, cobs = DB.data.cobrancas;
    DB.list('criancas').filter(c => c.ativo && (!soCriancaId || c.id === soCriancaId) && (c.dataMatricula || '0000-00').slice(0, 7) <= ym).forEach(c => {
      const existe = tipo => cobs.some(x => x.criancaId === c.id && x.tipo === tipo && x.referencia === ym);
      if (!existe('Propina')) {
        cobs.push({ id: Util.uid(), criancaId: c.id, tipo: 'Propina', referencia: ym, descricao: 'Propina — ' + UI.mes(ym), valor: Number(c.propina) || Number(cfg.propinaPadrao) || 0, vencimento: this.vencimento(ym), pago: false, criadoEm: Util.hoje() });
        n++;
      }
      if (c.transporte && c.transporte.usa) {
        const r = DB.get('rotas', c.transporte.rotaId);
        if (r && !existe('Transporte')) {
          cobs.push({ id: Util.uid(), criancaId: c.id, tipo: 'Transporte', referencia: ym, descricao: `Transporte (${r.nome}) — ${UI.mes(ym)}`, valor: Number(r.valorMensal) || 0, vencimento: this.vencimento(ym), pago: false, criadoEm: Util.hoje() });
          n++;
        }
      }
    });
    if (n) DB.save();
    return n;
  },

  // Regista o pagamento e emite automaticamente a fatura-recibo
  registarPagamento({ criancaId, ids, metodo, referencia, data, obs }) {
    const cfg = DB.data.config, c = DB.get('criancas', criancaId), e = (c && c.encarregado1) || {};
    const cobs = ids.map(id => DB.get('cobrancas', id)).filter(x => x && !x.pago && !x.anulada);
    if (!c || !cobs.length) return null;
    const dt = data || Util.hoje(), ano = dt.slice(0, 4);
    if (String(cfg.anoFatura) !== ano) { cfg.anoFatura = ano; cfg.proxFatura = 1; }
    const numero = `${cfg.serieFatura} ${ano}/${String(cfg.proxFatura).padStart(4, '0')}`;
    cfg.proxFatura = Number(cfg.proxFatura) + 1;
    const f = {
      id: Util.uid(), numero, data: dt, hora: Util.agora(), criancaId, criancaNome: c.nome, turma: c.turma,
      cliente: e.nome || '', clienteTelefone: e.whatsapp || e.telefone || '', clienteNif: e.nif || '',
      itens: cobs.map(x => ({ cobrancaId: x.id, descricao: x.descricao, referencia: x.referencia, valor: Number(x.valor) })),
      total: Util.soma(cobs, 'valor'), metodo, referencia: referencia || '', obs: obs || '',
      operador: (App.user && App.user.nome) || '', anulada: false
    };
    DB.data.faturas.push(f);
    cobs.forEach(x => { x.pago = true; x.faturaId = f.id; x.dataPagamento = dt; });
    DB.save();
    return f;
  },

  // Dados de demonstração: gera meses anteriores e paga a primeira criança
  prepararDemo() {
    const m = Util.mesAtual(), m1 = Util.mesDelta(m, -1), m2 = Util.mesDelta(m, -2);
    [m2, m1, m].forEach(x => this.gerarCobrancas(x));
    const cs = DB.list('criancas');
    const pagar = (c, ym, dia, metodo) => {
      const ids = DB.list('cobrancas').filter(x => x.criancaId === c.id && x.referencia === ym).map(x => x.id);
      this.registarPagamento({ criancaId: c.id, ids, metodo, data: ym + '-' + dia, referencia: '' });
    };
    cs.forEach(c => pagar(c, m2, '08', 'Multicaixa / TPA'));
    if (cs[0]) pagar(cs[0], m1, '05', 'Transferência bancária');
    DB.data.reforcosCaixa.push({ id: Util.uid(), data: m1 + '-01', valor: 150000, origem: 'Fundo inicial', obs: 'Dinheiro para pequenas compras' });
    const mot = DB.list('funcionarios').find(f => f.cargo === 'Motorista'), via = DB.list('viaturas')[0];
    if (mot) DB.data.saidasCaixa.push({ id: Util.uid(), numero: 1, data: Util.addDias(Util.hoje(), -3), valor: 20000, funcionarioId: mot.id, entregueA: mot.nome, telefone: mot.telefone, finalidade: 'Combustível', viaturaId: via ? via.id : '', descricao: 'Gasóleo para a rota da manhã', autorizadoPor: 'Teresa Lopes', estado: 'Por justificar', registadoPor: 'Tesouraria' });
    DB.data.config.proxSaidaCaixa = 2;
    if (cs[0]) DB.data.despesas.push({ id: Util.uid(), data: m1 + '-12', descricao: 'Compra de alimentos do mês', categoria: 'Alimentação', valor: 85000, fornecedor: 'Distribuidora Kero', metodo: 'Transferência bancária' });
    DB.save();
  },

  /* ================= COBRANÇAS E ALERTAS ================= */
  renderCobrancas(el) {
    const f = this.filtro, cfg = DB.data.config, atraso = this.atrasoPorCrianca();
    const totalAtraso = Object.values(atraso).reduce((s, x) => s + x.total, 0);
    const mes = f.mes || Util.mesAtual();
    const doMes = DB.list('cobrancas').filter(c => c.referencia === mes && !c.anulada);
    const alertas = Object.entries(atraso).sort((a, b) => b[1].dias - a[1].dias).map(([cid, x]) => {
      const c = DB.get('criancas', cid); if (!c) return '';
      const msg = `Olá ${c.encarregado1?.nome || ''}, a ${cfg.nome} informa que tem pagamento(s) em atraso referente(s) a ${c.nome}:\n` +
        x.itens.map(i => `• ${i.descricao}: ${UI.num(i.valor)} ${cfg.moeda} (venceu a ${UI.data(i.vencimento)})`).join('\n') +
        `\nTotal: ${UI.num(x.total)} ${cfg.moeda}.\nAgradecemos a regularização com a maior brevidade. Obrigado!`;
      return `<div class="alerta-linha"><div><strong>${UI.esc(c.nome)}</strong> — ${UI.esc(c.encarregado1?.nome || '')} <small>${UI.esc(Adm.contacto(c))}</small><br>
        <small>${x.n} cobrança(s) · atraso máximo ${x.dias} dias</small></div><div class="valor">${UI.money(x.total)}</div>
        <div class="acoes-linha">${UI.btnWa(Adm.contacto(c), msg, 'Lembrete WhatsApp')}<button class="btn prim peq" onclick="Tes.receber('${cid}')">Receber</button></div></div>`;
    }).join('');

    const q = f.q.toLowerCase();
    const l = DB.list('cobrancas').filter(c =>
      (!f.mes || c.referencia === f.mes) && (!f.tipo || c.tipo === f.tipo) && (!f.estado || this.estado(c) === f.estado) &&
      (!q || Adm.nome(c.criancaId).toLowerCase().includes(q))
    ).sort((a, b) => b.vencimento.localeCompare(a.vencimento) || Adm.nome(a.criancaId).localeCompare(Adm.nome(b.criancaId)));

    el.innerHTML = UI.cabecalho('Propinas e Cobranças', 'Cobranças mensais de propinas e transporte, com alertas de atraso',
      `<button class="btn" onclick="Tes.formAvulsa()">+ Cobrança avulsa</button><button class="btn" onclick="Tes.gerarManual()">Gerar cobranças do mês</button><button class="btn prim" onclick="Tes.receber()">Registar pagamento</button>`) +
      `<div class="kpis">${UI.cartao('Em atraso', UI.money(totalAtraso), `${Object.keys(atraso).length} criança(s)`, 'vermelho')}
        ${UI.cartao('A cobrar em ' + UI.mes(mes), UI.money(Util.soma(doMes, 'valor')), `${doMes.length} cobranças`)}
        ${UI.cartao('Já recebido de ' + UI.mes(mes), UI.money(Util.soma(doMes.filter(c => c.pago), 'valor')), '', 'verde')}
        ${UI.cartao('Por receber de ' + UI.mes(mes), UI.money(Util.soma(doMes.filter(c => !c.pago), 'valor')), `vence a ${UI.data(this.vencimento(mes))}`, 'amarelo')}</div>` +
      (alertas ? `<div class="painel-alerta"><h3>⚠ Propinas em atraso</h3>${alertas}</div>` : `<div class="painel-ok">✔ Não há propinas em atraso.</div>`) +
      `<div class="barra">
        <input type="search" placeholder="Pesquisar criança…" value="${UI.esc(f.q)}" oninput="Tes.filtro.q=this.value;Tes.listaRefresh()">
        <input type="month" value="${f.mes}" onchange="Tes.filtro.mes=this.value;App.render()" title="Mês de referência">
        <select onchange="Tes.filtro.estado=this.value;Tes.listaRefresh()">${['', 'Pendente', 'Em atraso', 'Paga', 'Anulada'].map(v => `<option value="${v}" ${v === f.estado ? 'selected' : ''}>${v || 'Todos os estados'}</option>`).join('')}</select>
        <select onchange="Tes.filtro.tipo=this.value;Tes.listaRefresh()">${['', ...this.TIPOS].map(v => `<option value="${v}" ${v === f.tipo ? 'selected' : ''}>${v || 'Todos os tipos'}</option>`).join('')}</select>
        ${f.mes || f.estado || f.tipo || f.q ? `<button class="btn peq" onclick="Tes.filtro={mes:'',estado:'',tipo:'',q:''};App.render()">Limpar filtros</button>` : ''}
      </div><div id="lista-cob">${this.tabelaCobrancas(l)}</div>` +
      `<p class="nota">${cfg.faturacaoAuto ? '✔ Faturação automática ligada: as propinas e o transporte de cada mês são criados sozinhos no início do mês.' : 'A faturação automática está desligada. Use "Gerar cobranças do mês".'} Vencimento: dia ${UI.esc(cfg.diaVencimento)} de cada mês.</p>`;
  },
  listaRefresh() { const el = document.getElementById('conteudo'); if (!el) return; this.renderCobrancas(el); const i = el.querySelector('input[type=search]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } },
  tabelaCobrancas(l) {
    return UI.tabela(['Criança', 'Descrição', 'Tipo', 'Vencimento', 'Valor', 'Estado', ''], l.map(c => [
      `<strong>${UI.esc(Adm.nome(c.criancaId))}</strong>`, UI.esc(c.descricao), UI.esc(c.tipo), UI.data(c.vencimento), UI.money(c.valor), this.badgeEstado(c),
      `<div class="acoes-linha">${!c.pago && !c.anulada ? `<button class="btn prim peq" onclick="Tes.receber('${c.criancaId}')">Receber</button><button class="btn peq" onclick="Tes.editarCobranca('${c.id}')">Editar</button><button class="btn peq perigo" onclick="Tes.anularCobranca('${c.id}')">Anular</button>` : ''}
       ${c.pago && c.faturaId ? `<button class="btn peq" onclick="Tes.verFatura('${c.faturaId}')">Fatura</button>` : ''}</div>`
    ]), 'Sem cobranças para estes filtros.');
  },
  gerarManual() {
    UI.modal('Gerar cobranças do mês', `<div class="grade">${UI.campo('Mês', 'mes', Util.mesAtual(), { tipo: 'month', req: true })}</div>
      <p class="nota">Cria a propina (e o transporte, se aplicável) de cada criança ativa para o mês escolhido. Cobranças que já existem não são duplicadas.</p>`, {
      botao: 'Gerar', onSubmit: d => { const n = this.gerarCobrancas(d.mes); UI.toast(n ? `${n} cobrança(s) criada(s).` : 'Todas as cobranças deste mês já existiam.'); App.render(); }
    });
  },
  formAvulsa(cid) {
    UI.modal('Cobrança avulsa', `<div class="grade">
      ${UI.campo('Criança', 'criancaId', cid || '', { tipo: 'select', opcoes: UI.opcoesCriancas(), req: true, largo: true })}
      ${UI.campo('Tipo', 'tipo', 'Matrícula', { tipo: 'select', opcoes: this.TIPOS })}
      ${UI.campo('Mês de referência', 'referencia', Util.mesAtual(), { tipo: 'month', req: true })}
      ${UI.campo('Descrição', 'descricao', '', { req: true, largo: true, ph: 'Ex.: Matrícula 2027, Uniforme (2 batas), Transporte adiantado…' })}
      ${UI.campo(`Valor (${DB.data.config.moeda})`, 'valor', '', { tipo: 'number', min: 0, req: true })}
      ${UI.campo('Vencimento', 'vencimento', Util.hoje(), { tipo: 'date', req: true })}</div>
      <p class="nota">Use também para quando os pais querem pagar o transporte ou a propina de meses futuros.</p>`, {
      onSubmit: d => { if (!d.criancaId) { UI.toast('Selecione a criança.', 'erro'); return false; } DB.insert('cobrancas', { ...d, pago: false, criadoEm: Util.hoje() }); UI.toast('Cobrança criada.'); App.render(); }
    });
  },
  editarCobranca(id) {
    const c = DB.get('cobrancas', id);
    UI.modal('Editar cobrança', `<p><strong>${UI.esc(Adm.nome(c.criancaId))}</strong></p><div class="grade">
      ${UI.campo('Descrição', 'descricao', c.descricao, { req: true, largo: true })}
      ${UI.campo(`Valor (${DB.data.config.moeda})`, 'valor', c.valor, { tipo: 'number', min: 0, req: true })}
      ${UI.campo('Vencimento', 'vencimento', c.vencimento, { tipo: 'date', req: true })}</div>
      <p class="nota">Útil para aplicar descontos (ex.: irmãos) ou prolongar o prazo de pagamento.</p>`, {
      onSubmit: d => { DB.update('cobrancas', id, d); UI.toast('Cobrança atualizada.'); App.render(); }
    });
  },
  anularCobranca(id) {
    UI.confirmar('Anular esta cobrança? Deixa de contar como dívida (ex.: criança isenta ou mês sem frequência).', () => {
      DB.update('cobrancas', id, { anulada: true, anuladaPor: App.user.nome }); UI.toast('Cobrança anulada.'); App.render();
    }, 'Anular');
  },

  /* ================= PAGAMENTO + FATURA AUTOMÁTICA ================= */
  receber(criancaId) {
    const corpo = `<div class="grade">${UI.campo('Criança', 'criancaId', criancaId || '', { tipo: 'select', opcoes: UI.opcoesCriancas(true, false), req: true, largo: true })}</div>
      <div id="pendentes"></div>
      <div class="grade">${UI.campo('Método de pagamento', 'metodo', 'Numerário', { tipo: 'select', opcoes: this.METODOS })}
      ${UI.campo('Data do pagamento', 'data', Util.hoje(), { tipo: 'date', req: true })}
      ${UI.campo('Referência / Nº do talão', 'referencia', '')}
      ${UI.campo('Observações', 'obs', '')}</div>`;
    UI.modal('Registar pagamento', corpo, {
      largo: true, botao: 'Confirmar e emitir fatura-recibo',
      aoAbrir: form => { const sel = form.elements.criancaId; const upd = () => this.listaPendentes(form, sel.value); sel.addEventListener('change', upd); upd(); },
      onSubmit: (d, form) => {
        const ids = [...form.querySelectorAll('input[name="_cob"]:checked')].map(i => i.value);
        if (!d.criancaId) { UI.toast('Selecione a criança.', 'erro'); return false; }
        if (!ids.length) { UI.toast('Selecione pelo menos uma cobrança a pagar.', 'erro'); return false; }
        const f = this.registarPagamento({ ...d, ids });
        if (!f) { UI.toast('Não foi possível registar o pagamento.', 'erro'); return false; }
        UI.toast('Pagamento registado. Fatura-recibo ' + f.numero + ' emitida.');
        setTimeout(() => { App.render(); this.verFatura(f.id); }, 0);
      }
    });
  },
  listaPendentes(form, cid) {
    const box = form.querySelector('#pendentes');
    if (!cid) { box.innerHTML = '<p class="suave">Selecione a criança para ver o que está por pagar.</p>'; return; }
    const l = DB.list('cobrancas').filter(c => c.criancaId === cid && !c.pago && !c.anulada).sort((a, b) => a.vencimento.localeCompare(b.vencimento));
    if (!l.length) {
      box.innerHTML = `<div class="painel-ok">Esta criança não tem nada por pagar.</div>
        <p><button type="button" class="btn peq" onclick="Tes.adiantar('${cid}')">Gerar cobranças do próximo mês (pagamento adiantado)</button></p>`;
      return;
    }
    box.innerHTML = `<h4>Selecione o que vai ser pago</h4><div class="lista-check">${l.map(c => `<label><input type="checkbox" name="_cob" value="${c.id}" data-valor="${Number(c.valor)}" checked>
      <span>${UI.esc(c.descricao)} <small>· vence ${UI.data(c.vencimento)}</small> ${this.badgeEstado(c)}</span><strong>${UI.money(c.valor)}</strong></label>`).join('')}</div>
      <div class="total-sel">Total a pagar: <strong id="total-sel"></strong></div>
      <p><button type="button" class="btn peq" onclick="Tes.adiantar('${cid}')">+ Adicionar próximo mês (pagamento adiantado)</button></p>`;
    const upd = () => { box.querySelector('#total-sel').innerHTML = UI.money([...box.querySelectorAll('input[name="_cob"]:checked')].reduce((s, i) => s + Number(i.dataset.valor), 0)); };
    box.querySelectorAll('input[name="_cob"]').forEach(i => i.addEventListener('change', upd)); upd();
  },
  adiantar(cid) {
    // gera o primeiro mês futuro ainda sem cobrança
    let ym = Util.mesAtual();
    for (let i = 0; i < 12; i++) { ym = Util.mesDelta(ym, 1); if (this.gerarCobrancas(ym, cid)) break; }
    const form = document.getElementById('modal-form');
    if (form) this.listaPendentes(form, cid);
    UI.toast('Cobranças de ' + UI.mes(ym) + ' adicionadas.');
  },

  htmlFatura(f) {
    const cfg = DB.data.config;
    return `<div class="fatura">
      <div class="fat-topo"><div><h2>${UI.esc(cfg.nome)}</h2><p>${[cfg.morada, [cfg.nif ? 'NIF: ' + cfg.nif : '', cfg.telefone ? 'Tel.: ' + cfg.telefone : ''].filter(Boolean).join(' · '), cfg.email].filter(Boolean).map(x => UI.esc(x)).join('<br>')}</p></div>
        <div class="fat-num"><strong>FATURA-RECIBO</strong><br>Nº ${UI.esc(f.numero)}<br>Data: ${UI.data(f.data)} ${UI.esc(f.hora || '')}${f.anulada ? '<br><span class="badge vermelho">ANULADA</span>' : ''}</div></div>
      <div class="fat-cliente"><div><span>Encarregado de educação</span><strong>${UI.esc(f.cliente || '—')}</strong>${f.clienteNif ? `<small>NIF: ${UI.esc(f.clienteNif)}</small>` : ''}</div>
        <div><span>Criança</span><strong>${UI.esc(f.criancaNome)}</strong><small>${UI.esc(f.turma || '')}</small></div></div>
      <table class="fat-itens"><thead><tr><th>Descrição</th><th>Referência</th><th class="dir">Valor</th></tr></thead>
        <tbody>${f.itens.map(i => `<tr><td>${UI.esc(i.descricao)}</td><td>${UI.mes(i.referencia)}</td><td class="dir">${UI.money(i.valor)}</td></tr>`).join('')}</tbody>
        <tfoot><tr><td colspan="2">TOTAL PAGO</td><td class="dir">${UI.money(f.total)}</td></tr></tfoot></table>
      <p class="fat-rodape">Forma de pagamento: ${UI.esc(f.metodo)}${f.referencia ? ' · Ref.: ' + UI.esc(f.referencia) : ''}${f.obs ? '<br>Obs.: ' + UI.esc(f.obs) : ''}<br>
        Emitido por: ${UI.esc(f.operador || 'Sistema')} · Documento processado por computador.</p>
      <div class="fat-assin"><div>O(A) Tesoureiro(a)</div><div>O(A) Encarregado(a)</div></div></div>`;
  },
  verFatura(id) {
    const f = DB.get('faturas', id), cfg = DB.data.config; if (!f) return;
    const msg = `Olá ${f.cliente}, confirmamos o pagamento de ${UI.num(f.total)} ${cfg.moeda} referente a ${f.criancaNome}:\n` +
      f.itens.map(i => `• ${i.descricao}`).join('\n') + `\nFatura-recibo Nº ${f.numero} de ${UI.data(f.data)}.\nObrigado! ${cfg.nome}`;
    UI.modal('Fatura-recibo ' + f.numero, this.htmlFatura(f), {
      largo: true, rodape: `${UI.btnWa(f.clienteTelefone, msg, 'Enviar confirmação por WhatsApp')}<button type="button" class="btn prim" onclick="window.print()">Imprimir / Guardar PDF</button>`
    });
  },

  /* ================= FATURAS ================= */
  renderFaturas(el) {
    const f = this.filtroFat, q = f.q.toLowerCase();
    const l = DB.list('faturas').filter(x => (!f.mes || x.data.slice(0, 7) === f.mes) && (!q || (x.numero + ' ' + x.criancaNome + ' ' + x.cliente).toLowerCase().includes(q)))
      .sort((a, b) => (b.data + b.numero).localeCompare(a.data + a.numero));
    const validas = l.filter(x => !x.anulada);
    el.innerHTML = UI.cabecalho('Faturas-recibo', 'Emitidas automaticamente a cada pagamento registado') +
      `<div class="kpis">${UI.cartao('Faturas', validas.length)}${UI.cartao('Total faturado', UI.money(Util.soma(validas, 'total')), f.mes ? UI.mes(f.mes) : 'todo o período', 'verde')}${UI.cartao('Anuladas', l.length - validas.length, '', 'cinza')}</div>
      <div class="barra"><input type="search" placeholder="Nº da fatura, criança ou encarregado…" value="${UI.esc(f.q)}" onchange="Tes.filtroFat.q=this.value;App.render()">
        <input type="month" value="${f.mes}" onchange="Tes.filtroFat.mes=this.value;App.render()"></div>` +
      UI.tabela(['Nº', 'Data', 'Criança', 'Encarregado', 'Método', 'Total', 'Estado', ''], l.map(x => [
        `<strong>${UI.esc(x.numero)}</strong>`, UI.data(x.data), UI.esc(x.criancaNome), UI.esc(x.cliente), UI.esc(x.metodo), UI.money(x.total),
        x.anulada ? UI.badge('Anulada', 'cinza') : UI.badge('Válida', 'verde'),
        `<div class="acoes-linha"><button class="btn peq" onclick="Tes.verFatura('${x.id}')">Ver / imprimir</button>${x.anulada ? '' : `<button class="btn peq perigo" onclick="Tes.anularFatura('${x.id}')">Anular</button>`}</div>`
      ]), 'Sem faturas.');
  },
  anularFatura(id) {
    const f = DB.get('faturas', id);
    UI.confirmar(`Anular a fatura ${f.numero}? As cobranças voltam a ficar por pagar.`, () => {
      f.anulada = true; f.anuladaEm = Util.hoje(); f.anuladaPor = App.user.nome;
      f.itens.forEach(i => { const c = DB.get('cobrancas', i.cobrancaId); if (c) { c.pago = false; c.faturaId = null; c.dataPagamento = null; } });
      DB.save(); UI.toast('Fatura anulada.'); App.render();
    }, 'Anular fatura');
  },

  /* ================= DESPESAS E CAIXA ================= */
  renderDespesas(el) {
    const mes = this.mesDesp || Util.mesAtual();
    const rec = DB.list('faturas').filter(f => !f.anulada && f.data.slice(0, 7) === mes);
    const des = DB.list('despesas').filter(d => d.data.slice(0, 7) === mes).sort((a, b) => b.data.localeCompare(a.data));
    const tr = Util.soma(rec, 'total'), td = Util.soma(des, 'valor');
    const porCat = {}; des.forEach(d => porCat[d.categoria] = (porCat[d.categoria] || 0) + Number(d.valor));
    el.innerHTML = UI.cabecalho('Despesas', 'Receitas (pagamentos recebidos) e despesas do mês',
      `<input type="month" value="${mes}" onchange="Tes.mesDesp=this.value;App.render()"><button class="btn prim" onclick="Tes.formDespesa()">+ Nova despesa</button>`) +
      `<div class="kpis">${UI.cartao('Receitas', UI.money(tr), `${rec.length} pagamentos`, 'verde')}${UI.cartao('Despesas', UI.money(td), `${des.length} registos`, 'vermelho')}${UI.cartao('Saldo do mês', UI.money(tr - td), '', tr - td >= 0 ? 'verde' : 'vermelho')}</div>` +
      (Object.keys(porCat).length ? `<div class="cat-barras">${Object.entries(porCat).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div><span>${UI.esc(k)}</span><div class="barra-fundo"><div style="width:${Math.round(v / td * 100)}%"></div></div><strong>${UI.money(v)}</strong></div>`).join('')}</div>` : '') +
      UI.tabela(['Data', 'Descrição', 'Categoria', 'Fornecedor', 'Método', 'Valor', ''], des.map(d => [
        UI.data(d.data), UI.esc(d.descricao), UI.esc(d.categoria), UI.esc(d.fornecedor || ''), UI.esc(d.metodo || ''), UI.money(d.valor),
        `<div class="acoes-linha"><button class="btn peq" onclick="Tes.formDespesa('${d.id}')">Editar</button><button class="btn peq perigo" onclick="Tes.eliminarDespesa('${d.id}')">Eliminar</button></div>`
      ]), 'Sem despesas neste mês.');
  },
  formDespesa(id) {
    const d = id ? DB.get('despesas', id) : { data: Util.hoje(), categoria: 'Alimentação', metodo: 'Numerário' };
    UI.modal(id ? 'Editar despesa' : 'Nova despesa', `<div class="grade">
      ${UI.campo('Data', 'data', d.data, { tipo: 'date', req: true })}
      ${UI.campo('Categoria', 'categoria', d.categoria, { tipo: 'select', opcoes: this.CAT_DESPESA })}
      ${UI.campo('Descrição', 'descricao', d.descricao, { req: true, largo: true })}
      ${UI.campo(`Valor (${DB.data.config.moeda})`, 'valor', d.valor, { tipo: 'number', min: 0, req: true })}
      ${UI.campo('Método', 'metodo', d.metodo, { tipo: 'select', opcoes: this.METODOS })}
      ${UI.campo('Fornecedor / beneficiário', 'fornecedor', d.fornecedor, { largo: true })}</div>`, {
      onSubmit: x => { if (id) DB.update('despesas', id, x); else DB.insert('despesas', { ...x, registadoPor: App.user.nome }); UI.toast('Despesa guardada.'); App.render(); }
    });
  },
  eliminarDespesa(id) { UI.confirmar('Eliminar esta despesa?', () => { DB.remove('despesas', id); App.render(); }, 'Eliminar'); }
};

Pages.cobrancas = { titulo: 'Propinas e Cobranças', icone: '💰', area: 'tesouraria', render: el => Tes.renderCobrancas(el) };
Pages.faturas = { titulo: 'Faturas-recibo', icone: '🧾', area: 'tesouraria', render: el => Tes.renderFaturas(el) };
Pages.despesas = { titulo: 'Despesas', icone: '📊', area: 'tesouraria', render: el => Tes.renderDespesas(el) };
