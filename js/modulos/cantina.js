/* =========================================================
   CANTINA — ementa (pequeno-almoço, almoço, lanches) e consumos
   A venda faz-se em "Venda com cartão". Os pais veem a ementa na app
   e podem bloquear refeições ou produtos.
   ========================================================= */

const Cantina = {
  REFEICOES: ['Pequeno-almoço', 'Lanche da manhã', 'Almoço', 'Lanche da tarde', 'Jantar'],
  CATS: ['Refeições', 'Bebidas', 'Sobremesas', 'Lanches e bebidas', 'Snacks', 'Fruta', 'Material didático', 'Outros'],
  filtroCat: '',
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
          ${l.map(e => `<div class="ementa-item ${e.disponivel === false ? 'indisp' : ''}" onclick="Cantina.form('${e.id}')"><small>${UI.esc(e.refeicao)}</small><strong>${UI.esc(e.prato)}</strong>${e.descricao ? `<span>${UI.esc(e.descricao)}</span>` : ''}${Alergias.doItem(e).length ? `<span class="txt-vermelho">Contém: ${UI.esc(Alergias.doItem(e).join(', '))}</span>` : ''}<b>${Number(e.preco) ? UI.money(e.preco) : 'Incluído'}</b></div>`).join('') || '<p class="suave">Sem pratos.</p>'}
          <button class="btn peq" onclick="Cantina.form(null,'${d}')">+ Adicionar</button></div>`;
      }).join('')}</div>
      <p class="nota">Preço 0 = refeição incluída na propina (aparece aos pais, mas não se vende com o cartão). Clique num prato para editar. Os produtos (sumos, bolachas…) vêm do Armazém: marque "Vende-se aos alunos" no produto.</p>`;
  },
  form(id, data) {
    const e = id ? DB.get('ementa', id) : { data: data || Util.hoje(), refeicao: 'Almoço', disponivel: true, preco: 0 };
    UI.modal(id ? 'Editar prato' : 'Novo prato', `<div class="grade">
      ${UI.campo('Dia', 'data', e.data, { tipo: 'date', req: true })}
      ${UI.campo('Refeição', 'refeicao', e.refeicao, { tipo: 'select', opcoes: this.REFEICOES })}
      ${UI.campo('Prato', 'prato', e.prato, { req: true, largo: true, ph: 'Ex.: Arroz com frango e legumes' })}
      ${UI.campo('Descrição / ingredientes', 'descricao', e.descricao, { largo: true, ph: 'Ajuda os pais de crianças com alergias' })}
      ${UI.campo(`Preço (${DB.data.config.moeda})`, 'preco', e.preco, { tipo: 'number', min: 0, ajuda: '0 = incluído na propina' })}
      ${UI.campo('Disponível', 'disponivel', e.disponivel !== false, { tipo: 'checkbox' })}
      <div class="campo largo"><label>Alergénios (o que não está marcado é também detetado pelo nome e ingredientes)</label>${Alergias.checkboxes('_alg', e.alergenios)}</div></div>`, {
      rodape: id ? `<button type="button" class="btn perigo" onclick="Cantina.eliminar('${id}')">Eliminar</button>` : '',
      onSubmit: (d, f) => { d.alergenios = [...f.querySelectorAll('input[name="_alg"]:checked')].map(i => i.value); d.ordem = this.REFEICOES.indexOf(d.refeicao); if (id) DB.update('ementa', id, d); else DB.insert('ementa', { id: 'em_' + Util.uid(), ...d }); UI.toast('Prato guardado.'); App.render(); }
    });
  },
  eliminar(id) { DB.remove('ementa', id); UI.fechar(); App.render(); },

  /* ---------- Produtos da cantina (bebidas, refeições, sobremesas…) ---------- */
  renderProdutos(el) {
    const todos = DB.list('produtos').filter(p => p.venda || this.CATS.includes(p.categoria));
    const l = todos.filter(p => !this.filtroCat || p.categoria === this.filtroCat).sort((a, b) => (a.categoria + a.nome).localeCompare(b.categoria + b.nome));
    const cats = [...new Set(todos.map(p => p.categoria))];
    el.innerHTML = UI.cabecalho('Produtos da cantina', 'Bebidas, refeições, sobremesas, lanches… vendidos com o cartão do aluno',
      `<button class="btn prim" onclick="Cantina.formProduto()">+ Novo produto</button>`) +
      `<div class="barra"><button class="btn peq ${!this.filtroCat ? 'prim' : ''}" onclick="Cantina.filtroCat='';App.render()">Todos (${todos.length})</button>${cats.map(c => `<button class="btn peq ${c === this.filtroCat ? 'prim' : ''}" onclick="Cantina.filtroCat='${UI.esc(c)}';App.render()">${UI.esc(c)} (${todos.filter(p => p.categoria === c).length})</button>`).join('')}</div>` +
      UI.tabela(['Produto', 'Categoria', 'Preço', 'Stock', 'Alergénios', 'À venda', ''], l.map(p => {
        const alg = Alergias.doItem(p);
        return [`<strong>${UI.esc(p.nome)}</strong>${p.descricao ? `<br><small>${UI.esc(p.descricao)}</small>` : ''}`, UI.esc(p.categoria), UI.money(p.precoVenda),
          p.controlaStock === false ? '<span class="suave">Sem controlo</span>' : `${UI.esc(p.quantidade)} ${UI.esc(p.unidade || '')}${Number(p.quantidade) <= Number(p.minimo || 0) ? ' ' + UI.badge('Baixo', 'amarelo') : ''}`,
          alg.length ? alg.map(a => UI.badge(a, 'vermelho')).join(' ') : '<span class="suave">—</span>', p.venda ? UI.badge('Sim', 'verde') : UI.badge('Não', 'cinza'),
          `<div class="acoes-linha">${p.controlaStock === false ? '' : `<button class="btn peq" onclick="Est.movimento('${p.id}','Entrada')">Entrada</button>`}<button class="btn peq" onclick="Cantina.formProduto('${p.id}')">Editar</button></div>`];
      }), 'Ainda não há produtos. Clique em "+ Novo produto".') +
      `<p class="nota">Os alergénios são também detetados pelo nome e pelos ingredientes. Se a criança tiver alergia registada na ficha, a venda é recusada e os pais recebem um aviso.</p>`;
  },
  formProduto(id) {
    const p = id ? DB.get('produtos', id) : { categoria: 'Bebidas', venda: true, controlaStock: true, unidade: 'unidade', quantidade: 0, minimo: 5 };
    UI.modal(id ? 'Editar produto' : 'Novo produto da cantina', `<div class="grade">
      ${UI.campo('Nome', 'nome', p.nome, { req: true, largo: true, ph: 'Ex.: Sumo de laranja, Arroz de frango, Gelatina' })}
      ${UI.campo('Categoria', 'categoria', p.categoria, { tipo: 'select', opcoes: [...new Set([...this.CATS, p.categoria].filter(Boolean))] })}
      ${UI.campo(`Preço de venda (${DB.data.config.moeda})`, 'precoVenda', p.precoVenda, { tipo: 'number', min: 0, req: true })}
      ${UI.campo('Ingredientes / descrição', 'descricao', p.descricao, { largo: true, ph: 'Ajuda a detetar alergénios' })}
      ${UI.campo('Controlar stock (contar unidades)', 'controlaStock', p.controlaStock !== false, { tipo: 'checkbox', largo: true, })}
      ${id ? '' : UI.campo('Quantidade inicial', 'quantidade', p.quantidade, { tipo: 'number', min: 0 })}
      ${UI.campo('Quantidade mínima (alerta)', 'minimo', p.minimo, { tipo: 'number', min: 0 })}
      ${UI.campo('Unidade', 'unidade', p.unidade, { tipo: 'select', opcoes: Est.UNIDADES })}
      ${UI.campo('À venda aos alunos', 'venda', p.venda !== false, { tipo: 'checkbox', largo: true })}
      <div class="campo largo"><label>Alergénios</label>${Alergias.checkboxes('_alg', p.alergenios)}</div></div>`, {
      largo: true,
      onSubmit: (d, f) => {
        d.alergenios = [...f.querySelectorAll('input[name="_alg"]:checked')].map(i => i.value);
        if (id) DB.update('produtos', id, d);
        else {
          const np = DB.insert('produtos', { ...d, preco: 0, local: 'Cantina' });
          if (d.controlaStock && d.quantidade > 0) DB.insert('movimentos', { produtoId: np.id, produtoNome: np.nome, tipo: 'Entrada', quantidade: d.quantidade, data: Util.hoje(), motivo: 'Stock inicial', responsavel: App.user.nome });
        }
        UI.toast('Produto guardado.'); App.render();
      }
    });
  },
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

Pages.produtosCantina = { titulo: 'Produtos da cantina', icone: '🥤', area: 'cantina', render: el => Cantina.renderProdutos(el) };
Pages.ementa = { titulo: 'Ementa', icone: '🍽️', area: 'cantina', render: el => Cantina.render(el) };
