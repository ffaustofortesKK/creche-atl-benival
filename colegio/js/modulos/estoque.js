/* =========================================================
   MÓDULO ESTOQUE
   Produtos do colégio, entradas e saídas, alertas de stock baixo e validade
   ========================================================= */

const Est = {
  CATS: ['Alimentação', 'Refeições', 'Bebidas', 'Sobremesas', 'Lanches e bebidas', 'Snacks', 'Fruta', 'Higiene', 'Limpeza', 'Material didático', 'Escritório', 'Saúde / Primeiros socorros', 'Outros'],
  UNIDADES: ['unidade', 'kg', 'g', 'litro', 'pacote', 'caixa', 'lata', 'garrafa', 'rolo', 'saco'],
  filtro: { q: '', cat: '', alerta: false },
  filtroMov: { produto: '', tipo: '', mes: '' },

  alertasProduto(p) {
    const a = [], q = Number(p.quantidade) || 0;
    if (p.controlaStock === false) { /* produto de cantina sem controlo de stock */ }
    else if (q <= 0) a.push(['Esgotado', 'vermelho']);
    else if (q <= Number(p.minimo || 0)) a.push(['Stock baixo', 'amarelo']);
    if (p.validade) {
      const d = Util.diffDias(Util.hoje(), p.validade);
      if (d < 0) a.push(['Fora do prazo', 'vermelho']);
      else if (d <= 30) a.push([`Expira em ${d} dias`, 'amarelo']);
    }
    return a;
  },
  alertas() { return DB.list('produtos').filter(p => this.alertasProduto(p).length); },

  renderProdutos(el) {
    const f = this.filtro, q = f.q.toLowerCase(), todos = DB.list('produtos');
    const l = todos.filter(p => (!f.cat || p.categoria === f.cat) && (!q || p.nome.toLowerCase().includes(q)) && (!f.alerta || this.alertasProduto(p).length))
      .sort((a, b) => a.nome.localeCompare(b.nome));
    const al = this.alertas();
    el.innerHTML = UI.cabecalho('Produtos em estoque', 'Alimentação, higiene, limpeza, material didático e outros produtos do colégio',
      `<button class="btn prim" onclick="Est.formProduto()">+ Novo produto</button>`) +
      `<div class="kpis">${UI.cartao('Produtos', todos.length)}${UI.cartao('Valor em estoque', UI.money(todos.reduce((s, p) => s + (Number(p.quantidade) || 0) * (Number(p.preco) || 0), 0)), '', 'verde')}
        ${UI.cartao('Em alerta', al.length, 'stock baixo ou validade', al.length ? 'vermelho' : '')}</div>` +
      (al.length ? `<div class="painel-alerta"><h3>⚠ Produtos que precisam de atenção</h3>${al.map(p => `<div class="alerta-linha"><div><strong>${UI.esc(p.nome)}</strong> <small>${UI.esc(p.quantidade)} ${UI.esc(p.unidade)} (mínimo ${UI.esc(p.minimo)})</small></div><div>${this.alertasProduto(p).map(([t, c]) => UI.badge(t, c)).join(' ')}</div><div class="acoes-linha"><button class="btn prim peq" onclick="Est.movimento('${p.id}','Entrada')">Dar entrada</button></div></div>`).join('')}</div>` : '') +
      `<div class="barra"><input type="search" placeholder="Pesquisar produto…" value="${UI.esc(f.q)}" onchange="Est.filtro.q=this.value;App.render()">
        <select onchange="Est.filtro.cat=this.value;App.render()"><option value="">Todas as categorias</option>${this.CATS.map(c => `<option ${c === f.cat ? 'selected' : ''}>${UI.esc(c)}</option>`).join('')}</select>
        <label class="check-inline"><input type="checkbox" ${f.alerta ? 'checked' : ''} onchange="Est.filtro.alerta=this.checked;App.render()"> Só em alerta</label></div>` +
      UI.tabela(['Produto', 'Categoria', 'Quantidade', 'Mínimo', 'Validade', 'Localização', 'Estado', ''], l.map(p => {
        const a = this.alertasProduto(p);
        return [`<strong>${UI.esc(p.nome)}</strong>${p.venda ? ' ' + UI.badge('À venda ' + UI.num(p.precoVenda), 'azul') : ''}${p.fornecedor ? `<br><small>${UI.esc(p.fornecedor)}</small>` : ''}`, UI.esc(p.categoria),
          `<strong>${UI.esc(p.quantidade)}</strong> ${UI.esc(p.unidade)}`, UI.esc(p.minimo), UI.data(p.validade), UI.esc(p.local || ''),
          a.length ? a.map(([t, c]) => UI.badge(t, c)).join(' ') : UI.badge('OK', 'verde'),
          `<div class="acoes-linha"><button class="btn prim peq" onclick="Est.movimento('${p.id}','Entrada')">Entrada</button><button class="btn peq" onclick="Est.movimento('${p.id}','Saída')">Saída</button><button class="btn peq" onclick="Est.formProduto('${p.id}')">Editar</button><button class="btn peq perigo" onclick="Est.eliminar('${p.id}')">Eliminar</button></div>`];
      }), 'Nenhum produto encontrado.');
  },

  formProduto(id) {
    const p = id ? DB.get('produtos', id) : { categoria: 'Alimentação', unidade: 'unidade', quantidade: 0, minimo: 0 };
    UI.modal(id ? 'Editar produto' : 'Novo produto', `<div class="grade">
      ${UI.campo('Nome do produto', 'nome', p.nome, { req: true, largo: true })}
      ${UI.campo('Categoria', 'categoria', p.categoria, { tipo: 'select', opcoes: this.CATS })}
      ${UI.campo('Unidade', 'unidade', p.unidade, { tipo: 'select', opcoes: this.UNIDADES })}
      ${id ? '' : UI.campo('Quantidade inicial', 'quantidade', p.quantidade, { tipo: 'number', min: 0, req: true })}
      ${UI.campo('Quantidade mínima (alerta)', 'minimo', p.minimo, { tipo: 'number', min: 0, req: true })}
      ${UI.campo(`Preço unitário (${DB.data.config.moeda})`, 'preco', p.preco, { tipo: 'number', min: 0 })}
      ${UI.campo('Validade', 'validade', p.validade, { tipo: 'date' })}
      ${UI.campo('Fornecedor', 'fornecedor', p.fornecedor)}
      ${UI.campo('Localização', 'local', p.local, { ph: 'Ex.: Despensa A, prateleira 2' })}
      ${UI.campo('Vende-se aos alunos (cantina / loja, pago com o cartão)', 'venda', p.venda, { tipo: 'checkbox', largo: true })}
      ${UI.campo(`Preço de venda ao aluno (${DB.data.config.moeda})`, 'precoVenda', p.precoVenda, { tipo: 'number', min: 0 })}</div>
      ${id ? '<p class="nota">Para alterar a quantidade, use os botões Entrada e Saída (fica tudo registado no histórico).</p>' : ''}`, {
      onSubmit: d => {
        if (id) DB.update('produtos', id, d);
        else {
          const np = DB.insert('produtos', d);
          if (d.quantidade > 0) DB.insert('movimentos', { produtoId: np.id, produtoNome: np.nome, tipo: 'Entrada', quantidade: d.quantidade, data: Util.hoje(), motivo: 'Stock inicial', responsavel: App.user.nome });
        }
        UI.toast('Produto guardado.'); App.render();
      }
    });
  },

  movimento(id, tipo) {
    const p = DB.get('produtos', id), ent = tipo === 'Entrada';
    const motivos = ent ? ['Compra', 'Doação', 'Devolução', 'Acerto de inventário'] : ['Consumo diário', 'Uso nas salas', 'Produto estragado / fora do prazo', 'Acerto de inventário', 'Outro'];
    UI.modal(`${tipo} — ${p.nome}`, `<p>Quantidade atual: <strong>${UI.esc(p.quantidade)} ${UI.esc(p.unidade)}</strong></p><div class="grade">
      ${UI.campo(`Quantidade (${p.unidade})`, 'quantidade', '', { tipo: 'number', min: 0, req: true })}
      ${UI.campo('Data', 'data', Util.hoje(), { tipo: 'date', req: true })}
      ${UI.campo('Motivo', 'motivo', motivos[0], { tipo: 'select', opcoes: motivos })}
      ${UI.campo('Responsável', 'responsavel', App.user.nome)}
      ${ent ? UI.campo(`Preço unitário (${DB.data.config.moeda})`, 'preco', p.preco, { tipo: 'number', min: 0 }) + UI.campo('Nova validade (se aplicável)', 'validade', p.validade, { tipo: 'date' }) + UI.campo('Fornecedor', 'fornecedor', p.fornecedor) : ''}
      ${UI.campo('Observações', 'obs', '', { largo: true })}
      ${ent ? UI.campo('Lançar esta compra como despesa na Tesouraria', '_despesa', false, { tipo: 'checkbox', largo: true }) : ''}</div>`, {
      botao: 'Registar ' + tipo.toLowerCase(),
      onSubmit: (d, form) => {
        const q = Number(d.quantidade);
        if (!(q > 0)) { UI.toast('Indique uma quantidade maior que zero.', 'erro'); return false; }
        if (!ent && q > Number(p.quantidade)) { UI.toast(`Só há ${p.quantidade} ${p.unidade} no armazém.`, 'erro'); return false; }
        p.quantidade = Math.round((Number(p.quantidade) + (ent ? q : -q)) * 1000) / 1000;
        if (ent) { if (d.preco) p.preco = d.preco; if (d.validade) p.validade = d.validade; if (d.fornecedor) p.fornecedor = d.fornecedor; }
        DB.data.movimentos.push({ id: Util.uid(), produtoId: p.id, produtoNome: p.nome, tipo, quantidade: q, data: d.data, motivo: d.motivo, responsavel: d.responsavel, obs: d.obs, preco: d.preco || 0 });
        if (ent && form.elements._despesa && form.elements._despesa.checked && d.preco) {
          DB.data.despesas.push({ id: Util.uid(), data: d.data, descricao: `Compra: ${q} ${p.unidade} de ${p.nome}`, categoria: p.categoria === 'Alimentação' ? 'Alimentação' : p.categoria === 'Limpeza' || p.categoria === 'Higiene' ? 'Limpeza e higiene' : 'Material', valor: q * d.preco, fornecedor: d.fornecedor || '', metodo: 'Numerário', registadoPor: App.user.nome });
        }
        DB.save(); UI.toast(`${tipo} registada.`); App.render();
      }
    });
  },

  eliminar(id) {
    UI.confirmar('Eliminar este produto? O histórico de movimentos mantém-se.', () => { DB.remove('produtos', id); App.render(); }, 'Eliminar');
  },

  renderMovimentos(el) {
    const f = this.filtroMov;
    const l = DB.list('movimentos').filter(m => (!f.produto || m.produtoId === f.produto) && (!f.tipo || m.tipo === f.tipo) && (!f.mes || m.data.slice(0, 7) === f.mes))
      .sort((a, b) => b.data.localeCompare(a.data));
    const prods = DB.list('produtos').slice().sort((a, b) => a.nome.localeCompare(b.nome));
    el.innerHTML = UI.cabecalho('Movimentos de estoque', 'Histórico de todas as entradas e saídas de produtos') +
      `<div class="barra"><select onchange="Est.filtroMov.produto=this.value;App.render()"><option value="">Todos os produtos</option>${prods.map(p => `<option value="${p.id}" ${p.id === f.produto ? 'selected' : ''}>${UI.esc(p.nome)}</option>`).join('')}</select>
        <select onchange="Est.filtroMov.tipo=this.value;App.render()">${['', 'Entrada', 'Saída'].map(v => `<option value="${v}" ${v === f.tipo ? 'selected' : ''}>${v || 'Entradas e saídas'}</option>`).join('')}</select>
        <input type="month" value="${f.mes}" onchange="Est.filtroMov.mes=this.value;App.render()"></div>` +
      UI.tabela(['Data', 'Produto', 'Tipo', 'Quantidade', 'Motivo', 'Responsável', 'Obs.'], l.map(m => {
        const p = DB.get('produtos', m.produtoId);
        return [UI.data(m.data), UI.esc(p ? p.nome : m.produtoNome), UI.badge(m.tipo, m.tipo === 'Entrada' ? 'verde' : 'azul'),
          `${m.tipo === 'Entrada' ? '+' : '−'}${UI.esc(m.quantidade)} ${UI.esc(p ? p.unidade : '')}`, UI.esc(m.motivo), UI.esc(m.responsavel), UI.esc(m.obs || '')];
      }), 'Sem movimentos.');
  }
};

Pages.produtos = { titulo: 'Produtos', icone: '📦', area: 'estoque', render: el => Est.renderProdutos(el) };
Pages.movimentos = { titulo: 'Movimentos', icone: '🔄', area: 'estoque', render: el => Est.renderMovimentos(el) };
