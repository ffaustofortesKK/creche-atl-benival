/* =========================================================
   MÓDULO TESOURARIA — CONTABILIDADE
   Junta todos os documentos de um período (faturas, despesas,
   saídas de caixa, salários) para exportar para o contabilista
   ========================================================= */

const Ctb = {
  periodo: { tipo: 'mes', mes: '', tri: '', ano: '', de: '', ate: '' },

  intervalo() {
    const p = this.periodo, h = Util.hoje(), ano = p.ano || h.slice(0, 4);
    if (p.tipo === 'ano') return [ano + '-01-01', ano + '-12-31', 'Ano ' + ano];
    if (p.tipo === 'tri') {
      const t = Number(p.tri || Math.ceil(Number(h.slice(5, 7)) / 3)), m1 = Util.pad(t * 3 - 2), m3 = ano + '-' + Util.pad(t * 3);
      return [`${ano}-${m1}-01`, Util.addDias(Util.mesDelta(m3, 1) + '-01', -1), `${t}º trimestre ${ano}`];
    }
    if (p.tipo === 'livre') { const de = p.de || h.slice(0, 8) + '01', ate = p.ate || h; return [de, ate, `${UI.data(de)} a ${UI.data(ate)}`]; }
    const m = p.mes || h.slice(0, 7);
    return [m + '-01', Util.addDias(Util.mesDelta(m, 1) + '-01', -1), UI.mes(m)];
  },
  dentro(data, [de, ate]) { return data && data >= de && data <= ate; },

  dados() {
    const iv = this.intervalo();
    const faturas = DB.list('faturas').filter(f => this.dentro(f.data, iv)).sort((a, b) => (a.data + a.numero).localeCompare(b.data + b.numero));
    const despesas = DB.list('despesas').filter(d => this.dentro(d.data, iv)).sort((a, b) => a.data.localeCompare(b.data));
    const saidas = DB.list('saidasCaixa').filter(s => this.dentro(s.data, iv)).sort((a, b) => a.numero - b.numero);
    const entradasCaixa = DB.list('reforcosCaixa').filter(r => this.dentro(r.data, iv));
    const salarios = DB.list('salarios').filter(s => this.dentro(s.mes + '-15', [iv[0].slice(0, 7) + '-01', iv[1]])).sort((a, b) => (a.mes + a.nome).localeCompare(b.mes + b.nome));
    const validas = faturas.filter(f => !f.anulada);
    const movs = DB.list('movimentosCarteira').filter(m => this.dentro(m.data, iv));
    const carregamentos = movs.filter(m => m.tipo === 'Carregamento' || m.tipo === 'Devolução'), vendas = movs.filter(m => m.tipo === 'Compra');
    const totalVendas = -Util.soma(vendas, 'valor');
    const porTipo = {}, porMetodo = {}, porCat = {};
    validas.forEach(f => {
      porMetodo[f.metodo] = (porMetodo[f.metodo] || 0) + f.total;
      f.itens.forEach(i => { const c = DB.get('cobrancas', i.cobrancaId); const t = c ? c.tipo : 'Outro'; porTipo[t] = (porTipo[t] || 0) + Number(i.valor); });
    });
    despesas.forEach(d => porCat[d.categoria] = (porCat[d.categoria] || 0) + Number(d.valor));
    if (totalVendas) porTipo['Cantina / loja (vendas com cartão)'] = totalVendas;
    return { iv, faturas, validas, despesas, saidas, entradasCaixa, salarios, porTipo, porMetodo, porCat, carregamentos, vendas, totalVendas,
      receitas: Util.soma(validas, 'total') + totalVendas, totalDespesas: Util.soma(despesas, 'valor') };
  },

  render(el) {
    const p = this.periodo, h = Util.hoje(), x = this.dados(), [de, ate, nome] = x.iv;
    const anos = [...new Set([h.slice(0, 4), ...DB.list('faturas').map(f => f.data.slice(0, 4)), ...DB.list('despesas').map(d => d.data.slice(0, 4))])].sort().reverse();
    const sel = (v, l, a) => `<option value="${v}" ${String(v) === String(a) ? 'selected' : ''}>${l}</option>`;
    const linhasValor = obj => Object.entries(obj).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div><span>${UI.esc(k)}</span><strong>${UI.money(v)}</strong></div>`).join('') || '<div><span>—</span></div>';
    el.innerHTML = UI.cabecalho('Contabilidade', 'Escolha o período e exporte todos os documentos para entregar ao contabilista',
      `<button class="btn" onclick="Ctb.imprimir()">Imprimir relatório</button><button class="btn prim" onclick="Ctb.exportarTudo()">⬇ Exportar tudo (Excel)</button>`) +
      `<div class="barra">
        <select onchange="Ctb.periodo.tipo=this.value;App.render()">${sel('mes', 'Mês', p.tipo)}${sel('tri', 'Trimestre', p.tipo)}${sel('ano', 'Ano', p.tipo)}${sel('livre', 'Entre datas', p.tipo)}</select>
        ${p.tipo === 'mes' ? `<input type="month" value="${p.mes || h.slice(0, 7)}" onchange="Ctb.periodo.mes=this.value;App.render()">` : ''}
        ${p.tipo === 'tri' ? `<select onchange="Ctb.periodo.tri=this.value;App.render()">${[1, 2, 3, 4].map(t => sel(t, t + 'º trimestre', p.tri || Math.ceil(Number(h.slice(5, 7)) / 3))).join('')}</select>` : ''}
        ${p.tipo === 'tri' || p.tipo === 'ano' ? `<select onchange="Ctb.periodo.ano=this.value;App.render()">${anos.map(a => sel(a, a, p.ano || h.slice(0, 4))).join('')}</select>` : ''}
        ${p.tipo === 'livre' ? `<input type="date" value="${de}" onchange="Ctb.periodo.de=this.value;App.render()"> até <input type="date" value="${ate}" onchange="Ctb.periodo.ate=this.value;App.render()">` : ''}
        <strong>${UI.esc(nome)}</strong></div>` +
      `<div class="kpis">${UI.cartao('Receitas', UI.money(x.receitas), `${x.validas.length} faturas-recibo`, 'verde')}${UI.cartao('Despesas', UI.money(x.totalDespesas), `${x.despesas.length} registos`, 'vermelho')}
        ${UI.cartao('Resultado', UI.money(x.receitas - x.totalDespesas), '', x.receitas - x.totalDespesas >= 0 ? 'verde' : 'vermelho')}${UI.cartao('Salários processados', UI.money(Util.soma(x.salarios, 'liquido')), `${x.salarios.length} recibos`, 'azul')}</div>
      <div class="painel-grid">
        <section class="cartao"><h3>Receitas por tipo</h3><div class="ficha">${linhasValor(x.porTipo)}</div></section>
        <section class="cartao"><h3>Receitas por forma de pagamento</h3><div class="ficha">${linhasValor(x.porMetodo)}</div></section>
        <section class="cartao"><h3>Despesas por categoria</h3><div class="ficha">${linhasValor(x.porCat)}</div></section>
      </div>
      <h3 class="sub">Documentos para exportar</h3>` +
      UI.tabela(['Documento', 'Registos', 'Total', ''], [
        ['faturas', 'Faturas-recibo emitidas', x.faturas.length, x.receitas],
        ['linhas', 'Detalhe das faturas (cada propina / transporte)', x.validas.reduce((s, f) => s + f.itens.length, 0), x.receitas],
        ['despesas', 'Despesas', x.despesas.length, x.totalDespesas],
        ['saidas', 'Saídas de caixa (vales)', x.saidas.length, Util.soma(x.saidas, 'valor')],
        ['entradas', 'Entradas no caixa', x.entradasCaixa.length, Util.soma(x.entradasCaixa, 'valor')],
        ['salarios', 'Salários', x.salarios.length, Util.soma(x.salarios, 'liquido')],
        ['carregamentos', 'Carregamentos de saldo (recibos CR)', x.carregamentos.length, Util.soma(x.carregamentos, 'valor')],
        ['vendas', 'Vendas da cantina / loja com cartão', x.vendas.length, x.totalVendas]
      ].map(([k, n, c, t]) => [`<strong>${n}</strong>`, c, UI.money(t), `<div class="acoes-linha"><button class="btn peq" onclick="Ctb.exportarUm('${k}','csv')">CSV</button><button class="btn peq" onclick="Ctb.exportarUm('${k}','xlsx')">Excel</button></div>`])) +
      (x.saidas.some(s => s.estado === 'Por justificar') ? `<p class="nota">⚠ Há ${x.saidas.filter(s => s.estado === 'Por justificar').length} saída(s) de caixa ainda por justificar neste período. Justifique-as antes de entregar à contabilidade.</p>` : '') +
      `<p class="nota">O ficheiro "Exportar tudo" é um Excel com uma folha por documento (Resumo, Faturas, Detalhe, Despesas, Saídas de caixa, Entradas no caixa, Salários). Abre no Excel, LibreOffice e Google Sheets. Os valores ficam como números, prontos para somar.</p>`;
  },

  folhas() {
    const x = this.dados(), cfg = DB.data.config, cob = id => DB.get('cobrancas', id);
    const fols = {
      resumo: { nome: 'Resumo', larguras: [38, 18], colunas: ['Resumo', 'Valor'], linhas: [
        ['Entidade', cfg.nome], ['NIF', cfg.nif || ''], ['Período', x.iv[2]], ['De', { data: x.iv[0] }], ['Até', { data: x.iv[1] }], ['Exportado em', { data: Util.hoje() }], ['Exportado por', App.user.nome], ['', ''],
        ['RECEITAS (faturas válidas)', x.receitas], ...Object.entries(x.porTipo).map(([k, v]) => ['   ' + k, v]), ['', ''],
        ['Por forma de pagamento', ''], ...Object.entries(x.porMetodo).map(([k, v]) => ['   ' + k, v]), ['', ''],
        ['DESPESAS', x.totalDespesas], ...Object.entries(x.porCat).map(([k, v]) => ['   ' + k, v]), ['', ''],
        ['RESULTADO (receitas − despesas)', x.receitas - x.totalDespesas], ['', ''],
        ['Carregamentos de saldo recebidos (adiantamentos dos pais)', Util.soma(x.carregamentos, 'valor')], ['', ''],
        ['Faturas emitidas', x.faturas.length], ['Faturas anuladas', x.faturas.filter(f => f.anulada).length],
        ['Saídas de caixa por justificar', x.saidas.filter(s => s.estado === 'Por justificar').length]] },
      faturas: { nome: 'Faturas', larguras: [16, 12, 26, 18, 26, 44, 22, 16, 14, 10], colunas: ['Nº fatura', 'Data', 'Encarregado', 'NIF cliente', 'Criança', 'Descrição', 'Forma de pagamento', 'Referência', 'Total', 'Estado'],
        linhas: x.faturas.map(f => [f.numero, { data: f.data }, f.cliente, f.clienteNif || '', f.criancaNome, f.itens.map(i => i.descricao).join(' + '), f.metodo, f.referencia || '', f.total, f.anulada ? 'Anulada' : 'Válida']) },
      linhas: { nome: 'Detalhe faturas', larguras: [16, 12, 26, 14, 40, 16, 14], colunas: ['Nº fatura', 'Data', 'Criança', 'Tipo', 'Descrição', 'Mês de referência', 'Valor'],
        linhas: x.validas.flatMap(f => f.itens.map(i => [f.numero, { data: f.data }, f.criancaNome, cob(i.cobrancaId) ? cob(i.cobrancaId).tipo : '', i.descricao, UI.mes(i.referencia), Number(i.valor)])) },
      despesas: { nome: 'Despesas', larguras: [12, 50, 20, 26, 22, 14], colunas: ['Data', 'Descrição', 'Categoria', 'Fornecedor / beneficiário', 'Forma de pagamento', 'Valor'],
        linhas: x.despesas.map(d => [{ data: d.data }, d.descricao, d.categoria, d.fornecedor || '', d.metodo || '', Number(d.valor)]) },
      saidas: { nome: 'Saídas de caixa', larguras: [10, 12, 24, 26, 34, 14, 14, 14, 14, 24, 16, 20], colunas: ['Nº', 'Data', 'Entregue a', 'Finalidade', 'Descrição', 'Entregue', 'Gasto', 'Troco', 'Estado', 'Fornecedor', 'Nº recibo', 'Autorizado por'],
        linhas: x.saidas.map(s => [Cx.numero(s), { data: s.data }, s.entregueA, s.finalidade, s.descricao || '', Number(s.valor), s.estado === 'Justificada' ? Number(s.valorGasto) : '', s.estado === 'Justificada' ? Number(s.troco) : '', s.estado, s.fornecedor || '', s.recibo || '', s.autorizadoPor || '']) },
      entradas: { nome: 'Entradas no caixa', larguras: [12, 24, 40, 14], colunas: ['Data', 'Origem', 'Observações', 'Valor'],
        linhas: x.entradasCaixa.map(r => [{ data: r.data }, r.origem, r.obs || '', Number(r.valor)]) },
      salarios: { nome: 'Salários', larguras: [12, 26, 22, 18, 16, 14, 14, 14, 14, 10, 12], colunas: ['Mês', 'Funcionário', 'Cargo', 'NIF', 'INSS', 'Salário base', 'Subsídios', 'Descontos', 'Líquido', 'Pago', 'Data pagamento'],
        linhas: x.salarios.map(s => { const f = DB.get('funcionarios', s.funcionarioId) || {}; return [UI.mes(s.mes), s.nome, s.cargo, f.nif || '', f.inss || '', Number(s.base), Number(s.subsidios), Number(s.descontos), Number(s.liquido), s.pago ? 'Sim' : 'Não', s.pago ? { data: s.dataPagamento } : '']; }) },
      carregamentos: { nome: 'Carregamentos de saldo', larguras: [14, 12, 26, 14, 22, 16, 14], colunas: ['Nº recibo', 'Data', 'Aluno', 'Tipo', 'Forma de pagamento', 'Referência', 'Valor'],
        linhas: x.carregamentos.map(m => [m.numero || '', { data: m.data }, Adm.nome(m.criancaId), m.tipo, m.metodo || '', m.referencia || '', Number(m.valor)]) },
      vendas: { nome: 'Vendas cantina', larguras: [12, 8, 26, 50, 14, 20], colunas: ['Data', 'Hora', 'Aluno', 'Itens', 'Valor', 'Operador'],
        linhas: x.vendas.map(m => [{ data: m.data }, m.hora || '', Adm.nome(m.criancaId), m.descricao || '', -Number(m.valor), m.operador || '']) }
    };
    return { fols, nome: x.iv[2] };
  },
  nomeFicheiro(sufixo, ext) {
    const n = this.intervalo()[2].toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    return `contabilidade-benival-${n}${sufixo ? '-' + sufixo : ''}.${ext}`;
  },
  exportarTudo() {
    const { fols } = this.folhas();
    Xlsx.descarregar(Xlsx.gerar(['resumo', 'faturas', 'linhas', 'carregamentos', 'vendas', 'despesas', 'saidas', 'entradas', 'salarios'].map(k => fols[k])), this.nomeFicheiro('', 'xlsx'));
    UI.toast('Ficheiro Excel descarregado.');
  },
  exportarUm(k, tipo) {
    const f = this.folhas().fols[k];
    const suf = f.nome.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-');
    Xlsx.descarregar(tipo === 'csv' ? Xlsx.csv(f) : Xlsx.gerar([f]), this.nomeFicheiro(suf, tipo));
    UI.toast(`${f.nome} descarregado.`);
  },
  imprimir() {
    const x = this.dados(), cfg = DB.data.config;
    const bloco = obj => Object.entries(obj).map(([k, v]) => `<tr><td>${UI.esc(k)}</td><td class="dir">${UI.money(v)}</td></tr>`).join('');
    UI.modal('Relatório para a contabilidade', `<div class="fatura">
      <div class="fat-topo"><div><h2>${UI.esc(cfg.nome)}</h2><p>${cfg.nif ? 'NIF: ' + UI.esc(cfg.nif) : ''}</p></div><div class="fat-num"><strong>RELATÓRIO FINANCEIRO</strong><br>${UI.esc(x.iv[2])}<br>${UI.data(x.iv[0])} a ${UI.data(x.iv[1])}</div></div>
      <table class="fat-itens"><thead><tr><th>Receitas por tipo</th><th class="dir">Valor</th></tr></thead><tbody>${bloco(x.porTipo)}</tbody><tfoot><tr><td>TOTAL RECEITAS</td><td class="dir">${UI.money(x.receitas)}</td></tr></tfoot></table><br>
      <table class="fat-itens"><thead><tr><th>Despesas por categoria</th><th class="dir">Valor</th></tr></thead><tbody>${bloco(x.porCat)}</tbody><tfoot><tr><td>TOTAL DESPESAS</td><td class="dir">${UI.money(x.totalDespesas)}</td></tr></tfoot></table><br>
      <table class="fat-itens"><tfoot><tr><td>RESULTADO DO PERÍODO</td><td class="dir">${UI.money(x.receitas - x.totalDespesas)}</td></tr></tfoot></table>
      <p class="fat-rodape">${x.validas.length} faturas-recibo válidas (${x.faturas.length - x.validas.length} anuladas) · ${x.despesas.length} despesas · ${x.saidas.length} saídas de caixa · ${x.salarios.length} recibos de salário.<br>Emitido em ${UI.data(Util.hoje())} por ${UI.esc(App.user.nome)}.</p>
      <div class="fat-assin"><div>A Tesouraria</div><div>A Direção</div></div></div>`, {
      largo: true, rodape: `<button type="button" class="btn" onclick="Ctb.exportarTudo()">⬇ Exportar Excel</button><button type="button" class="btn prim" onclick="window.print()">Imprimir / Guardar PDF</button>`
    });
  }
};

Pages.contabilidade = { titulo: 'Contabilidade', icone: '📒', area: 'tesouraria', render: el => Ctb.render(el) };
