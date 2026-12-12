/* =========================================================
   MÓDULO RECURSOS HUMANOS
   Funcionários, férias/faltas/licenças, processamento de salários
   ========================================================= */

const RH = {
  // Cargos pré-definidos (o departamento preenche-se sozinho); "Outro" permite escrever um cargo diferente
  CARGOS: [
    ['Direção', ['Diretor(a) Geral', 'Diretor(a) Pedagógico(a)', 'Subdiretor(a)', 'Coordenador(a) de classe / ciclo']],
    ['Pedagógico', ['Professor(a)', 'Educador(a) de infância', 'Professor(a) auxiliar', 'Auxiliar de ação educativa', 'Bibliotecário(a)', 'Psicólogo(a)']],
    ['Secretaria', ['Secretário(a)', 'Rececionista']],
    ['Administração', ['Administrativo(a)', 'Tesoureiro(a)', 'Contabilista', 'Técnico(a) de RH', 'Informático(a)']],
    ['Cozinha', ['Cozinheiro(a)', 'Ajudante de cozinha', 'Responsável da cantina']],
    ['Limpeza', ['Auxiliar de limpeza', 'Jardineiro(a)', 'Técnico(a) de manutenção']],
    ['Transporte', ['Motorista', 'Vigilante de transporte']],
    ['Segurança', ['Segurança', 'Porteiro(a)']],
    ['Saúde', ['Enfermeiro(a)']]
  ],
  depDoCargo(c) { const g = this.CARGOS.find(([, l]) => l.includes(c)); return g ? g[0] : ''; },
  campoCargo(atual) {
    const todos = this.CARGOS.flatMap(([, l]) => l), outro = atual && !todos.includes(atual);
    const ops = this.CARGOS.map(([g, l]) => `<optgroup label="${UI.esc(g)}">${l.map(c => `<option ${c === atual ? 'selected' : ''}>${UI.esc(c)}</option>`).join('')}</optgroup>`).join('');
    return `<div class="campo"><label for="f_cargo">Cargo / função *</label><select id="f_cargo" name="cargo" required onchange="RH.mudouCargo(this)"><option value="">— Escolha o cargo —</option>${ops}<option value="Outro" ${outro ? 'selected' : ''}>Outro (escrever)…</option></select>
      <input name="_cargoOutro" placeholder="Escreva o cargo" value="${outro ? UI.esc(atual) : ''}" style="margin-top:6px;${outro ? '' : 'display:none'}"></div>`;
  },
  mudouCargo(sel) {
    const f = sel.form, o = f.elements._cargoOutro, dep = this.depDoCargo(sel.value);
    o.style.display = sel.value === 'Outro' ? '' : 'none'; if (sel.value === 'Outro') o.focus();
    if (dep && f.elements.departamento) f.elements.departamento.value = dep;
  },
  DEPS: ['Direção', 'Pedagógico', 'Secretaria', 'Administração', 'Cozinha', 'Limpeza', 'Transporte', 'Segurança', 'Saúde'],
  CONTRATOS: ['Efetivo', 'Prazo determinado', 'Estágio', 'Prestação de serviços'],
  TIPOS_AUS: ['Férias', 'Falta justificada', 'Falta injustificada', 'Baixa médica', 'Licença de maternidade', 'Licença de paternidade', 'Formação', 'Outro'],
  filtro: { q: '', dep: '', estado: 'ativos' },
  mesSal: '',

  nome(id) { const f = DB.get('funcionarios', id); return f ? f.nome : '(removido)'; },
  estadoContrato(f) {
    if (!f.fimContrato) return null;
    const d = Util.diffDias(Util.hoje(), f.fimContrato);
    if (d < 0) return ['Contrato terminado', 'vermelho'];
    if (d <= 30) return [`Termina em ${d} dias`, 'amarelo'];
    return null;
  },
  alertasContrato() { return DB.list('funcionarios').filter(f => f.ativo && this.estadoContrato(f)); },
  /* Férias: direito anual na ficha, dias gozados no ano (ausências do tipo Férias) e saldo. */
  feriasResumo(x, ano) {
    ano = ano || Util.hoje().slice(0, 4);
    const direito = Number(x.diasFerias != null && x.diasFerias !== '' ? x.diasFerias : 22) + Number(x.feriasTransitadas || 0);
    const h = Util.hoje(), fer = DB.list('ausencias').filter(a => a.funcionarioId === x.id && a.tipo === 'Férias' && (a.inicio || '').startsWith(ano));
    const usadas = fer.reduce((t, a) => t + Number(a.dias || 0), 0);
    const gozadas = fer.reduce((t, a) => t + (a.fim <= h ? Number(a.dias || 0) : a.inicio > h ? 0 : Util.diffDias(a.inicio, h) + 1), 0);
    const emFerias = DB.list('ausencias').some(a => a.funcionarioId === x.id && a.tipo === 'Férias' && a.inicio <= h && a.fim >= h);
    return { ano, direito, gozadas, marcadas: usadas - gozadas, restantes: direito - usadas, emFerias };
  },
  feriasCelula(x) {
    const r = this.feriasResumo(x);
    const proximo = x.feriasInicio && x.feriasInicio > Util.hoje() ? `<br><small>marcadas: ${UI.data(x.feriasInicio)} a ${UI.data(x.feriasFim)}</small>` : '';
    return `${r.restantes} de ${r.direito} dias${r.emFerias ? ' ' + UI.badge('De férias', 'verde') : ''}${r.restantes < 0 ? ' ' + UI.badge('Excedido', 'vermelho') : ''}${proximo}`;
  },
  ausentesHoje() { const h = Util.hoje(); return DB.list('ausencias').filter(a => a.inicio <= h && a.fim >= h); },

  /* ================= FUNCIONÁRIOS ================= */
  renderFuncionarios(el) {
    const f = this.filtro, q = f.q.toLowerCase(), todos = DB.list('funcionarios');
    const l = todos.filter(x => (f.estado === 'todos' || (f.estado === 'ativos' ? x.ativo : !x.ativo)) && (!f.dep || x.departamento === f.dep) && (!q || (x.nome + ' ' + x.cargo).toLowerCase().includes(q)))
      .sort((a, b) => a.nome.localeCompare(b.nome));
    const ativos = todos.filter(x => x.ativo), aus = this.ausentesHoje(), al = this.alertasContrato();
    el.innerHTML = UI.cabecalho('Funcionários', 'Ficha de cada colaborador, contratos e dados para salários',
      `<button class="btn prim" onclick="RH.formFuncionario()">+ Novo funcionário</button>`) +
      `<div class="kpis">${UI.cartao('Funcionários ativos', ativos.length)}${UI.cartao('Ausentes hoje', aus.length, aus.map(a => this.nome(a.funcionarioId)).join(', '), aus.length ? 'amarelo' : '')}
        ${UI.cartao('Massa salarial mensal', UI.money(ativos.reduce((s, x) => s + Number(x.salario || 0) + Number(x.subsidios || 0), 0)), 'salário base + subsídios', 'azul')}
        ${UI.cartao('Contratos a terminar', al.length, '', al.length ? 'vermelho' : '')}</div>` +
      `<div class="barra"><input type="search" placeholder="Pesquisar nome ou cargo…" value="${UI.esc(f.q)}" onchange="RH.filtro.q=this.value;App.render()">
        <select onchange="RH.filtro.dep=this.value;App.render()"><option value="">Todos os departamentos</option>${this.DEPS.map(d => `<option ${d === f.dep ? 'selected' : ''}>${d}</option>`).join('')}</select>
        <select onchange="RH.filtro.estado=this.value;App.render()">${[['ativos', 'Ativos'], ['inativos', 'Inativos'], ['todos', 'Todos']].map(([v, t]) => `<option value="${v}" ${v === f.estado ? 'selected' : ''}>${t}</option>`).join('')}</select></div>` +
      UI.tabela(['Nome', 'Cargo', 'Departamento', 'Contacto', 'Admissão', 'Contrato', 'Férias por marcar', 'Salário base', ''], l.map(x => {
        const ec = this.estadoContrato(x);
        return [`<a class="link" onclick="RH.verFuncionario('${x.id}')"><strong>${UI.esc(x.nome)}</strong></a>${x.ativo ? '' : ' ' + UI.badge('Inativo')}`, UI.esc(x.cargo), UI.esc(x.departamento),
          UI.esc(x.telefone || ''), UI.data(x.dataAdmissao), `${UI.esc(x.contrato || '')}${x.fimContrato ? `<br><small>até ${UI.data(x.fimContrato)}</small>` : ''}${ec ? '<br>' + UI.badge(ec[0], ec[1]) : ''}`,
          this.feriasCelula(x), UI.money(x.salario), `<div class="acoes-linha"><button class="btn peq" onclick="RH.verFuncionario('${x.id}')">Ver</button><button class="btn peq" onclick="RH.formFuncionario('${x.id}')">Editar</button></div>`];
      }), 'Nenhum funcionário encontrado.');
  },
  formFuncionario(id) {
    const x = id ? DB.get('funcionarios', id) : { ativo: true, dataAdmissao: Util.hoje(), contrato: 'Efetivo', departamento: 'Pedagógico', sexo: 'Feminino' };
    const corpo =
      UI.grupo('Dados pessoais',
        UI.campo('Nome completo', 'nome', x.nome, { req: true, largo: true }) +
        UI.campo('Nº do BI', 'bi', x.bi, { req: true }) + UI.campo('NIF', 'nif', x.nif) +
        UI.campo('Data de nascimento', 'dataNasc', x.dataNasc, { tipo: 'date' }) +
        UI.campo('Sexo', 'sexo', x.sexo, { tipo: 'select', opcoes: ['Feminino', 'Masculino'] }) +
        UI.campo('Telefone', 'telefone', x.telefone, { tipo: 'tel', req: true }) + UI.campo('E-mail', 'email', x.email, { tipo: 'email' }) +
        UI.campo('Morada', 'morada', x.morada, { largo: true }) +
        UI.campo('Contacto de emergência', 'contactoEmergencia', x.contactoEmergencia, { largo: true, ph: 'Nome e telefone' }) +
        UI.campo('Habilitações literárias', 'habilitacoes', x.habilitacoes, { largo: true })) +
      UI.grupo('Contrato',
        this.campoCargo(x.cargo) +
        UI.campo('Departamento', 'departamento', x.departamento, { tipo: 'select', opcoes: this.DEPS }) +
        UI.campo('Data de admissão', 'dataAdmissao', x.dataAdmissao, { tipo: 'date', req: true }) +
        UI.campo('Tipo de contrato', 'contrato', x.contrato, { tipo: 'select', opcoes: this.CONTRATOS }) +
        UI.campo('Fim do contrato (se a prazo)', 'fimContrato', x.fimContrato, { tipo: 'date' }) +
        UI.campo('Nº de segurança social (INSS)', 'inss', x.inss)) +
      UI.grupo('Remuneração',
        UI.campo(`Salário base (${DB.data.config.moeda})`, 'salario', x.salario, { tipo: 'number', min: 0, req: true }) +
        UI.campo(`Subsídios mensais (${DB.data.config.moeda})`, 'subsidios', x.subsidios, { tipo: 'number', min: 0, ajuda: 'Alimentação, transporte, etc.' }) +
        UI.campo('Banco', 'banco', x.banco) + UI.campo('IBAN', 'iban', x.iban)) +
      UI.grupo('Férias',
        UI.campo('Dias de férias por ano', 'diasFerias', x.diasFerias != null && x.diasFerias !== '' ? x.diasFerias : 22, { tipo: 'number', min: 0, req: true, ajuda: 'Direito anual do colaborador' }) +
        UI.campo('Dias transitados do ano anterior', 'feriasTransitadas', x.feriasTransitadas || 0, { tipo: 'number', min: 0 }) +
        UI.campo('Férias marcadas — início', 'feriasInicio', x.feriasInicio, { tipo: 'date' }) +
        UI.campo('Férias marcadas — fim', 'feriasFim', x.feriasFim, { tipo: 'date', ajuda: 'Ao guardar, fica registado em Férias e Faltas' })) +
      UI.grupo('Outros',
        UI.campo('Observações', 'obs', x.obs, { tipo: 'textarea', largo: true }) +
        UI.campo('Funcionário ativo', 'ativo', x.ativo, { tipo: 'checkbox', largo: true }));
    UI.modal(id ? 'Editar funcionário' : 'Novo funcionário', corpo, {
      largo: true, onSubmit: (d, form) => {
        if (d.cargo === 'Outro') { d.cargo = (form.elements._cargoOutro.value || '').trim(); if (!d.cargo) { UI.toast('Escreva o cargo.', 'erro'); return false; } }
        if ((d.feriasInicio && !d.feriasFim) || (!d.feriasInicio && d.feriasFim)) { UI.toast('Indique o início e o fim das férias.', 'erro'); return false; }
        if (d.feriasInicio && d.feriasFim < d.feriasInicio) { UI.toast('O fim das férias é anterior ao início.', 'erro'); return false; }
        const f = id ? DB.update('funcionarios', id, d) : DB.insert('funcionarios', d);
        const fid = id || (f && f.id);
        if (fid) this.sincronizarFerias(fid);
        UI.toast('Funcionário guardado.'); App.render();
      }
    });
  },
  verFuncionario(id) {
    const x = DB.get('funcionarios', id), ec = this.estadoContrato(x);
    const linha = (k, v) => v ? `<div><span>${UI.esc(k)}</span><strong>${UI.esc(v)}</strong></div>` : '';
    const aus = DB.list('ausencias').filter(a => a.funcionarioId === id).sort((a, b) => b.inicio.localeCompare(a.inicio));
    const fr = this.feriasResumo(x), ano = fr.ano;
    UI.modal('Ficha do funcionário', `<div class="ficha-topo"><div class="avatar">${UI.esc(x.nome.charAt(0))}</div><div><h2>${UI.esc(x.nome)}</h2>
        <p>${UI.esc(x.cargo)} · ${UI.esc(x.departamento)} · desde ${UI.data(x.dataAdmissao)}</p><p>${x.ativo ? UI.badge('Ativo', 'verde') : UI.badge('Inativo')} ${ec ? UI.badge(ec[0], ec[1]) : ''}</p></div></div>
      <div class="ficha-colunas">
        <div class="ficha-bloco"><h4>Dados pessoais</h4><div class="ficha">${linha('BI', x.bi)}${linha('NIF', x.nif)}${linha('Nascimento', UI.data(x.dataNasc))}${linha('Telefone', x.telefone)}${linha('E-mail', x.email)}${linha('Morada', x.morada)}${linha('Emergência', x.contactoEmergencia)}${linha('Habilitações', x.habilitacoes)}</div></div>
        <div class="ficha-bloco"><h4>Contrato e remuneração</h4><div class="ficha">${linha('Contrato', x.contrato)}${linha('Fim do contrato', x.fimContrato ? UI.data(x.fimContrato) : '')}${linha('INSS', x.inss)}${linha('Salário base', UI.num(x.salario) + ' ' + DB.data.config.moeda)}${linha('Subsídios', UI.num(x.subsidios) + ' ' + DB.data.config.moeda)}${linha('Banco', x.banco)}${linha('IBAN', x.iban)}</div></div>
        <div class="ficha-bloco"><h4>Férias de ${ano}</h4><div class="ficha">${linha('Direito', fr.direito + ' dias' + (Number(x.feriasTransitadas) ? ` (inclui ${x.feriasTransitadas} transitados)` : ''))}${linha('Já gozadas', fr.gozadas + ' dias')}${fr.marcadas ? linha('Marcadas (ainda por gozar)', fr.marcadas + ' dias') : ''}${linha('Por marcar', fr.restantes + ' dias')}${linha('Férias marcadas', x.feriasInicio ? `${UI.data(x.feriasInicio)} a ${UI.data(x.feriasFim)}` : '')}${fr.emFerias ? '<div><span>Estado</span><strong>De férias hoje</strong></div>' : ''}</div></div>
        <div class="ficha-bloco"><h4>Ausências</h4>${aus.length ? `<ul class="lista-simples">${aus.slice(0, 8).map(a => `<li>${UI.esc(a.tipo)} · ${UI.data(a.inicio)} a ${UI.data(a.fim)} (${a.dias} dias)</li>`).join('')}</ul>` : '<p class="suave">Sem registos.</p>'}</div>
      </div>${x.obs ? `<p class="nota">${UI.esc(x.obs)}</p>` : ''}`, {
      largo: true, rodape: `${UI.btnWa(x.telefone, '', 'WhatsApp')}<button type="button" class="btn perigo" onclick="RH.eliminar('${id}')">Eliminar</button><button type="button" class="btn" onclick="RH.formFuncionario('${id}')">Editar</button>`
    });
  },
  /* As férias marcadas na ficha ficam também como ausência "Férias" (presenças, salários e calendário). */
  sincronizarFerias(fid) {
    const x = DB.get('funcionarios', fid); if (!x) return;
    const ligada = x.feriasAusenciaId && DB.get('ausencias', x.feriasAusenciaId);
    if (!x.feriasInicio || !x.feriasFim) { if (ligada) DB.remove('ausencias', ligada.id); if (x.feriasAusenciaId) DB.update('funcionarios', fid, { feriasAusenciaId: '' }); return; }
    const a = { funcionarioId: fid, tipo: 'Férias', inicio: x.feriasInicio, fim: x.feriasFim, dias: Util.diffDias(x.feriasInicio, x.feriasFim) + 1, obs: 'Marcadas na ficha do funcionário' };
    if (ligada) DB.update('ausencias', ligada.id, a);
    else { const n = DB.insert('ausencias', a); if (n && n.id) DB.update('funcionarios', fid, { feriasAusenciaId: n.id }); }
  },
  eliminar(id) {
    UI.confirmar('Eliminar este funcionário? Se apenas saiu do colégio, prefira editar e desmarcar "Funcionário ativo".', () => { DB.remove('funcionarios', id); UI.toast('Funcionário eliminado.'); App.render(); }, 'Eliminar');
  },

  /* ================= AUSÊNCIAS ================= */
  renderAusencias(el) {
    const l = DB.list('ausencias').slice().sort((a, b) => b.inicio.localeCompare(a.inicio)), h = Util.hoje();
    el.innerHTML = UI.cabecalho('Férias, faltas e licenças', 'Controlo de ausências dos funcionários',
      `<button class="btn prim" onclick="RH.formAusencia()">+ Registar ausência</button>`) +
      UI.tabela(['Funcionário', 'Tipo', 'Início', 'Fim', 'Dias', 'Observações', ''], l.map(a => [
        `<strong>${UI.esc(this.nome(a.funcionarioId))}</strong>${a.inicio <= h && a.fim >= h ? ' ' + UI.badge('Ausente hoje', 'amarelo') : ''}`,
        UI.badge(a.tipo, a.tipo === 'Falta injustificada' ? 'vermelho' : a.tipo === 'Férias' ? 'verde' : 'azul'),
        UI.data(a.inicio), UI.data(a.fim), a.dias, UI.esc(a.obs || ''),
        `<div class="acoes-linha"><button class="btn peq" onclick="RH.formAusencia('${a.id}')">Editar</button><button class="btn peq perigo" onclick="RH.eliminarAusencia('${a.id}')">Eliminar</button></div>`
      ]), 'Sem ausências registadas.');
  },
  formAusencia(id) {
    const a = id ? DB.get('ausencias', id) : { tipo: 'Férias', inicio: Util.hoje(), fim: Util.hoje() };
    const funcs = DB.list('funcionarios').filter(f => f.ativo || f.id === a.funcionarioId).sort((x, y) => x.nome.localeCompare(y.nome)).map(f => [f.id, f.nome]);
    UI.modal(id ? 'Editar ausência' : 'Registar ausência', `<div class="grade">
      ${UI.campo('Funcionário', 'funcionarioId', a.funcionarioId, { tipo: 'select', opcoes: [['', '— Selecione —'], ...funcs], req: true, largo: true })}
      ${UI.campo('Tipo', 'tipo', a.tipo, { tipo: 'select', opcoes: this.TIPOS_AUS })}<div></div>
      ${UI.campo('Data de início', 'inicio', a.inicio, { tipo: 'date', req: true })}
      ${UI.campo('Data de fim', 'fim', a.fim, { tipo: 'date', req: true })}
      ${UI.campo('Observações', 'obs', a.obs, { largo: true })}</div>`, {
      onSubmit: d => {
        if (!d.funcionarioId) { UI.toast('Selecione o funcionário.', 'erro'); return false; }
        if (d.fim < d.inicio) { UI.toast('A data de fim é anterior ao início.', 'erro'); return false; }
        d.dias = Util.diffDias(d.inicio, d.fim) + 1;
        if (id) DB.update('ausencias', id, d); else DB.insert('ausencias', d);
        const fu = d.tipo === 'Férias' && DB.get('funcionarios', d.funcionarioId), fr = fu && this.feriasResumo(fu, d.inicio.slice(0, 4));
        if (fr && fr.restantes < 0) UI.toast(`Atenção: ${fu.nome} passou ${-fr.restantes} dia(s) do direito de férias de ${fr.ano}.`, 'erro');
        else UI.toast(fr ? `Ausência guardada. Férias por gozar em ${fr.ano}: ${fr.restantes} dias.` : 'Ausência guardada.'); App.render();
      }
    });
  },
  eliminarAusencia(id) { UI.confirmar('Eliminar este registo?', () => { DB.remove('ausencias', id); App.render(); }, 'Eliminar'); },

  /* ================= SALÁRIOS ================= */
  renderSalarios(el) {
    const mes = this.mesSal || Util.mesAtual();
    const l = DB.list('salarios').filter(s => s.mes === mes).sort((a, b) => a.nome.localeCompare(b.nome));
    const tot = Util.soma(l, 'liquido'), pago = Util.soma(l.filter(s => s.pago), 'liquido');
    el.innerHTML = UI.cabecalho('Salários', 'Processamento mensal dos salários dos funcionários',
      `<input type="month" value="${mes}" onchange="RH.mesSal=this.value;App.render()"><button class="btn prim" onclick="RH.processar('${mes}')">Processar salários de ${UI.mes(mes)}</button>`) +
      `<div class="kpis">${UI.cartao('Total líquido', UI.money(tot), `${l.length} funcionários`)}${UI.cartao('Já pago', UI.money(pago), '', 'verde')}${UI.cartao('Por pagar', UI.money(tot - pago), '', tot - pago > 0 ? 'amarelo' : '')}</div>` +
      UI.tabela(['Funcionário', 'Salário base', 'Subsídios', 'Descontos', 'Líquido', 'Estado', ''], l.map(s => [
        `<strong>${UI.esc(s.nome)}</strong><br><small>${UI.esc(s.cargo)}</small>`, UI.money(s.base), UI.money(s.subsidios), UI.money(s.descontos), `<strong>${UI.money(s.liquido)}</strong>`,
        s.pago ? UI.badge('Pago ' + UI.data(s.dataPagamento), 'verde') : UI.badge('Por pagar', 'amarelo'),
        `<div class="acoes-linha">${s.pago ? '' : `<button class="btn peq" onclick="RH.editarSalario('${s.id}')">Ajustar</button><button class="btn prim peq" onclick="RH.pagar('${s.id}')">Marcar pago</button>`}<button class="btn peq" onclick="RH.recibo('${s.id}')">Recibo</button></div>`
      ]), 'Ainda não foram processados salários neste mês. Clique em "Processar salários".') +
      `<p class="nota">Os descontos (IRT, INSS, faltas, adiantamentos) são introduzidos em "Ajustar". Ao marcar como pago, o salário é lançado automaticamente nas despesas da Tesouraria.</p>`;
  },
  processar(mes) {
    let n = 0;
    DB.list('funcionarios').filter(f => f.ativo).forEach(f => {
      if (DB.list('salarios').some(s => s.funcionarioId === f.id && s.mes === mes)) return;
      const base = Number(f.salario) || 0, sub = Number(f.subsidios) || 0;
      DB.data.salarios.push({ id: Util.uid(), funcionarioId: f.id, nome: f.nome, cargo: f.cargo, mes, base, subsidios: sub, descontos: 0, liquido: base + sub, pago: false, obs: '' });
      n++;
    });
    DB.save(); UI.toast(n ? `${n} salário(s) processado(s).` : 'Os salários deste mês já estavam processados.'); App.render();
  },
  editarSalario(id) {
    const s = DB.get('salarios', id);
    UI.modal('Ajustar salário — ' + s.nome, `<div class="grade">
      ${UI.campo('Salário base', 'base', s.base, { tipo: 'number', min: 0, req: true })}
      ${UI.campo('Subsídios', 'subsidios', s.subsidios, { tipo: 'number', min: 0 })}
      ${UI.campo('Descontos (IRT, INSS, faltas, adiantamentos)', 'descontos', s.descontos, { tipo: 'number', min: 0, largo: true })}
      ${UI.campo('Observações', 'obs', s.obs, { largo: true })}</div>`, {
      onSubmit: d => { d.liquido = d.base + d.subsidios - d.descontos; DB.update('salarios', id, d); UI.toast('Salário atualizado.'); App.render(); }
    });
  },
  pagar(id) {
    const s = DB.get('salarios', id);
    UI.modal('Pagar salário — ' + s.nome, `<p>Valor líquido: <strong>${UI.money(s.liquido)}</strong></p><div class="grade">
      ${UI.campo('Data do pagamento', 'data', Util.hoje(), { tipo: 'date', req: true })}
      ${UI.campo('Método', 'metodo', 'Transferência bancária', { tipo: 'select', opcoes: Tes.METODOS })}</div>`, {
      botao: 'Confirmar pagamento',
      onSubmit: d => {
        const desp = DB.insert('despesas', { data: d.data, descricao: `Salário ${UI.mes(s.mes)} — ${s.nome}`, categoria: 'Salários', valor: s.liquido, fornecedor: s.nome, metodo: d.metodo, registadoPor: App.user.nome });
        DB.update('salarios', id, { pago: true, dataPagamento: d.data, metodo: d.metodo, despesaId: desp.id });
        UI.toast('Salário pago e lançado nas despesas.'); App.render();
      }
    });
  },
  recibo(id) {
    const s = DB.get('salarios', id), f = DB.get('funcionarios', s.funcionarioId) || {}, cfg = DB.data.config;
    UI.modal('Recibo de vencimento', `<div class="fatura">
      <div class="fat-topo"><div><h2>${UI.esc(cfg.nome)}</h2><p>${[cfg.morada, cfg.nif ? 'NIF: ' + cfg.nif : ''].filter(Boolean).map(x => UI.esc(x)).join('<br>')}</p></div><div class="fat-num"><strong>RECIBO DE VENCIMENTO</strong><br>${UI.mes(s.mes)}</div></div>
      <div class="fat-cliente"><div><span>Funcionário</span><strong>${UI.esc(s.nome)}</strong><small>BI: ${UI.esc(f.bi || '')} · NIF: ${UI.esc(f.nif || '')}</small></div><div><span>Cargo</span><strong>${UI.esc(s.cargo)}</strong><small>${UI.esc(f.iban ? 'IBAN: ' + f.iban : '')}</small></div></div>
      <table class="fat-itens"><tbody><tr><td>Salário base</td><td class="dir">${UI.money(s.base)}</td></tr><tr><td>Subsídios</td><td class="dir">${UI.money(s.subsidios)}</td></tr><tr><td>Descontos</td><td class="dir">− ${UI.money(s.descontos)}</td></tr></tbody>
      <tfoot><tr><td>LÍQUIDO A RECEBER</td><td class="dir">${UI.money(s.liquido)}</td></tr></tfoot></table>
      <p class="fat-rodape">${s.pago ? `Pago em ${UI.data(s.dataPagamento)} por ${UI.esc(s.metodo || '')}.` : 'Ainda não pago.'}${s.obs ? '<br>Obs.: ' + UI.esc(s.obs) : ''}</p>
      <div class="fat-assin"><div>A Direção</div><div>O(A) Funcionário(a)</div></div></div>`, {
      largo: true, rodape: `<button type="button" class="btn prim" onclick="window.print()">Imprimir / Guardar PDF</button>`
    });
  }
};

