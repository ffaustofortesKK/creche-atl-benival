/* =========================================================
   MÓDULO TESOURARIA — SAÍDAS DE CAIXA
   Dinheiro entregue a colaboradores para compras (alimentação,
   combustível, material…), prestação de contas com troco,
   vale imprimível e saldo do caixa em numerário
   ========================================================= */

const Cx = {
  FINS: ['Compras de alimentação', 'Combustível', 'Material de limpeza e higiene', 'Material escolar / escritório', 'Manutenção e reparações', 'Transporte / deslocações', 'Outras compras'],
  ORIGENS: ['Fundo inicial', 'Levantamento bancário', 'Reforço da direção', 'Devolução', 'Outro'],
  filtro: { mes: '', estado: '' },

  categoriaDespesa(fim) {
    return { 'Compras de alimentação': 'Alimentação', 'Combustível': 'Combustível', 'Material de limpeza e higiene': 'Limpeza e higiene', 'Material escolar / escritório': 'Material', 'Manutenção e reparações': 'Manutenção' }[fim] || 'Outros';
  },
  numero(s) { return 'SC ' + String(s.numero).padStart(4, '0'); },
  abertas() { return DB.list('saidasCaixa').filter(s => s.estado === 'Por justificar'); },
  atrasadas() { return this.abertas().filter(s => Util.diffDias(s.data, Util.hoje()) > 2); },

  // Dinheiro que deve estar no caixa: reforços + pagamentos e carregamentos de saldo em numerário − devoluções − despesas em numerário − saídas por justificar
  saldo() {
    const cart = DB.list('movimentosCarteira').filter(m => m.metodo === 'Numerário' && (m.tipo === 'Carregamento' || m.tipo === 'Devolução'));
    const ent = Util.soma(DB.list('reforcosCaixa'), 'valor') + Util.soma(DB.list('faturas').filter(f => !f.anulada && f.metodo === 'Numerário'), 'total') + Util.soma(cart, 'valor');
    const sai = Util.soma(DB.list('despesas').filter(d => d.metodo === 'Numerário'), 'valor') + Util.soma(this.abertas(), 'valor');
    return ent - sai;
  },

  render(el) {
    const f = this.filtro, mes = f.mes || Util.mesAtual();
    const doMes = DB.list('saidasCaixa').filter(s => s.data.slice(0, 7) === mes);
    const l = doMes.filter(s => !f.estado || s.estado === f.estado).sort((a, b) => b.numero - a.numero);
    const ab = this.abertas(), saldo = this.saldo(), atr = this.atrasadas();
    const refs = DB.list('reforcosCaixa').filter(r => r.data.slice(0, 7) === mes).sort((a, b) => b.data.localeCompare(a.data));
    el.innerHTML = UI.cabecalho('Saídas de caixa', 'Dinheiro entregue para compras, combustível e outras despesas, com prestação de contas',
      `<input type="month" value="${mes}" onchange="Cx.filtro.mes=this.value;App.render()"><button class="btn" onclick="Cx.formReforco()">+ Entrada no caixa</button><button class="btn prim" onclick="Cx.formSaida()">+ Saída de caixa</button>`) +
      `<div class="kpis">${UI.cartao('Saldo em caixa (numerário)', UI.money(saldo), 'o que deve estar na gaveta', saldo < 0 ? 'vermelho' : 'verde')}
        ${UI.cartao('Por justificar', UI.money(Util.soma(ab, 'valor')), `${ab.length} saída(s) sem recibo`, ab.length ? 'amarelo' : '')}
        ${UI.cartao('Entregue em ' + UI.mes(mes), UI.money(Util.soma(doMes, 'valor')), `${doMes.length} saída(s)`)}
        ${UI.cartao('Gasto justificado', UI.money(Util.soma(doMes.filter(s => s.estado === 'Justificada'), 'valorGasto')), 'com recibo', 'azul')}</div>` +
      (atr.length ? `<div class="painel-alerta"><h3>⚠ Saídas por justificar há mais de 2 dias</h3>${atr.map(s => `<div class="alerta-linha"><div><strong>${UI.esc(this.numero(s))}</strong> — ${UI.esc(s.entregueA)} <small>${UI.esc(s.finalidade)} · ${UI.data(s.data)}</small></div><div class="valor">${UI.money(s.valor)}</div><div class="acoes-linha">${UI.btnWa(s.telefone, `Olá ${s.entregueA}, falta entregar o recibo e o troco da saída de caixa ${this.numero(s)} (${UI.num(s.valor)} ${DB.data.config.moeda}, ${s.finalidade}). Obrigado.`, 'Lembrar')}<button class="btn prim peq" onclick="Cx.justificar('${s.id}')">Justificar</button></div></div>`).join('')}</div>` : '') +
      `<div class="barra"><select onchange="Cx.filtro.estado=this.value;App.render()">${['', 'Por justificar', 'Justificada'].map(v => `<option value="${v}" ${v === f.estado ? 'selected' : ''}>${v || 'Todos os estados'}</option>`).join('')}</select></div>` +
      UI.tabela(['Nº', 'Data', 'Entregue a', 'Finalidade', 'Entregue', 'Gasto', 'Troco', 'Estado', ''], l.map(s => [
        `<strong>${UI.esc(this.numero(s))}</strong>`, UI.data(s.data),
        `${UI.esc(s.entregueA)}${s.autorizadoPor ? `<br><small>autorizado: ${UI.esc(s.autorizadoPor)}</small>` : ''}`,
        `${UI.esc(s.finalidade)}${s.descricao ? `<br><small>${UI.esc(s.descricao)}</small>` : ''}${s.viaturaId ? `<br><small>🚌 ${UI.esc(Via.nome(s.viaturaId))}</small>` : ''}`,
        UI.money(s.valor), s.estado === 'Justificada' ? UI.money(s.valorGasto) : '—',
        s.estado === 'Justificada' ? (s.troco < 0 ? `<span class="txt-vermelho">reembolsar ${UI.money(-s.troco)}</span>` : UI.money(s.troco)) : '—',
        s.estado === 'Justificada' ? UI.badge('Justificada', 'verde') : UI.badge('Por justificar', 'amarelo'),
        `<div class="acoes-linha">${s.estado === 'Por justificar' ? `<button class="btn prim peq" onclick="Cx.justificar('${s.id}')">Justificar</button><button class="btn peq" onclick="Cx.formSaida('${s.id}')">Editar</button><button class="btn peq perigo" onclick="Cx.eliminar('${s.id}')">Eliminar</button>` : ''}<button class="btn peq" onclick="Cx.vale('${s.id}')">Vale</button></div>`
      ]), 'Sem saídas de caixa neste mês.') +
      `<h3 class="sub">Entradas no caixa</h3>` +
      UI.tabela(['Data', 'Origem', 'Observações', 'Valor', ''], refs.map(r => [UI.data(r.data), UI.esc(r.origem), UI.esc(r.obs || ''), UI.money(r.valor),
        `<div class="acoes-linha"><button class="btn peq perigo" onclick="Cx.eliminarReforco('${r.id}')">Eliminar</button></div>`]), 'Sem entradas no caixa neste mês.') +
      `<p class="nota">Como funciona: 1) registe a saída quando entregar o dinheiro e imprima o vale para a pessoa assinar; 2) quando ela voltar com o recibo e o troco, clique em "Justificar". A compra é lançada sozinha nas Despesas (e, se for combustível, no histórico da viatura). Os pagamentos de propinas em numerário entram no saldo do caixa automaticamente.</p>`;
  },

  formSaida(id) {
    const s = id ? DB.get('saidasCaixa', id) : { data: Util.hoje(), finalidade: 'Compras de alimentação', autorizadoPor: App.user.nome };
    const funcs = [['', '— Escolher funcionário —'], ...DB.list('funcionarios').filter(f => f.ativo).sort((a, b) => a.nome.localeCompare(b.nome)).map(f => [f.id, `${f.nome} (${f.cargo})`])];
    UI.modal(id ? 'Editar saída de caixa' : 'Nova saída de caixa', `<div class="grade">
      ${UI.campo('Data', 'data', s.data, { tipo: 'date', req: true })}
      ${UI.campo(`Valor entregue (${DB.data.config.moeda})`, 'valor', s.valor, { tipo: 'number', min: 0, req: true })}
      ${UI.campo('Funcionário', 'funcionarioId', s.funcionarioId, { tipo: 'select', opcoes: funcs })}
      ${UI.campo('Entregue a (nome)', 'entregueA', s.entregueA, { req: true })}
      ${UI.campo('Telefone', 'telefone', s.telefone, { tipo: 'tel' })}
      ${UI.campo('Finalidade', 'finalidade', s.finalidade, { tipo: 'select', opcoes: this.FINS })}
      ${UI.campo('Viatura (se for combustível ou reparação)', 'viaturaId', s.viaturaId, { tipo: 'select', opcoes: Via.opcoes('— Nenhuma —') })}
      ${UI.campo('Autorizado por', 'autorizadoPor', s.autorizadoPor)}
      ${UI.campo('O que vai comprar', 'descricao', s.descricao, { tipo: 'textarea', largo: true, ph: 'Ex.: arroz, óleo e fruta para a semana; 40 L de gasóleo para a Hiace…' })}</div>`, {
      aoAbrir: f => {
        const e = f.elements;
        e.funcionarioId.addEventListener('change', () => { const fu = DB.get('funcionarios', e.funcionarioId.value); if (fu) { e.entregueA.value = fu.nome; e.telefone.value = fu.telefone || ''; } });
        e.viaturaId.addEventListener('change', () => { if (e.viaturaId.value && e.finalidade.value === 'Compras de alimentação') e.finalidade.value = 'Combustível'; });
      },
      botao: id ? 'Guardar' : 'Registar saída',
      onSubmit: d => {
        if (!(d.valor > 0)) { UI.toast('Indique o valor entregue.', 'erro'); return false; }
        if (id) { DB.update('saidasCaixa', id, d); UI.toast('Saída atualizada.'); App.render(); return; }
        const cfg = DB.data.config; const numero = Number(cfg.proxSaidaCaixa) || 1; cfg.proxSaidaCaixa = numero + 1;
        const s2 = DB.insert('saidasCaixa', { ...d, numero, estado: 'Por justificar', registadoPor: App.user.nome });
        UI.toast(`Saída ${this.numero(s2)} registada.`);
        setTimeout(() => { App.render(); this.vale(s2.id); }, 0);
      }
    });
  },

  justificar(id) {
    const s = DB.get('saidasCaixa', id);
    UI.modal(`Justificar ${this.numero(s)}`, `<p><strong>${UI.esc(s.entregueA)}</strong> recebeu <strong>${UI.money(s.valor)}</strong> em ${UI.data(s.data)} para: ${UI.esc(s.finalidade)}${s.descricao ? ' — ' + UI.esc(s.descricao) : ''}</p><div class="grade">
      ${UI.campo(`Valor gasto (${DB.data.config.moeda})`, 'valorGasto', s.valor, { tipo: 'number', min: 0, req: true })}
      ${UI.campo('Data da compra', 'dataCompra', s.data, { tipo: 'date', req: true })}
      ${UI.campo('Fornecedor / loja / bomba', 'fornecedor', '', { req: true })}
      ${UI.campo('Nº da fatura ou recibo', 'recibo', '')}
      ${s.finalidade === 'Combustível' && s.viaturaId ? UI.campo('Litros', 'litros', '', { tipo: 'number', min: 0 }) + UI.campo('Quilometragem da viatura', 'km', '', { tipo: 'number', min: 0 }) : ''}
      ${UI.campo('Observações', 'obsJust', '', { largo: true })}</div>
      <div class="total-sel" id="troco"></div>`, {
      botao: 'Confirmar prestação de contas',
      aoAbrir: f => {
        const upd = () => {
          const t = s.valor - Number(f.elements.valorGasto.value || 0);
          f.querySelector('#troco').innerHTML = t >= 0 ? `Troco a devolver: <strong>${UI.money(t)}</strong>` : `Gastou mais do que recebeu. O colégio deve reembolsar: <strong class="txt-vermelho">${UI.money(-t)}</strong>`;
        };
        f.elements.valorGasto.addEventListener('input', upd); upd();
      },
      onSubmit: d => {
        const troco = s.valor - d.valorGasto;
        const desp = d.valorGasto > 0 ? DB.insert('despesas', {
          data: d.dataCompra, descricao: `${s.finalidade}${s.descricao ? ': ' + s.descricao : ''} (${this.numero(s)}${d.recibo ? ', recibo ' + d.recibo : ''})`,
          categoria: this.categoriaDespesa(s.finalidade), valor: d.valorGasto, fornecedor: d.fornecedor, metodo: 'Numerário', registadoPor: App.user.nome, saidaCaixaId: s.id
        }) : null;
        if (desp && s.viaturaId && ['Combustível', 'Manutenção e reparações'].includes(s.finalidade)) {
          DB.insert('manutencoes', { viaturaId: s.viaturaId, data: d.dataCompra, tipo: s.finalidade === 'Combustível' ? 'Abastecimento' : 'Reparação', descricao: (d.litros ? d.litros + ' litros' : '') + (s.descricao ? (d.litros ? ' — ' : '') + s.descricao : ''), custo: d.valorGasto, km: d.km || '', oficina: d.fornecedor, despesaId: desp.id, registadoPor: App.user.nome });
          const v = DB.get('viaturas', s.viaturaId); if (v && d.km && Number(d.km) > Number(v.km || 0)) v.km = d.km;
        }
        Object.assign(s, { estado: 'Justificada', valorGasto: d.valorGasto, troco, dataCompra: d.dataCompra, fornecedor: d.fornecedor, recibo: d.recibo, obsJust: d.obsJust, despesaId: desp ? desp.id : null, justificadoPor: App.user.nome, justificadoEm: Util.hoje() });
        DB.save();
        UI.toast(troco >= 0 ? `Justificada. Troco: ${UI.num(troco)} ${DB.data.config.moeda}.` : `Justificada. Reembolsar ${UI.num(-troco)} ${DB.data.config.moeda}.`);
        App.render();
      }
    });
  },

  vale(id) {
    const s = DB.get('saidasCaixa', id), cfg = DB.data.config;
    UI.modal('Vale de saída de caixa', `<div class="fatura">
      <div class="fat-topo"><div><h2>${UI.esc(cfg.nome)}</h2><p>${[cfg.morada, cfg.telefone ? 'Tel.: ' + cfg.telefone : ''].filter(Boolean).map(x => UI.esc(x)).join('<br>')}</p></div>
        <div class="fat-num"><strong>VALE DE SAÍDA DE CAIXA</strong><br>Nº ${UI.esc(this.numero(s))}<br>Data: ${UI.data(s.data)}</div></div>
      <div class="fat-cliente"><div><span>Entregue a</span><strong>${UI.esc(s.entregueA)}</strong><small>${UI.esc(s.telefone || '')}</small></div>
        <div><span>Finalidade</span><strong>${UI.esc(s.finalidade)}</strong><small>${s.viaturaId ? 'Viatura: ' + UI.esc(Via.nome(s.viaturaId)) : ''}</small></div></div>
      <table class="fat-itens"><tbody><tr><td>${UI.esc(s.descricao || s.finalidade)}</td><td class="dir">${UI.money(s.valor)}</td></tr>
        ${s.estado === 'Justificada' ? `<tr><td>Valor gasto (${UI.esc(s.fornecedor || '')}${s.recibo ? ', recibo ' + UI.esc(s.recibo) : ''})</td><td class="dir">${UI.money(s.valorGasto)}</td></tr><tr><td>${s.troco >= 0 ? 'Troco devolvido' : 'A reembolsar ao funcionário'}</td><td class="dir">${UI.money(Math.abs(s.troco))}</td></tr>` : ''}</tbody>
        <tfoot><tr><td>VALOR ENTREGUE</td><td class="dir">${UI.money(s.valor)}</td></tr></tfoot></table>
      <p class="fat-rodape">Autorizado por: ${UI.esc(s.autorizadoPor || '—')} · Registado por: ${UI.esc(s.registadoPor || '')}<br>
        ${s.estado === 'Justificada' ? `Contas prestadas em ${UI.data(s.justificadoEm)}.` : 'O recibo da compra e o troco devem ser entregues na Tesouraria.'}</p>
      <div class="fat-assin"><div>Entregue por (Tesouraria)</div><div>Recebido por</div></div></div>`, {
      largo: true, rodape: `<button type="button" class="btn prim" onclick="window.print()">Imprimir / Guardar PDF</button>`
    });
  },

  eliminar(id) { UI.confirmar('Eliminar esta saída de caixa? Só faça isto se o dinheiro não chegou a sair.', () => { DB.remove('saidasCaixa', id); App.render(); }, 'Eliminar'); },

  formReforco() {
    UI.modal('Entrada no caixa', `<div class="grade">
      ${UI.campo('Data', 'data', Util.hoje(), { tipo: 'date', req: true })}
      ${UI.campo(`Valor (${DB.data.config.moeda})`, 'valor', '', { tipo: 'number', min: 0, req: true })}
      ${UI.campo('Origem', 'origem', 'Levantamento bancário', { tipo: 'select', opcoes: this.ORIGENS })}
      ${UI.campo('Observações', 'obs', '', { largo: true })}</div>
      <p class="nota">Use para pôr dinheiro no caixa (fundo inicial, levantamento do banco…). Os pagamentos de propinas em numerário já entram sozinhos.</p>`, {
      onSubmit: d => { if (!(d.valor > 0)) { UI.toast('Indique o valor.', 'erro'); return false; } DB.insert('reforcosCaixa', { ...d, registadoPor: App.user.nome }); UI.toast('Entrada registada.'); App.render(); }
    });
  },
  eliminarReforco(id) { UI.confirmar('Eliminar esta entrada no caixa?', () => { DB.remove('reforcosCaixa', id); App.render(); }, 'Eliminar'); }
};

Pages.caixa = { titulo: 'Saídas de caixa', icone: '💸', area: 'tesouraria', render: el => Cx.render(el) };
