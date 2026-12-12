/* =========================================================
   Tesouraria → Previsões e balanço
   Estimativa do que a creche vai receber de propinas e transporte nos
   próximos meses, quanto já entrou, quanto falta, as despesas previstas
   (salários + média das outras despesas) e o balanço previsto.
   ========================================================= */
const Prev = {
  meses: 6,

  // Taxa de cobrança dos últimos 3 meses fechados (pago ÷ cobrado). Sem histórico: 100%.
  taxaCobranca() {
    const m0 = Util.mesAtual(), mes = [1, 2, 3].map(i => Util.mesDelta(m0, -i));
    const cobs = DB.list('cobrancas').filter(c => !c.anulada && mes.includes(c.referencia) && (c.tipo === 'Propina' || c.tipo === 'Transporte'));
    const total = Util.soma(cobs, 'valor');
    return total > 0 ? Math.min(1, Util.soma(cobs.filter(c => c.pago), 'valor') / total) : 1;
  },

  // Média mensal das despesas dos últimos 3 meses, sem salários (estes contam-se pelo RH).
  mediaOutrasDespesas() {
    const m0 = Util.mesAtual(), mes = [1, 2, 3].map(i => Util.mesDelta(m0, -i));
    const d = DB.list('despesas').filter(x => mes.includes((x.data || '').slice(0, 7)) && x.categoria !== 'Salários');
    const comDados = new Set(d.map(x => x.data.slice(0, 7))).size;
    return comDados ? Util.soma(d, 'valor') / comDados : 0;
  },

  massaSalarial() {
    return DB.list('funcionarios').filter(f => f.ativo !== false).reduce((s, f) => s + Number(f.salario || 0) + Number(f.subsidios || 0), 0);
  },

  // Uma linha por mês
  calcular(n) {
    const cfg = DB.data.config, taxa = this.taxaCobranca(), outras = this.mediaOutrasDespesas(), salarios = this.massaSalarial();
    const criancas = DB.list('criancas').filter(c => c.ativo);
    const linhas = [];
    for (let i = 0; i < n; i++) {
      const ym = Util.mesDelta(Util.mesAtual(), i);
      const cobs = DB.list('cobrancas').filter(c => c.referencia === ym && !c.anulada && (c.tipo === 'Propina' || c.tipo === 'Transporte'));
      let propinas, transporte, origem;
      const matriculadas = criancas.filter(c => (c.dataMatricula || '0000-00').slice(0, 7) <= ym);
      const temProp = new Set(cobs.filter(c => c.tipo === 'Propina').map(c => c.criancaId));
      const temTrans = new Set(cobs.filter(c => c.tipo === 'Transporte').map(c => c.criancaId));
      // cobranças já criadas + as que ainda faltam criar (crianças ativas sem cobrança desse mês)
      propinas = Util.soma(cobs.filter(c => c.tipo === 'Propina'), 'valor') +
        matriculadas.filter(c => !temProp.has(c.id)).reduce((s, c) => s + (Number(c.propina) || Number(cfg.propinaPadrao) || 0), 0);
      transporte = Util.soma(cobs.filter(c => c.tipo === 'Transporte'), 'valor') +
        matriculadas.filter(c => c.transporte && c.transporte.usa && !temTrans.has(c.id)).reduce((s, c) => { const r = DB.get('rotas', c.transporte.rotaId); return s + (r ? Number(r.valorMensal) || 0 : 0); }, 0);
      origem = cobs.length ? 'cobranças' : 'estimativa';
      const multas = cobs.reduce((s, c) => s + (c.multaIsenta ? 0 : Number(c.multa || 0)), 0);
      const previsto = propinas + transporte + multas;
      const recebido = cobs.filter(c => c.pago).reduce((s, c) => s + Number(c.valor || 0) + (c.multaIsenta ? 0 : Number(c.multa || 0)), 0);
      const porReceber = Math.max(0, previsto - recebido);
      const emAtraso = cobs.filter(c => !c.pago && Util.hoje() > c.vencimento).reduce((s, c) => s + Tes.devido(c), 0);
      const estimativa = recebido + porReceber * taxa;
      // despesas: o que já foi gasto no mês, ou a previsão (salários + média), o que for maior
      const gasto = Util.soma(DB.list('despesas').filter(d => (d.data || '').slice(0, 7) === ym), 'valor');
      const despesas = Math.max(gasto, salarios + outras);
      linhas.push({ ym, alunos: matriculadas.length, propinas, transporte, multas, previsto, recebido, porReceber, emAtraso, estimativa, despesas, gasto, balanco: estimativa - despesas, origem });
    }
    return { linhas, taxa, outras, salarios };
  },

  render(el) {
    Tes.aplicarMultas();
    const { linhas, taxa, outras, salarios } = this.calcular(this.meses), t = k => linhas.reduce((s, l) => s + l[k], 0);
    const max = Math.max(1, ...linhas.map(l => Math.max(l.previsto, l.despesas)));
    const barra = (v, cls) => `<div class="pv-barra ${cls}" style="width:${Math.round(v / max * 100)}%"></div>`;
    el.innerHTML = UI.cabecalho('Previsões e balanço', 'Quanto a creche deve receber de propinas e transporte, e o balanço previsto',
      `<select onchange="Prev.meses=Number(this.value);App.render()">${[3, 6, 12].map(n => `<option value="${n}" ${n === this.meses ? 'selected' : ''}>Próximos ${n} meses</option>`).join('')}</select>
       <button class="btn" onclick="Prev.exportar()">⬇ Excel</button>`) +
      `<div class="kpis">${UI.cartao('Receita prevista', UI.money(t('previsto')), `${UI.mes(linhas[0].ym)} a ${UI.mes(linhas[linhas.length - 1].ym)}`)}
        ${UI.cartao('Estimativa realista', UI.money(t('estimativa')), `com ${Math.round(taxa * 100)}% de cobrança (últimos 3 meses)`, 'verde')}
        ${UI.cartao('Despesas previstas', UI.money(t('despesas')), 'salários + outras despesas', 'amarelo')}
        ${UI.cartao('Balanço previsto', UI.money(t('balanco')), t('balanco') >= 0 ? 'positivo' : 'negativo', t('balanco') >= 0 ? 'verde' : 'vermelho')}</div>` +
      `<section class="cartao"><h3>Mês a mês</h3><div class="pv-grafico">${linhas.map(l => `<div class="pv-mes"><span class="pv-rot">${UI.mes(l.ym)}</span>
          <div class="pv-barras">${barra(l.previsto, 'prev')}${barra(l.estimativa, 'est')}${barra(l.despesas, 'desp')}</div>
          <span class="pv-val ${l.balanco >= 0 ? 'pos' : 'neg'}">${l.balanco >= 0 ? '+' : ''}${UI.money(l.balanco)}</span></div>`).join('')}</div>
        <p class="pv-legenda"><span class="pv-cor prev"></span> Receita prevista <span class="pv-cor est"></span> Estimativa realista <span class="pv-cor desp"></span> Despesas previstas · à direita: balanço previsto</p></section>` +
      UI.tabela(['Mês', 'Alunos', 'Propinas', 'Transporte', 'Multas', 'Receita prevista', 'Já recebido', 'Por receber', 'Em atraso', 'Estimativa realista', 'Despesas previstas', 'Balanço'],
        linhas.map(l => [`<strong>${UI.mes(l.ym)}</strong><br><small>${l.origem === 'cobranças' ? 'cobranças criadas' : 'estimativa'}</small>`, l.alunos, UI.money(l.propinas), UI.money(l.transporte), UI.money(l.multas),
          `<strong>${UI.money(l.previsto)}</strong>`, UI.money(l.recebido), UI.money(l.porReceber), l.emAtraso ? `<span class="multa">${UI.money(l.emAtraso)}</span>` : '—',
          UI.money(l.estimativa), UI.money(l.despesas) + (l.gasto && l.gasto >= l.despesas ? '<br><small>já gasto</small>' : ''),
          `<strong class="${l.balanco >= 0 ? 'pos' : 'neg'}">${UI.money(l.balanco)}</strong>`]).concat([[
          '<strong>Total</strong>', '', UI.money(t('propinas')), UI.money(t('transporte')), UI.money(t('multas')), `<strong>${UI.money(t('previsto'))}</strong>`, UI.money(t('recebido')), UI.money(t('porReceber')), UI.money(t('emAtraso')), UI.money(t('estimativa')), UI.money(t('despesas')), `<strong>${UI.money(t('balanco'))}</strong>`]]), 'Sem dados.') +
      `<p class="nota"><b>Como se calcula:</b> receita prevista = propinas e transporte de todas as crianças ativas (as cobranças já criadas e, nos meses seguintes, o valor da propina de cada criança) + multas já lançadas.
        Estimativa realista = já recebido + ${Math.round(taxa * 100)}% do que falta receber (a percentagem que a creche cobrou nos últimos 3 meses).
        Despesas previstas = salários e subsídios dos colaboradores ativos (${UI.money(salarios)}/mês) + média das outras despesas dos últimos 3 meses (${UI.money(outras)}/mês); no mês em curso conta o que já foi gasto, se for maior.
        Novas matrículas, saídas e mudanças de propina alteram a previsão.</p>`;
  },

  exportar() {
    const { linhas } = this.calcular(this.meses);
    Xlsx.descarregar(Xlsx.gerar([{
      nome: 'Previsões', colunas: ['Mês', 'Alunos', 'Propinas', 'Transporte', 'Multas', 'Receita prevista', 'Já recebido', 'Por receber', 'Em atraso', 'Estimativa realista', 'Despesas previstas', 'Balanço previsto'],
      linhas: linhas.map(l => [l.ym, l.alunos, l.propinas, l.transporte, l.multas, l.previsto, l.recebido, l.porReceber, l.emAtraso, Math.round(l.estimativa), Math.round(l.despesas), Math.round(l.balanco)]),
      larguras: [10, 8, 14, 12, 10, 16, 14, 14, 12, 18, 18, 16]
    }]), `Previsoes-${Util.mesAtual()}.xlsx`);
    UI.toast('Previsões descarregadas.');
  }
};

Pages.previsoes = { titulo: 'Previsões e balanço', icone: '📈', area: 'tesouraria', render: el => Prev.render(el) };
