/* =========================================================
   MÓDULO ADMINISTRAÇÃO — VIATURAS
   Cadastro das viaturas do transporte, documentos (seguro, inspeção,
   licença) com alertas, e histórico de manutenções/abastecimentos
   ========================================================= */

const Via = {
  COMBUSTIVEL: ['Gasóleo', 'Gasolina', 'Elétrico', 'Híbrido'],
  ESTADOS: ['Ativa', 'Em manutenção', 'Inativa'],
  TIPOS_MAN: ['Abastecimento', 'Revisão / mudança de óleo', 'Pneus', 'Travões', 'Reparação', 'Lavagem', 'Inspeção', 'Outro'],
  filtroMan: '',

  nome(id) { const v = DB.get('viaturas', id); return v ? `${v.marca} ${v.modelo} (${v.matricula})` : ''; },
  opcoes(vazio = '— Sem viatura —') {
    return [['', vazio], ...DB.list('viaturas').filter(v => v.estado !== 'Inativa').sort((a, b) => a.marca.localeCompare(b.marca)).map(v => [v.id, `${v.marca} ${v.modelo} — ${v.matricula}`])];
  },
  documento(data, nome, fem) {
    if (!data) return null;
    const d = Util.diffDias(Util.hoje(), data);
    if (d < 0) return [`${nome} ${fem ? 'expirada' : 'expirado'}`, 'vermelho'];
    if (d <= 30) return [`${nome} expira em ${d} dias`, 'amarelo'];
    return null;
  },
  alertasViatura(v) {
    if (v.estado === 'Inativa') return [];
    return [this.documento(v.seguroValidade, 'Seguro'), this.documento(v.inspecaoValidade, 'Inspeção', true), this.documento(v.licencaValidade, 'Licença de transporte', true)].filter(Boolean);
  },
  alertas() { return DB.list('viaturas').filter(v => this.alertasViatura(v).length); },
  rotasDa(id) { return DB.list('rotas').filter(r => r.viaturaId === id); },

  render(el) {
    const vs = DB.list('viaturas').slice().sort((a, b) => a.marca.localeCompare(b.marca));
    const mes = Util.mesAtual(), man = DB.list('manutencoes');
    const custoMes = Util.soma(man.filter(m => m.data.slice(0, 7) === mes), 'custo');
    const al = this.alertas();
    el.innerHTML = UI.cabecalho('Viaturas', 'Viaturas do transporte, documentos, manutenções e abastecimentos',
      `<button class="btn" onclick="Via.formManutencao()">+ Manutenção / abastecimento</button><button class="btn prim" onclick="Via.form()">+ Nova viatura</button>`) +
      `<div class="kpis">${UI.cartao('Viaturas ativas', vs.filter(v => v.estado === 'Ativa').length, `${vs.length} registadas`)}
        ${UI.cartao('Em manutenção', vs.filter(v => v.estado === 'Em manutenção').length, '', 'amarelo')}
        ${UI.cartao('Documentos em alerta', al.length, 'seguro, inspeção, licença', al.length ? 'vermelho' : '')}
        ${UI.cartao('Custos em ' + UI.mes(mes), UI.money(custoMes), 'manutenção e combustível', 'azul')}</div>` +
      (al.length ? `<div class="painel-alerta"><h3>⚠ Documentos das viaturas</h3>${al.map(v => `<div class="alerta-linha"><div><strong>${UI.esc(v.marca)} ${UI.esc(v.modelo)}</strong> <small>${UI.esc(v.matricula)}</small></div><div>${this.alertasViatura(v).map(([t, c]) => UI.badge(t, c)).join(' ')}</div><div class="acoes-linha"><button class="btn peq" onclick="Via.form('${v.id}')">Atualizar</button></div></div>`).join('')}</div>` : '') +
      UI.tabela(['Viatura', 'Matrícula', 'Lugares', 'Motorista', 'Rotas', 'Documentos', 'Estado', ''], vs.map(v => {
        const a = this.alertasViatura(v), rs = this.rotasDa(v.id);
        return [`<a class="link" onclick="Via.ver('${v.id}')"><strong>${UI.esc(v.marca)} ${UI.esc(v.modelo)}</strong></a><br><small>${UI.esc([v.ano, v.cor, v.combustivel].filter(Boolean).join(' · '))}</small>`,
          `<strong style="white-space:nowrap">${UI.esc(v.matricula)}</strong>`, UI.esc(v.lugares || '—'), UI.esc(v.motorista || '—'),
          rs.length ? rs.map(r => UI.esc(r.nome)).join('<br>') : '<span class="suave">—</span>',
          a.length ? a.map(([t, c]) => UI.badge(t, c)).join(' ') : UI.badge('Em dia', 'verde'),
          UI.badge(v.estado, { Ativa: 'verde', 'Em manutenção': 'amarelo', Inativa: 'cinza' }[v.estado]),
          `<div class="acoes-linha"><button class="btn peq" onclick="Via.ver('${v.id}')">Ver</button><button class="btn peq" onclick="Via.formManutencao('${v.id}')">Manutenção</button><button class="btn peq" onclick="Via.form('${v.id}')">Editar</button></div>`];
      }), 'Ainda não há viaturas registadas. Clique em "+ Nova viatura".') +
      `<h3 class="sub">Manutenções e abastecimentos</h3>
      <div class="barra"><select onchange="Via.filtroMan=this.value;App.render()"><option value="">Todas as viaturas</option>${vs.map(v => `<option value="${v.id}" ${v.id === this.filtroMan ? 'selected' : ''}>${UI.esc(v.marca)} ${UI.esc(v.modelo)} — ${UI.esc(v.matricula)}</option>`).join('')}</select></div>` +
      this.tabelaManutencoes(man.filter(m => !this.filtroMan || m.viaturaId === this.filtroMan));
  },
  tabelaManutencoes(l) {
    return UI.tabela(['Data', 'Viatura', 'Tipo', 'Descrição', 'Km', 'Custo', ''], l.slice().sort((a, b) => b.data.localeCompare(a.data)).map(m => [
      UI.data(m.data), UI.esc(this.nome(m.viaturaId) || '(removida)'), UI.esc(m.tipo), `${UI.esc(m.descricao || '')}${m.oficina ? `<br><small>${UI.esc(m.oficina)}</small>` : ''}`,
      m.km ? UI.esc(Number(m.km).toLocaleString('pt-PT')) : '—', UI.money(m.custo),
      `<div class="acoes-linha"><button class="btn peq" onclick="Via.formManutencao(null,'${m.id}')">Editar</button><button class="btn peq perigo" onclick="Via.eliminarManutencao('${m.id}')">Eliminar</button></div>`
    ]), 'Sem manutenções registadas.');
  },

  form(id) {
    const v = id ? DB.get('viaturas', id) : { estado: 'Ativa', combustivel: 'Gasóleo' };
    const funcs = [['', '— Escolher da lista de funcionários —'], ...DB.list('funcionarios').filter(f => f.ativo).map(f => [f.nome, `${f.nome} (${f.cargo})`])];
    const corpo =
      UI.grupo('Identificação',
        UI.campo('Marca', 'marca', v.marca, { req: true, ph: 'Ex.: Toyota' }) + UI.campo('Modelo', 'modelo', v.modelo, { req: true, ph: 'Ex.: Hiace' }) +
        UI.campo('Matrícula', 'matricula', v.matricula, { req: true, ph: 'Ex.: LD-12-34-AB' }) + UI.campo('Ano', 'ano', v.ano, { tipo: 'number', min: 1950 }) +
        UI.campo('Cor', 'cor', v.cor) + UI.campo('Nº de lugares (crianças)', 'lugares', v.lugares, { tipo: 'number', min: 0, req: true }) +
        UI.campo('Combustível', 'combustivel', v.combustivel, { tipo: 'select', opcoes: this.COMBUSTIVEL }) +
        UI.campo('Nº do chassi', 'chassi', v.chassi) + UI.campo('Quilometragem atual', 'km', v.km, { tipo: 'number', min: 0 }) +
        UI.campo('Estado', 'estado', v.estado, { tipo: 'select', opcoes: this.ESTADOS })) +
      UI.grupo('Motorista habitual',
        UI.campo('Funcionário', '_func', '', { tipo: 'select', opcoes: funcs }) +
        UI.campo('Nome do motorista', 'motorista', v.motorista) + UI.campo('Telefone do motorista', 'telefoneMotorista', v.telefoneMotorista, { tipo: 'tel' })) +
      UI.grupo('Documentos',
        UI.campo('Seguradora', 'seguradora', v.seguradora) + UI.campo('Nº da apólice', 'apolice', v.apolice) +
        UI.campo('Seguro válido até', 'seguroValidade', v.seguroValidade, { tipo: 'date' }) +
        UI.campo('Inspeção válida até', 'inspecaoValidade', v.inspecaoValidade, { tipo: 'date' }) +
        UI.campo('Licença de transporte válida até', 'licencaValidade', v.licencaValidade, { tipo: 'date' }) +
        UI.campo('Proprietário (livrete)', 'proprietario', v.proprietario, { ph: 'Ex.: a própria creche, aluguer…' })) +
      UI.grupo('Outros', UI.campo('Observações', 'obs', v.obs, { tipo: 'textarea', largo: true }));
    UI.modal(id ? 'Editar viatura' : 'Nova viatura', corpo, {
      largo: true,
      aoAbrir: f => {
        f.elements._func.addEventListener('change', () => {
          const fu = DB.list('funcionarios').find(x => x.nome === f.elements._func.value);
          if (fu) { f.elements.motorista.value = fu.nome; f.elements.telefoneMotorista.value = fu.telefone || ''; }
        });
      },
      onSubmit: d => {
        d.matricula = d.matricula.toUpperCase();
        if (DB.list('viaturas').some(x => x.matricula === d.matricula && x.id !== id)) { UI.toast('Já existe uma viatura com essa matrícula.', 'erro'); return false; }
        if (id) DB.update('viaturas', id, d); else DB.insert('viaturas', d);
        UI.toast('Viatura guardada.'); App.render();
      }
    });
  },

  ver(id) {
    const v = DB.get('viaturas', id); if (!v) return;
    const linha = (k, x) => x ? `<div><span>${UI.esc(k)}</span><strong>${UI.esc(x)}</strong></div>` : '';
    const rs = this.rotasDa(id), man = DB.list('manutencoes').filter(m => m.viaturaId === id);
    const nCriancas = DB.list('criancas').filter(c => c.ativo && c.transporte?.usa && rs.some(r => r.id === c.transporte.rotaId)).length;
    const a = this.alertasViatura(v);
    UI.modal('Ficha da viatura', `<div class="ficha-topo"><div class="avatar">🚐</div><div><h2>${UI.esc(v.marca)} ${UI.esc(v.modelo)}</h2>
        <p>${UI.esc(v.matricula)} · ${UI.esc([v.ano, v.cor, v.combustivel].filter(Boolean).join(' · '))}</p>
        <p>${UI.badge(v.estado, { Ativa: 'verde', 'Em manutenção': 'amarelo', Inativa: 'cinza' }[v.estado])} ${a.map(([t, c]) => UI.badge(t, c)).join(' ')}</p></div></div>
      <div class="ficha-colunas">
        <div class="ficha-bloco"><h4>Dados</h4><div class="ficha">${linha('Lugares', v.lugares)}${linha('Chassi', v.chassi)}${linha('Quilometragem', v.km ? Number(v.km).toLocaleString('pt-PT') + ' km' : '')}${linha('Proprietário', v.proprietario)}</div></div>
        <div class="ficha-bloco"><h4>Motorista e rotas</h4><div class="ficha">${linha('Motorista', v.motorista)}${linha('Telefone', v.telefoneMotorista)}${linha('Rotas', rs.map(r => r.nome).join(', ') || 'Nenhuma')}${linha('Crianças transportadas', String(nCriancas))}</div></div>
        <div class="ficha-bloco"><h4>Documentos</h4><div class="ficha">${linha('Seguradora', v.seguradora)}${linha('Apólice', v.apolice)}${linha('Seguro até', UI.data(v.seguroValidade))}${linha('Inspeção até', UI.data(v.inspecaoValidade))}${linha('Licença até', UI.data(v.licencaValidade))}</div></div>
      </div>
      <div><h4>Manutenções e abastecimentos (total ${UI.money(Util.soma(man, 'custo'))})</h4>${this.tabelaManutencoes(man)}</div>
      ${v.obs ? `<p class="nota">${UI.esc(v.obs)}</p>` : ''}`, {
      largo: true,
      rodape: `${UI.btnWa(v.telefoneMotorista, '', 'WhatsApp do motorista')}<button type="button" class="btn perigo" onclick="Via.eliminar('${id}')">Eliminar</button><button type="button" class="btn" onclick="Via.formManutencao('${id}')">+ Manutenção</button><button type="button" class="btn" onclick="Via.form('${id}')">Editar</button>`
    });
  },

  eliminar(id) {
    const rs = this.rotasDa(id);
    if (rs.length) { UI.toast(`Esta viatura está na rota ${rs.map(r => r.nome).join(', ')}. Mude a rota primeiro.`, 'erro'); return; }
    UI.confirmar('Eliminar esta viatura? Se só deixou de ser usada, prefira editar e pôr o estado "Inativa".', () => { DB.remove('viaturas', id); UI.toast('Viatura eliminada.'); App.render(); }, 'Eliminar');
  },

  formManutencao(viaturaId, id) {
    const m = id ? DB.get('manutencoes', id) : { viaturaId: viaturaId || '', data: Util.hoje(), tipo: 'Abastecimento' };
    const v = DB.get('viaturas', m.viaturaId);
    const opc = [['', '— Selecione —'], ...DB.list('viaturas').map(x => [x.id, `${x.marca} ${x.modelo} — ${x.matricula}`])];
    UI.modal(id ? 'Editar manutenção' : 'Manutenção / abastecimento', `<div class="grade">
      ${UI.campo('Viatura', 'viaturaId', m.viaturaId, { tipo: 'select', opcoes: opc, req: true, largo: true })}
      ${UI.campo('Data', 'data', m.data, { tipo: 'date', req: true })}
      ${UI.campo('Tipo', 'tipo', m.tipo, { tipo: 'select', opcoes: this.TIPOS_MAN })}
      ${UI.campo('Descrição', 'descricao', m.descricao, { largo: true, ph: 'Ex.: 40 litros de gasóleo, troca de pastilhas…' })}
      ${UI.campo(`Custo (${DB.data.config.moeda})`, 'custo', m.custo, { tipo: 'number', min: 0, req: true })}
      ${UI.campo('Quilometragem', 'km', m.km || (v && v.km) || '', { tipo: 'number', min: 0 })}
      ${UI.campo('Oficina / posto', 'oficina', m.oficina, { largo: true })}
      ${id ? '' : UI.campo('Lançar como despesa na Tesouraria', '_despesa', true, { tipo: 'checkbox', largo: true })}
      ${id ? '' : UI.campo('Colocar a viatura "Em manutenção"', '_parar', false, { tipo: 'checkbox', largo: true })}</div>`, {
      onSubmit: (d, f) => {
        if (!d.viaturaId) { UI.toast('Selecione a viatura.', 'erro'); return false; }
        const vi = DB.get('viaturas', d.viaturaId);
        if (id) DB.update('manutencoes', id, d);
        else {
          const reg = DB.insert('manutencoes', { ...d, registadoPor: App.user.nome });
          if (f.elements._despesa.checked && d.custo > 0) {
            const desp = DB.insert('despesas', { data: d.data, descricao: `${d.tipo} — ${vi.marca} ${vi.modelo} (${vi.matricula})${d.descricao ? ': ' + d.descricao : ''}`, categoria: d.tipo === 'Abastecimento' ? 'Combustível' : 'Manutenção', valor: d.custo, fornecedor: d.oficina || '', metodo: 'Numerário', registadoPor: App.user.nome });
            DB.update('manutencoes', reg.id, { despesaId: desp.id });
          }
          if (f.elements._parar.checked) vi.estado = 'Em manutenção';
        }
        if (d.km && Number(d.km) > Number(vi.km || 0)) vi.km = d.km;
        DB.save(); UI.toast('Registo guardado.'); App.render();
      }
    });
  },
  eliminarManutencao(id) {
    UI.confirmar('Eliminar este registo? A despesa lançada na Tesouraria (se houver) mantém-se.', () => { DB.remove('manutencoes', id); App.render(); }, 'Eliminar');
  }
};

Pages.viaturas = { titulo: 'Viaturas', icone: '🚌', area: 'administracao', render: el => Via.render(el) };