Pages.funcionarios = { titulo: 'Funcionários', icone: '👥', area: 'rh', render: el => RH.renderFuncionarios(el) };
Pages.ausencias = { titulo: 'Férias e Faltas', icone: '🗓️', area: 'rh', render: el => RH.renderAusencias(el) };
Pages.salarios = { titulo: 'Salários', icone: '💵', area: 'rh', render: el => RH.renderSalarios(el) };

/* ================= PRESENÇAS E FALTAS DIÁRIAS DOS COLABORADORES ================= */
Object.assign(RH, {
  ESTADOS_PRES: ['Presente', 'Atraso', 'Falta justificada', 'Falta injustificada', 'Meio dia', 'Saída antecipada'],
  COR_PRES: { 'Presente': 'verde', 'Atraso': 'amarelo', 'Falta justificada': 'azul', 'Falta injustificada': 'vermelho', 'Meio dia': 'amarelo', 'Saída antecipada': 'amarelo' },
  dataPresF: null,

  ausenciaEm(fid, data) { return DB.list('ausencias').find(a => a.funcionarioId === fid && a.inicio <= data && a.fim >= data); },
  registoF(fid, data) { return DB.list('presencasFunc').find(p => p.funcionarioId === fid && p.data === data); },
  faltasHoje() { const h = Util.hoje(); return DB.list('presencasFunc').filter(p => p.data === h && p.estado.startsWith('Falta')); },

  // Resumo do mês de um colaborador (registo diário + ausências registadas)
  resumo(fid, ym) {
    const r = { presente: 0, atraso: 0, fj: 0, fi: 0, meio: 0, ferias: 0, outras: 0 };
    DB.list('presencasFunc').filter(p => p.funcionarioId === fid && p.data.slice(0, 7) === ym).forEach(p => {
      if (p.estado === 'Presente' || p.estado === 'Saída antecipada') r.presente++;
      else if (p.estado === 'Atraso') { r.presente++; r.atraso++; }
      else if (p.estado === 'Falta justificada') r.fj++;
      else if (p.estado === 'Falta injustificada') r.fi++;
      else if (p.estado === 'Meio dia') { r.presente++; r.meio++; }
    });
    const ini = ym + '-01', fim = Util.addDias(Util.mesDelta(ym, 1) + '-01', -1);
    DB.list('ausencias').filter(a => a.funcionarioId === fid && a.inicio <= fim && a.fim >= ini).forEach(a => {
      const dias = Util.diffDias(a.inicio > ini ? a.inicio : ini, a.fim < fim ? a.fim : fim) + 1;
      if (a.tipo === 'Férias') r.ferias += dias;
      else if (a.tipo === 'Falta injustificada') r.fi += dias;
      else if (a.tipo === 'Falta justificada') r.fj += dias;
      else r.outras += dias;
    });
    return r;
  },

  renderPresencas(el) {
    const d = this.dataPresF || Util.hoje();
    const fs = DB.list('funcionarios').filter(f => f.ativo).sort((a, b) => a.nome.localeCompare(b.nome));
    const linhas = fs.map(f => ({ f, reg: this.registoF(f.id, d), aus: this.ausenciaEm(f.id, d) }));
    const cont = e => linhas.filter(x => x.reg && x.reg.estado === e).length;
    const porReg = linhas.filter(x => !x.reg && !x.aus).length;
    el.innerHTML = UI.cabecalho('Presenças e faltas', 'Registo diário dos colaboradores: presenças, atrasos e faltas',
      `<input type="date" value="${d}" onchange="RH.dataPresF=this.value;App.render()"><button class="btn" onclick="RH.resumoMes()">Resumo do mês</button>${porReg ? `<button class="btn prim" onclick="RH.todosPresentes()">Marcar restantes como presentes</button>` : ''}`) +
      `<div class="kpis">${UI.cartao('Presentes', cont('Presente') + cont('Atraso') + cont('Meio dia') + cont('Saída antecipada'), '', 'verde')}${UI.cartao('Atrasos', cont('Atraso'), '', 'amarelo')}
        ${UI.cartao('Faltas', cont('Falta justificada') + cont('Falta injustificada'), `${cont('Falta injustificada')} injustificada(s)`, 'vermelho')}
        ${UI.cartao('De férias / licença', linhas.filter(x => !x.reg && x.aus).length, '', 'azul')}${UI.cartao('Por registar', porReg)}</div>` +
      UI.tabela(['Colaborador', 'Cargo', 'Entrada', 'Saída', 'Situação', 'Observações', ''], linhas.map(({ f, reg, aus }) => [
        `<strong>${UI.esc(f.nome)}</strong>`, UI.esc(f.cargo),
        reg && reg.entrada ? UI.esc(reg.entrada) : '—', reg && reg.saida ? UI.esc(reg.saida) : '—',
        reg ? UI.badge(reg.estado, this.COR_PRES[reg.estado]) + (reg.justificacao ? ' ' + UI.badge('Justificação entregue', 'azul') : '') : aus ? UI.badge(aus.tipo, 'azul') : UI.badge('Por registar', 'cinza'),
        UI.esc(reg ? reg.obs || '' : aus ? `${UI.data(aus.inicio)} a ${UI.data(aus.fim)}` : ''),
        `<div class="acoes-linha">${!reg ? `<button class="btn prim peq" onclick="RH.marcar('${f.id}','Presente')">Presente</button><button class="btn peq perigo" onclick="RH.formPresenca('${f.id}','Falta injustificada')">Falta</button>` : ''}
          ${reg && reg.entrada && !reg.saida && !reg.estado.startsWith('Falta') ? `<button class="btn peq" onclick="RH.marcarSaida('${f.id}')">Saída</button>` : ''}
          <button class="btn peq" onclick="RH.formPresenca('${f.id}')">${reg ? 'Editar' : 'Outro'}</button></div>`
      ]), 'Não há colaboradores ativos.') +
      `<p class="nota">As faltas injustificadas do mês aparecem em Salários → Ajustar, com o desconto sugerido. Férias e licenças de vários dias registam-se em "Férias e Licenças".</p>`;
  },

  guardarPres(fid, dados) {
    const d = this.dataPresF || Util.hoje();
    let r = this.registoF(fid, d);
    if (!r) { r = { id: Util.uid(), funcionarioId: fid, data: d }; DB.data.presencasFunc.push(r); }
    Object.assign(r, dados, { registadoPor: App.user.nome });
    DB.save();
  },
  marcar(fid, estado) { this.guardarPres(fid, { estado, entrada: Util.agora() }); UI.toast('Presença registada.'); App.render(); },
  marcarSaida(fid) { this.guardarPres(fid, { saida: Util.agora() }); UI.toast('Saída registada.'); App.render(); },
  todosPresentes() {
    const d = this.dataPresF || Util.hoje();
    const l = DB.list('funcionarios').filter(f => f.ativo && !this.registoF(f.id, d) && !this.ausenciaEm(f.id, d));
    UI.confirmar(`Marcar ${l.length} colaborador(es) como presentes em ${UI.data(d)}?`, () => {
      l.forEach(f => this.guardarPres(f.id, { estado: 'Presente', entrada: d === Util.hoje() ? Util.agora() : '' }));
      UI.toast('Presenças registadas.'); App.render();
    }, 'Marcar presentes');
  },
  formPresenca(fid, estadoInicial) {
    const f = DB.get('funcionarios', fid), d = this.dataPresF || Util.hoje(), r = this.registoF(fid, d) || {};
    UI.modal(`${f.nome} — ${UI.data(d)}`, `<div class="grade">
      ${UI.campo('Situação', 'estado', r.estado || estadoInicial || 'Presente', { tipo: 'select', opcoes: this.ESTADOS_PRES, largo: true })}
      ${UI.campo('Hora de entrada', 'entrada', r.entrada || '', { tipo: 'time' })}
      ${UI.campo('Hora de saída', 'saida', r.saida || '', { tipo: 'time' })}
      ${UI.campo('Motivo / observações', 'obs', r.obs, { largo: true, ph: 'Ex.: doença, problema de transporte, consulta médica…' })}
      ${UI.campo('Entregou justificação (atestado, declaração…)', 'justificacao', r.justificacao, { tipo: 'checkbox', largo: true })}</div>`, {
      aoAbrir: fm => {
        const e = fm.elements, upd = () => { const falta = e.estado.value.startsWith('Falta'); e.entrada.disabled = falta; e.saida.disabled = falta; };
        e.estado.addEventListener('change', () => { if (e.justificacao.checked && e.estado.value === 'Falta injustificada') e.estado.value = 'Falta justificada'; upd(); });
        e.justificacao.addEventListener('change', () => { if (e.justificacao.checked && e.estado.value === 'Falta injustificada') e.estado.value = 'Falta justificada'; });
        upd();
      },
      onSubmit: dados => {
        if (dados.estado.startsWith('Falta')) { dados.entrada = ''; dados.saida = ''; }
        this.guardarPres(fid, dados); UI.toast('Registo guardado.'); App.render();
      },
      rodape: r.id ? `<button type="button" class="btn perigo" onclick="RH.apagarPres('${r.id}')">Apagar registo</button>` : ''
    });
  },
  apagarPres(id) { DB.remove('presencasFunc', id); UI.fechar(); UI.toast('Registo apagado.'); App.render(); },

  resumoMes(ym) {
    ym = ym || (this.dataPresF || Util.hoje()).slice(0, 7);
    const fs = DB.list('funcionarios').filter(f => f.ativo).sort((a, b) => a.nome.localeCompare(b.nome));
    UI.modal('Resumo de ' + UI.mes(ym), `<div class="barra"><input type="month" value="${ym}" onchange="RH.resumoMes(this.value)"></div>` +
      UI.tabela(['Colaborador', 'Dias presente', 'Atrasos', 'Faltas justificadas', 'Faltas injustificadas', 'Férias', 'Licenças / baixas'], fs.map(f => {
        const r = this.resumo(f.id, ym);
        return [`<strong>${UI.esc(f.nome)}</strong>`, r.presente, r.atraso || '—', r.fj || '—', r.fi ? UI.badge(r.fi, 'vermelho') : '—', r.ferias || '—', r.outras || '—'];
      })), { largo: true, rodape: `<button type="button" class="btn prim" onclick="window.print()">Imprimir</button>` });
  }
});

