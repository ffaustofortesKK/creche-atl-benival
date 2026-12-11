/* =========================================================
   CANTINA — ementa (pequeno-almoço, almoço, lanches) e consumos
   A venda faz-se em "Venda com cartão". Os pais veem a ementa na app
   e podem bloquear refeições ou produtos.
   ========================================================= */

const Cantina = {
  REFEICOES: ['Pequeno-almoço', 'Lanche da manhã', 'Almoço', 'Lanche da tarde', 'Jantar'],
  semana: null,

  segunda(data) { const d = new Date(data + 'T00:00:00'), w = (d.getDay() + 6) % 7; d.setDate(d.getDate() - w); return Util.fmt(d); },
  render(el) {
    const ini = this.semana || this.segunda(Util.hoje()), dias = Array.from({ length: 5 }, (_, i) => Util.addDias(ini, i)), h = Util.hoje();
    const NOMES = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta'];
    const ems = DB.list('ementa');
    const consumoHoje = DB.list('movimentosCarteira').filter(m => m.tipo === 'Compra' && m.data === h);
    const refeicoesHoje = consumoHoje.reduce((s, m) => s + (m.itens || []).filter(i => String(i.produtoId).startsWith('em_')).reduce((t, i) => t + i.qtd, 0), 0);
    el.innerHTML = UI.cabecalho('Ementa da cantina', 'Refeições da semana. Os pais veem a ementa na app e podem bloquear o que o filho não pode comer.',
      `<button class="btn" onclick="Cantina.semana='${Util.addDias(ini, -7)}';App.render()">← Semana anterior</button><button class="btn" onclick="Cantina.semana='${Util.addDias(ini, 7)}';App.render()">Semana seguinte →</button>
       <button class="btn" onclick="Cantina.copiarSemana('${ini}')">Copiar a semana anterior</button><button class="btn prim" onclick="Cantina.form()">+ Prato</button>`) +
      `<div class="kpis">${UI.cartao('Refeições vendidas hoje', refeicoesHoje, '', 'verde')}${UI.cartao('Vendas da cantina hoje', UI.money(-Util.soma(consumoHoje, 'valor')), consumoHoje.length + ' compras')}
        ${UI.cartao('Semana', `${UI.data(dias[0])} a ${UI.data(dias[4])}`)}</div>
      <div class="ementa-grid">${dias.map((d, i) => {
        const l = ems.filter(e => e.data === d).sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
        return `<div class="ementa-dia ${d === h ? 'hoje' : ''}"><h4>${NOMES[i]} <small>${UI.data(d)}</small></h4>
          ${l.map(e => `<div class="ementa-item ${e.disponivel === false ? 'indisp' : ''}" onclick="Cantina.form('${e.id}')"><small>${UI.esc(e.refeicao)}</small><strong>${UI.esc(e.prato)}</strong>${e.descricao ? `<span>${UI.esc(e.descricao)}</span>` : ''}<b>${Number(e.preco) ? UI.money(e.preco) : 'Incluído'}</b></div>`).join('') || '<p class="suave">Sem pratos.</p>'}
          <button class="btn peq" onclick="Cantina.form(null,'${d}')">+ Adicionar</button></div>`;
      }).join('')}</div>
      <p class="nota">Preço 0 = refeição incluída na propina (aparece aos pais, mas não se vende com o cartão). Clique num prato para editar. Os produtos (sumos, bolachas…) vêm do Estoque: marque "Vende-se aos alunos" no produto.</p>`;
  },
  form(id, data) {
    const e = id ? DB.get('ementa', id) : { data: data || Util.hoje(), refeicao: 'Almoço', disponivel: true, preco: 0 };
    UI.modal(id ? 'Editar prato' : 'Novo prato', `<div class="grade">
      ${UI.campo('Dia', 'data', e.data, { tipo: 'date', req: true })}
      ${UI.campo('Refeição', 'refeicao', e.refeicao, { tipo: 'select', opcoes: this.REFEICOES })}
      ${UI.campo('Prato', 'prato', e.prato, { req: true, largo: true, ph: 'Ex.: Arroz com frango e legumes' })}
      ${UI.campo('Descrição / ingredientes', 'descricao', e.descricao, { largo: true, ph: 'Ajuda os pais de crianças com alergias' })}
      ${UI.campo(`Preço (${DB.data.config.moeda})`, 'preco', e.preco, { tipo: 'number', min: 0, ajuda: '0 = incluído na propina' })}
      ${UI.campo('Disponível', 'disponivel', e.disponivel !== false, { tipo: 'checkbox' })}</div>`, {
      rodape: id ? `<button type="button" class="btn perigo" onclick="Cantina.eliminar('${id}')">Eliminar</button>` : '',
      onSubmit: d => { d.ordem = this.REFEICOES.indexOf(d.refeicao); if (id) DB.update('ementa', id, d); else DB.insert('ementa', { id: 'em_' + Util.uid(), ...d }); UI.toast('Prato guardado.'); App.render(); }
    });
  },
  eliminar(id) { DB.remove('ementa', id); UI.fechar(); App.render(); },
  copiarSemana(ini) {
    const ant = DB.list('ementa').filter(e => e.data >= Util.addDias(ini, -7) && e.data < ini);
    if (!ant.length) { UI.toast('A semana anterior não tem pratos.', 'erro'); return; }
    UI.confirmar(`Copiar ${ant.length} prato(s) da semana anterior para esta semana?`, () => {
      ant.forEach(e => DB.data.ementa.push({ ...e, id: 'em_' + Util.uid(), data: Util.addDias(e.data, 7) }));
      DB.save(); UI.toast('Ementa copiada.'); App.render();
    }, 'Copiar');
  },
  prepararDemo() {
    const seg = this.segunda(Util.hoje());
    const pratos = [['Arroz com frango e legumes', 'Muamba de galinha suave'], ['Massa à bolonhesa', 'Esparguete com carne picada'], ['Peixe grelhado com batata', 'Carapau sem espinhas'], ['Feijão de óleo de palma com banana', 'Prato tradicional'], ['Funge com calulu de peixe', 'Sexta-feira angolana']];
    for (let i = 0; i < 10; i++) {
      const d = Util.addDias(seg, i < 5 ? i : i + 2), p = pratos[i % 5];
      DB.data.ementa.push({ id: 'em_' + Util.uid(), data: d, refeicao: 'Lanche da manhã', ordem: 1, prato: 'Pão com manteiga e leite', preco: 0, disponivel: true });
      DB.data.ementa.push({ id: 'em_' + Util.uid(), data: d, refeicao: 'Almoço', ordem: 2, prato: p[0], descricao: p[1], preco: 1500, disponivel: true });
      DB.data.ementa.push({ id: 'em_' + Util.uid(), data: d, refeicao: 'Lanche da tarde', ordem: 3, prato: 'Fruta da época e iogurte', preco: 500, disponivel: true });
    }
  }
};

Pages.ementa = { titulo: 'Ementa', icone: '🍽️', area: 'cantina', render: el => Cantina.render(el) };