// Salários: mostrar faltas injustificadas do mês e sugerir o desconto
RH.editarSalario = function (id) {
  const s = DB.get('salarios', id), r = this.resumo(s.funcionarioId, s.mes), sug = Math.round(Number(s.base) / 30 * r.fi);
  UI.modal('Ajustar salário — ' + s.nome, `${r.fi ? `<div class="painel-alerta"><strong>${r.fi} falta(s) injustificada(s)</strong> em ${UI.mes(s.mes)}. Desconto sugerido (salário base ÷ 30 × dias): <strong>${UI.money(sug)}</strong>
      <button type="button" class="btn peq" onclick="const e=document.getElementById('modal-form').elements.descontos; e.value=Number(e.value||0)+${sug}; document.getElementById('modal-form').elements.obs.value+=' Desconto de ${r.fi} falta(s) injustificada(s).'">Aplicar desconto</button></div>` : `<p class="suave">Sem faltas injustificadas em ${UI.mes(s.mes)}.</p>`}
    <div class="grade">
    ${UI.campo('Salário base', 'base', s.base, { tipo: 'number', min: 0, req: true })}
    ${UI.campo('Subsídios', 'subsidios', s.subsidios, { tipo: 'number', min: 0 })}
    ${UI.campo('Descontos (IRT, INSS, faltas, adiantamentos)', 'descontos', s.descontos, { tipo: 'number', min: 0, largo: true })}
    ${UI.campo('Observações', 'obs', s.obs, { largo: true })}</div>`, {
    onSubmit: d => { d.liquido = d.base + d.subsidios - d.descontos; DB.update('salarios', id, d); UI.toast('Salário atualizado.'); App.render(); }
  });
};

Pages.presencasFunc = { titulo: 'Presenças e Faltas', icone: '🕘', area: 'rh', render: el => RH.renderPresencas(el) };
Pages.ausencias.titulo = 'Férias e Licenças';
