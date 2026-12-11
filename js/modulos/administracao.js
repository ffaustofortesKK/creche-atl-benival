/* =========================================================
   MÓDULO ADMINISTRAÇÃO
   Crianças (cadastro completo), Entradas e Saídas, Transporte, Reclamações
   ========================================================= */

const Adm = {
  filtro: { q: '', turma: '', estado: 'ativos' },
  dataPres: null,
  filtroRec: '',
  PARENTESCOS: ['Mãe', 'Pai', 'Avó', 'Avô', 'Tia', 'Tio', 'Irmã', 'Irmão', 'Tutor(a)', 'Outro'],
  SANGUE: ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'],

  nome(id) { const c = DB.get('criancas', id); return c ? c.nome : '(removida)'; },
  contacto(c) { const e = c.encarregado1 || {}; return e.whatsapp || e.telefone || (c.encarregado2 || {}).whatsapp || (c.encarregado2 || {}).telefone || ''; },

  estadoSeguro(c) {
    if (!c.seguro || !c.seguro.tem) return ['Sem seguro', 'cinza'];
    if (!c.seguro.validade) return ['Com seguro', 'verde'];
    const d = Util.diffDias(Util.hoje(), c.seguro.validade);
    if (d < 0) return ['Seguro expirado', 'vermelho'];
    if (d <= 30) return [`Expira em ${d} dias`, 'amarelo'];
    return ['Seguro ativo', 'verde'];
  },
  alertasSeguro() { return DB.list('criancas').filter(c => c.ativo && ['vermelho', 'amarelo'].includes(this.estadoSeguro(c)[1])); },

  // Pessoas autorizadas a entregar/recolher a criança
  autorizados(c) {
    const l = [];
    [c.encarregado1, c.encarregado2].forEach(e => { if (e && e.nome) l.push(`${e.nome}${e.parentesco ? ' (' + e.parentesco + ')' : ''}`); });
    String(c.autorizados || '').split('\n').map(s => s.trim()).filter(Boolean).forEach(s => l.push(s));
    if (c.transporte && c.transporte.usa) { const r = DB.get('rotas', c.transporte.rotaId); if (r) l.push(`Transporte — ${r.motorista || r.nome}`); }
    return l;
  },

  /* ================= CRIANÇAS ================= */
  renderCriancas(el) {
    const f = this.filtro, turmas = DB.data.config.turmas;
    el.innerHTML = UI.cabecalho('Crianças', 'Cadastro das crianças, encarregados, saúde, seguro e transporte',
      `<button class="btn prim" onclick="Adm.formCrianca()">+ Nova criança</button>`) +
      `<div class="barra">
        <input type="search" placeholder="Pesquisar por nome, encarregado ou telefone…" value="${UI.esc(f.q)}" oninput="Adm.filtro.q=this.value;Adm.listaCriancas()">
        <select onchange="Adm.filtro.turma=this.value;Adm.listaCriancas()"><option value="">Todas as turmas</option>${turmas.map(t => `<option ${t === f.turma ? 'selected' : ''}>${UI.esc(t)}</option>`).join('')}</select>
        <select onchange="Adm.filtro.estado=this.value;Adm.listaCriancas()">${[['ativos', 'Ativas'], ['inativos', 'Inativas'], ['todos', 'Todas']].map(([v, l]) => `<option value="${v}" ${v === f.estado ? 'selected' : ''}>${l}</option>`).join('')}</select>
      </div><div id="lista"></div>`;
    this.listaCriancas();
  },
  listaCriancas() {
    const f = this.filtro, q = f.q.toLowerCase(), atraso = Tes.atrasoPorCrianca();
    const l = DB.list('criancas').filter(c =>
      (f.estado === 'todos' || (f.estado === 'ativos' ? c.ativo : !c.ativo)) && (!f.turma || c.turma === f.turma) &&
      (!q || [c.nome, c.encarregado1?.nome, c.encarregado1?.telefone, c.encarregado2?.nome, c.encarregado2?.telefone].join(' ').toLowerCase().includes(q))
    ).sort((a, b) => a.nome.localeCompare(b.nome));
    document.getElementById('lista').innerHTML = UI.tabela(['Criança', 'Idade', 'Turma', 'Encarregado', 'Seguro', 'Transporte', 'Propinas', ''],
      l.map(c => {
        const e = c.encarregado1 || {}, s = this.estadoSeguro(c), r = c.transporte?.usa ? DB.get('rotas', c.transporte.rotaId) : null, a = atraso[c.id];
        return [
          `<a class="link" onclick="Adm.verCrianca('${c.id}')"><strong>${UI.esc(c.nome)}</strong></a>${c.ativo ? '' : ' ' + UI.badge('Inativa')}`,
          Util.idade(c.dataNasc), UI.esc(c.turma),
          `${UI.esc(e.nome || '—')}<br><small>${UI.esc(e.telefone || '')}</small>`,
          UI.badge(s[0], s[1]), r ? UI.esc(r.nome) : '<span class="suave">Não</span>',
          a ? UI.badge(`${a.n} em atraso`, 'vermelho') : UI.badge('Em dia', 'verde'),
          `<div class="acoes-linha"><button class="btn peq" onclick="Adm.verCrianca('${c.id}')">Ver</button><button class="btn peq" onclick="Adm.formCrianca('${c.id}')">Editar</button></div>`
        ];
      }), 'Nenhuma criança encontrada.');
  },

  formCrianca(id) {
    const c = id ? JSON.parse(JSON.stringify(DB.get('criancas', id))) : {
      ativo: true, dataMatricula: Util.hoje(), propina: DB.data.config.propinaPadrao, turma: DB.data.config.turmas[0],
      encarregado1: { parentesco: 'Mãe' }, encarregado2: { parentesco: 'Pai' }, saude: {}, seguro: { tem: false }, transporte: { usa: false }
    };
    const e1 = c.encarregado1 || {}, e2 = c.encarregado2 || {}, s = c.saude || {}, sg = c.seguro || {}, t = c.transporte || {};
    const enc = (p, e, titulo) => UI.grupo(titulo,
      UI.campo('Nome completo', p + '.nome', e.nome, { req: p === 'encarregado1' }) +
      UI.campo('Parentesco', p + '.parentesco', e.parentesco, { tipo: 'select', opcoes: this.PARENTESCOS }) +
      UI.campo('Telefone', p + '.telefone', e.telefone, { tipo: 'tel', req: p === 'encarregado1' }) +
      UI.campo('WhatsApp', p + '.whatsapp', e.whatsapp, { tipo: 'tel', ph: 'Se diferente do telefone' }) +
      UI.campo('E-mail', p + '.email', e.email, { tipo: 'email' }) +
      UI.campo('Nº do BI', p + '.bi', e.bi) +
      UI.campo('NIF (para faturação)', p + '.nif', e.nif) +
      UI.campo('Profissão', p + '.profissao', e.profissao) +
      UI.campo('Local de trabalho', p + '.localTrabalho', e.localTrabalho, { largo: true }));
    const rotas = [['', '— Sem rota —'], ...DB.list('rotas').map(r => [r.id, `${r.nome} (${UI.num(r.valorMensal)} ${DB.data.config.moeda}/mês)`])];
    const corpo =
      UI.grupo('Dados da criança',
        UI.campo('Nome completo', 'nome', c.nome, { req: true, largo: true }) +
        UI.campo('Data de nascimento', 'dataNasc', c.dataNasc, { tipo: 'date', req: true }) +
        UI.campo('Sexo', 'sexo', c.sexo, { tipo: 'select', opcoes: ['Feminino', 'Masculino'] }) +
        UI.campo('Turma', 'turma', c.turma, { tipo: 'select', opcoes: DB.data.config.turmas }) +
        UI.campo('Data de matrícula', 'dataMatricula', c.dataMatricula, { tipo: 'date', req: true }) +
        UI.campo(`Propina mensal (${DB.data.config.moeda})`, 'propina', c.propina, { tipo: 'number', min: 0, req: true }) +
        UI.campo('Nº do registo / cédula', 'cedula', c.cedula) +
        UI.campo('Morada', 'morada', c.morada, { largo: true })) +
      enc('encarregado1', e1, 'Encarregado de educação principal') +
      enc('encarregado2', e2, 'Segundo encarregado (opcional)') +
      UI.grupo('Pessoas autorizadas a recolher a criança',
        UI.campo('Uma pessoa por linha (nome, parentesco e telefone)', 'autorizados', c.autorizados, { tipo: 'textarea', largo: true, ph: 'Ex.: Maria Mendes (avó) — 924111222' })) +
      UI.grupo('Saúde',
        UI.campo('Tipo sanguíneo', 'saude.tipoSanguineo', s.tipoSanguineo, { tipo: 'select', opcoes: this.SANGUE }) +
        UI.campo('Alergias', 'saude.alergias', s.alergias) +
        UI.campo('Medicação regular', 'saude.medicacao', s.medicacao) +
        UI.campo('Doenças / condições', 'saude.doencas', s.doencas) +
        UI.campo('Hospital / médico de referência', 'saude.hospital', s.hospital) +
        UI.campo('Contacto de emergência', 'saude.contactoEmergencia', s.contactoEmergencia, { tipo: 'tel' }) +
        UI.campo('Vacinas em dia', 'saude.vacinas', s.vacinas, { tipo: 'checkbox' })) +
      UI.grupo('Seguro',
        UI.campo('A criança tem seguro', 'seguro.tem', sg.tem, { tipo: 'checkbox', largo: true }) +
        UI.campo('Seguradora', 'seguro.seguradora', sg.seguradora) +
        UI.campo('Nº da apólice', 'seguro.apolice', sg.apolice) +
        UI.campo('Cobertura', 'seguro.cobertura', sg.cobertura, { ph: 'Ex.: Acidentes pessoais, assistência médica' }) +
        UI.campo('Válido até', 'seguro.validade', sg.validade, { tipo: 'date' }) +
        UI.campo('Contacto da seguradora', 'seguro.contacto', sg.contacto)) +
      UI.grupo('Transporte',
        UI.campo('Usa o transporte da creche', 'transporte.usa', t.usa, { tipo: 'checkbox', largo: true }) +
        UI.campo('Rota', 'transporte.rotaId', t.rotaId, { tipo: 'select', opcoes: rotas }) +
        UI.campo('Paragem / local de recolha', 'transporte.paragem', t.paragem)) +
      `<fieldset class="destaque"><legend>📣 Autorização de publicação no site (obrigatório)</legend>
        <p>O encarregado autoriza que o nome e as fotos de <strong>${UI.esc(c.nome || 'a criança')}</strong> apareçam no site da creche (quadro de honra, galeria, festas)?</p>
        <div class="checks-linha grande"><label><input type="radio" name="_site" value="sim" ${c.autorizaSite === true ? 'checked' : ''} required> Sim, autorizo</label>
        <label><input type="radio" name="_site" value="nao" ${c.autorizaSite === false ? 'checked' : ''}> Não autorizo</label></div>
        <small>Os pais podem mudar esta escolha a qualquer momento na app.</small></fieldset>` +
      UI.grupo('Foto da criança', `<div class="campo largo foto-campo"><div id="foto-previa">${UI.avatar(c, 'avatar grande')}</div>
        <div><input type="file" name="_foto" accept="image/*" capture="environment"><small>A foto aparece no cartão, no posto de entrada e na cantina. Os pais também a podem mudar na app.</small>
        ${c.foto ? `<label class="campo check"><input type="checkbox" name="_semFoto"> Remover a foto</label>` : ''}</div></div>`) +
      UI.grupo('Outros',
        UI.campo('Observações', 'obs', c.obs, { tipo: 'textarea', largo: true }) +
        UI.campo('Criança ativa (frequenta a creche)', 'ativo', c.ativo, { tipo: 'checkbox', largo: true }));

    let novaFoto = null;
    UI.modal(id ? 'Editar criança' : 'Nova criança', corpo, {
      largo: true,
      aoAbrir: f => {
        f.elements._foto.addEventListener('change', async () => {
          try { novaFoto = await UI.foto(f.elements._foto.files[0]); document.getElementById('foto-previa').innerHTML = `<img class="avatar grande com-foto" src="${novaFoto}" alt="">`; }
          catch (e) { UI.toast(e.message, 'erro'); }
        });
      },
      onSubmit: (d, f) => {
        if (d.transporte.usa && !d.transporte.rotaId) { UI.toast('Escolha a rota de transporte.', 'erro'); return false; }
        const site = f.querySelector('input[name="_site"]:checked');
        if (!site) { UI.toast('Indique se o encarregado autoriza a publicação no site.', 'erro'); f.querySelector('fieldset.destaque').scrollIntoView({ block: 'center' }); return false; }
        d.autorizaSite = site.value === 'sim';
        if (novaFoto) d.foto = novaFoto; else if (f.elements._semFoto && f.elements._semFoto.checked) d.foto = '';
        if (id) {
          DB.update('criancas', id, d);
          if (!d.autorizaSite) SiteEscola.retirarCrianca(id);
          if (DB.data.config.faturacaoAuto) Tes.gerarCobrancas(Util.mesAtual());
          UI.toast('Dados atualizados.'); App.render(); return;
        }
        // Registo novo: cria logo o cartão do aluno e o acesso do encarregado à app
        const c = DB.insert('criancas', d);
        Cartao.emitir(c); DB.save();
        if (DB.data.config.faturacaoAuto) Tes.gerarCobrancas(Util.mesAtual());
        setTimeout(() => { App.render(); this.registoConcluido(c.id); }, 0);
      }
    });
  },

  // Depois de registar: mostra o cartão e o acesso do encarregado (com PIN, só desta vez)
  registoConcluido(id) {
    const c = DB.get('criancas', id), blocos = [], vistos = new Set();
    // acesso à app para os DOIS encarregados (cada um com o seu telefone e PIN)
    [c.encarregado1, c.encarregado2].forEach((e, i) => {
      if (!e || !e.nome) return;
      const tel = PaisEscola.telNorm(e.whatsapp || e.telefone);
      if (tel.length !== 9) { blocos.push(`<div class="acesso-enc"><h4>${UI.esc(e.nome)}</h4><p class="suave">Sem telefone válido: crie o acesso depois em Secretaria → App dos encarregados.</p></div>`); return; }
      if (vistos.has(tel)) return; vistos.add(tel);
      const existente = DB.list('acessosPais').find(a => a.telefone === tel && a.ativo !== false);
      if (existente) {
        PaisEscola.sincronizarAcessos(); DB.save();
        blocos.push(`<div class="acesso-enc"><h4>${UI.esc(e.nome)} <small>${UI.esc(e.parentesco || '')}</small></h4><div class="painel-ok">Já usa a app (tem outro filho na creche). ${UI.esc(c.nome)} foi acrescentado(a): entra com o mesmo telefone e PIN.</div></div>`);
        return;
      }
      const r = PaisEscola.gerarAcesso(tel); if (!r) return;
      blocos.push(`<div class="acesso-enc"><h4>${UI.esc(e.nome)} <small>${UI.esc(e.parentesco || (i ? 'Segundo encarregado' : 'Encarregado principal'))}</small></h4>
        <div class="pin-caixa"><small>Telefone ${UI.esc(tel)}</small><strong>${r.pin.replace(/(\d{3})(\d{3})/, '$1 $2')}</strong><small>PIN (só é mostrado agora)</small></div>
        <div class="acoes" style="margin-top:8px">${UI.btnWa(e.whatsapp || e.telefone, PaisEscola.mensagemAcesso(r.enc, r.pin), 'Enviar acesso por WhatsApp')}</div>
        ${PaisEscola.htmlCarta(r.enc, r.pin)}</div>`);
    });
    UI.modal('Registo concluído — ' + c.nome, `<div class="painel-ok">✔ ${UI.esc(c.nome)} foi registado(a). O cartão do aluno foi criado${blocos.length ? ' e os encarregados têm acesso à app' : ''}.</div>
      <div class="registo-grid"><div><h3>🪪 Cartão do aluno</h3>${Cartao.htmlCartao(c)}</div><div><h3>📱 App dos encarregados</h3>${blocos.join('') || '<p class="suave">Sem encarregados com telefone.</p>'}</div></div>`, {
      largo: true, rodape: `<button type="button" class="btn prim" onclick="window.print()">Imprimir cartão e cartas</button>`
    });
  },

  verCrianca(id) {
    const c = DB.get('criancas', id); if (!c) return;
    const e1 = c.encarregado1 || {}, e2 = c.encarregado2 || {}, s = c.saude || {}, sg = c.seguro || {}, es = this.estadoSeguro(c);
    const r = c.transporte?.usa ? DB.get('rotas', c.transporte.rotaId) : null;
    const linha = (k, v) => v ? `<div><span>${UI.esc(k)}</span><strong>${UI.esc(v)}</strong></div>` : '';
    const enc = (e, t) => e.nome ? `<div class="ficha-bloco"><h4>${t}</h4><div class="ficha">${linha('Nome', e.nome)}${linha('Parentesco', e.parentesco)}${linha('Telefone', e.telefone)}${linha('WhatsApp', e.whatsapp)}${linha('E-mail', e.email)}${linha('BI', e.bi)}${linha('NIF', e.nif)}${linha('Profissão', e.profissao)}${linha('Local de trabalho', e.localTrabalho)}</div></div>` : '';
    const cobs = DB.list('cobrancas').filter(x => x.criancaId === id && !x.anulada && !x.pago).sort((a, b) => a.vencimento.localeCompare(b.vencimento));
    const fats = DB.list('faturas').filter(f => f.criancaId === id).sort((a, b) => b.data.localeCompare(a.data)).slice(0, 6);
    const pres = DB.list('presencas').filter(p => p.criancaId === id).sort((a, b) => b.data.localeCompare(a.data)).slice(0, 5);
    const corpo = `
      <div class="ficha-topo">${UI.avatar(c)}<div><h2>${UI.esc(c.nome)}</h2>
        <p>Turma ${UI.esc(c.turma)} · ${Util.idade(c.dataNasc)} · Nasc. ${UI.data(c.dataNasc)} · Matrícula ${UI.data(c.dataMatricula)}</p>
        <p>${UI.badge(es[0], es[1])} ${c.ativo ? UI.badge('Ativa', 'verde') : UI.badge('Inativa')} ${r ? UI.badge('Transporte: ' + r.nome, 'azul') : ''} ${c.autorizaSite === true ? UI.badge('Site: autorizado', 'verde') : c.autorizaSite === false ? UI.badge('Site: não autorizado', 'cinza') : UI.badge('Site: sem resposta', 'amarelo')}</p></div></div>
      <div class="ficha-colunas">
        ${enc(e1, 'Encarregado principal')}${enc(e2, 'Segundo encarregado')}
        <div class="ficha-bloco"><h4>Autorizados a recolher</h4><ul class="lista-simples">${this.autorizados(c).map(a => `<li>${UI.esc(a)}</li>`).join('') || '<li>—</li>'}</ul></div>
        <div class="ficha-bloco"><h4>Saúde</h4><div class="ficha">${linha('Tipo sanguíneo', s.tipoSanguineo)}${linha('Alergias', s.alergias || 'Nenhuma registada')}${linha('Medicação', s.medicacao)}${linha('Doenças', s.doencas)}${linha('Hospital', s.hospital)}${linha('Emergência', s.contactoEmergencia)}${linha('Vacinas em dia', s.vacinas ? 'Sim' : 'Não indicado')}</div></div>
        <div class="ficha-bloco"><h4>Seguro</h4><div class="ficha">${sg.tem ? linha('Seguradora', sg.seguradora) + linha('Apólice', sg.apolice) + linha('Cobertura', sg.cobertura) + linha('Válido até', UI.data(sg.validade)) + linha('Contacto', sg.contacto) : '<div><strong>Sem seguro registado</strong></div>'}</div></div>
        <div class="ficha-bloco"><h4>Transporte</h4><div class="ficha">${r ? linha('Rota', r.nome) + linha('Paragem', c.transporte.paragem) + linha('Motorista', r.motorista) + linha('Valor mensal', UI.num(r.valorMensal) + ' ' + DB.data.config.moeda) : '<div><strong>Não usa transporte</strong></div>'}</div></div>
        <div class="ficha-bloco"><h4>Propinas por pagar</h4>${cobs.length ? `<ul class="lista-simples">${cobs.map(x => `<li>${UI.esc(x.descricao)} — ${UI.money(x.valor)} ${Tes.badgeEstado(x)}</li>`).join('')}</ul>` : '<p class="suave">Tudo pago.</p>'}</div>
        <div class="ficha-bloco"><h4>Últimos pagamentos</h4>${fats.length ? `<ul class="lista-simples">${fats.map(f => `<li>${UI.data(f.data)} · ${UI.esc(f.numero)} · ${UI.money(f.total)}${f.anulada ? ' ' + UI.badge('Anulada') : ''}</li>`).join('')}</ul>` : '<p class="suave">Sem pagamentos.</p>'}</div>
        <div class="ficha-bloco"><h4>Últimas presenças</h4>${pres.length ? `<ul class="lista-simples">${pres.map(p => `<li>${UI.data(p.data)} · entrada ${UI.esc(p.entrada || '—')} · saída ${UI.esc(p.saida || '—')}</li>`).join('')}</ul>` : '<p class="suave">Sem registos.</p>'}</div>
      </div>${c.atualizadoPelosPais ? `<p class="nota">📋 Última atualização feita pelos pais: ${UI.esc({ saude: 'saúde', seguro: 'seguro', autorizados: 'autorizados a recolher' }[c.atualizadoPelosPais.tipo] || '')}, por ${UI.esc(c.atualizadoPelosPais.por)} em ${UI.esc(c.atualizadoPelosPais.em)}.</p>` : ''}${c.obs ? `<p class="nota"><strong>Observações:</strong> ${UI.esc(c.obs)}</p>` : ''}`;
    const rod = `${UI.btnWa(this.contacto(c), '', 'WhatsApp do encarregado')}
      ${App.pode('tesouraria') && cobs.length ? `<button type="button" class="btn" onclick="Tes.receber('${id}')">Receber pagamento</button>` : ''}
      <button type="button" class="btn perigo" onclick="Adm.eliminarCrianca('${id}')">Eliminar</button>
      <button type="button" class="btn" onclick="Adm.formCrianca('${id}')">Editar</button>`;
    UI.modal('Ficha da criança', corpo, { largo: true, rodape: rod });
  },

  eliminarCrianca(id) {
    const c = DB.get('criancas', id);
    UI.confirmar(`Eliminar ${c.nome}? As propinas por pagar e o histórico de presenças também serão apagados. As faturas emitidas mantêm-se. Se a criança apenas deixou a creche, prefira editar e desmarcar "Criança ativa".`, () => {
      DB.data.cobrancas = DB.list('cobrancas').filter(x => !(x.criancaId === id && !x.pago));
      DB.data.presencas = DB.list('presencas').filter(x => x.criancaId !== id);
      DB.remove('criancas', id);
      UI.toast('Criança eliminada.'); App.render();
    }, 'Eliminar');
  },

  /* ================= ENTRADAS E SAÍDAS ================= */
  presenca(cid, data) { return DB.list('presencas').find(p => p.criancaId === cid && p.data === data); },
  renderPresencas(el) {
    const d = this.dataPres || Util.hoje();
    const cs = DB.list('criancas').filter(c => c.ativo).sort((a, b) => a.nome.localeCompare(b.nome));
    const regs = cs.map(c => ({ c, p: this.presenca(c.id, d) }));
    const presentes = regs.filter(x => x.p && x.p.entrada && !x.p.saida).length, sairam = regs.filter(x => x.p && x.p.saida).length;
    el.innerHTML = UI.cabecalho('Entradas e Saídas', 'Registo diário de quem entrega e quem recolhe cada criança',
      `<input type="date" value="${d}" onchange="Adm.dataPres=this.value;App.render()">`) +
      `<div class="kpis">${UI.cartao('Na creche agora', presentes, '', 'verde')}${UI.cartao('Já saíram', sairam)}${UI.cartao('Ainda não chegaram', regs.length - presentes - sairam, '', 'amarelo')}${UI.cartao('Total de crianças ativas', regs.length)}</div>` +
      UI.tabela(['Criança', 'Turma', 'Entrada', 'Saída', 'Estado', ''], regs.map(({ c, p }) => {
        const est = !p || !p.entrada ? UI.badge('Ausente', 'cinza') : p.saida ? UI.badge('Saiu', 'azul') : UI.badge('Presente', 'verde');
        return [
          `<strong>${UI.esc(c.nome)}</strong>${c.saude?.alergias ? `<br><small class="txt-vermelho">Alergia: ${UI.esc(c.saude.alergias)}</small>` : ''}`,
          UI.esc(c.turma),
          p && p.entrada ? `${UI.esc(p.entrada)}<br><small>${UI.esc(p.entreguePor || '')}${p.viaTransporte ? ' · transporte' : ''}</small>` : '—',
          p && p.saida ? `${UI.esc(p.saida)}<br><small>${UI.esc(p.recolhidoPor || '')}</small>${p.naoAutorizado ? '<br>' + UI.badge('Pessoa não autorizada', 'vermelho') : ''}` : '—',
          est,
          `<div class="acoes-linha">${!p || !p.entrada ? `<button class="btn prim peq" onclick="Adm.registo('${c.id}','entrada')">Entrada</button>` : ''}
           ${p && p.entrada && !p.saida ? `<button class="btn peq" onclick="Adm.registo('${c.id}','saida')">Saída</button>` : ''}
           ${p ? `<button class="btn peq" onclick="Adm.registo('${c.id}','${p.saida ? 'saida' : 'entrada'}')">Corrigir</button>` : ''}
           <button class="btn peq" onclick="Adm.historico('${c.id}')">Histórico</button></div>`
        ];
      }), 'Não há crianças ativas registadas.');
  },
  registo(cid, tipo) {
    const c = DB.get('criancas', cid), d = this.dataPres || Util.hoje(), p = this.presenca(cid, d) || {};
    const ent = tipo === 'entrada', quem = ent ? p.entreguePor : p.recolhidoPor;
    const lista = this.autorizados(c);
    const naLista = !quem || lista.includes(quem);
    const opcoes = [...lista.map(a => [a, a]), ['__outro', 'Outra pessoa (não está na lista)']];
    const corpo = `<p><strong>${UI.esc(c.nome)}</strong> · ${UI.data(d)}</p><div class="grade">
      ${UI.campo(ent ? 'Hora de entrada' : 'Hora de saída', 'hora', (ent ? p.entrada : p.saida) || Util.agora(), { tipo: 'time', req: true })}
      ${UI.campo(ent ? 'Entregue por' : 'Recolhido por', '_quem', naLista ? quem : '__outro', { tipo: 'select', opcoes })}
      ${UI.campo('Nome e contacto (se outra pessoa)', '_outro', naLista ? '' : quem, { largo: true })}
      ${ent ? UI.campo('Chegou no transporte da creche', 'viaTransporte', p.viaTransporte, { tipo: 'checkbox', largo: true }) : ''}
      ${UI.campo('Observações', 'obs', ent ? p.obsEntrada : p.obsSaida, { largo: true, ph: ent ? 'Ex.: chegou com febre ligeira' : '' })}</div>
      ${!ent ? '<p class="nota">Só entregue a criança a pessoas autorizadas. Se for outra pessoa, confirme primeiro com o encarregado.</p>' : ''}`;
    UI.modal(ent ? 'Registar entrada' : 'Registar saída', corpo, {
      onSubmit: (dados, form) => {
        const sel = form.elements._quem.value, outro = form.elements._outro.value.trim();
        if (sel === '__outro' && !outro) { UI.toast('Indique o nome de quem ' + (ent ? 'entregou' : 'recolheu') + '.', 'erro'); return false; }
        const nomeQuem = sel === '__outro' ? outro : sel;
        let reg = this.presenca(cid, d);
        if (!reg) reg = DB.insert('presencas', { criancaId: cid, data: d });
        if (ent) Object.assign(reg, { entrada: dados.hora, entreguePor: nomeQuem, viaTransporte: dados.viaTransporte, obsEntrada: dados.obs });
        else {
          if (reg.entrada && dados.hora < reg.entrada) { UI.toast('A hora de saída é anterior à entrada.', 'erro'); return false; }
          Object.assign(reg, { saida: dados.hora, recolhidoPor: nomeQuem, naoAutorizado: sel === '__outro', obsSaida: dados.obs });
        }
        reg.registadoPor = App.user.nome; DB.save();
        UI.toast(ent ? 'Entrada registada.' : 'Saída registada.');
        App.render();
      }
    });
  },
  historico(cid) {
    const l = DB.list('presencas').filter(p => p.criancaId === cid).sort((a, b) => b.data.localeCompare(a.data)).slice(0, 60);
    UI.modal('Histórico — ' + this.nome(cid), UI.tabela(['Data', 'Entrada', 'Entregue por', 'Saída', 'Recolhido por'],
      l.map(p => [UI.data(p.data), UI.esc(p.entrada || '—'), UI.esc(p.entreguePor || ''), UI.esc(p.saida || '—'), UI.esc(p.recolhidoPor || '') + (p.naoAutorizado ? ' ' + UI.badge('Não autorizado', 'vermelho') : '')]),
      'Sem registos de presença.'), { largo: true });
  },

  /* ================= TRANSPORTE ================= */
  renderTransporte(el) {
    const cs = DB.list('criancas').filter(c => c.ativo && c.transporte?.usa);
    el.innerHTML = UI.cabecalho('Transporte', 'Rotas, motoristas, viaturas e crianças que usam o transporte',
      `<a class="btn" href="#/viaturas">🚌 Viaturas</a><button class="btn prim" onclick="Adm.formRota()">+ Nova rota</button>`) +
      `<div class="kpis">${UI.cartao('Rotas', DB.list('rotas').length)}${UI.cartao('Crianças no transporte', cs.length, '', 'azul')}${UI.cartao('Receita mensal prevista', UI.money(cs.reduce((s, c) => s + Number(DB.get('rotas', c.transporte.rotaId)?.valorMensal || 0), 0)), '', 'verde')}</div>` +
      UI.tabela(['Rota', 'Motorista', 'Viatura', 'Horário', 'Ocupação', 'Valor mensal', ''], DB.list('rotas').map(r => {
        const n = cs.filter(c => c.transporte.rotaId === r.id).length, vi = DB.get('viaturas', r.viaturaId), cap = Number(r.capacidade) || Number(vi && vi.lugares) || 0;
        return [`<strong>${UI.esc(r.nome)}</strong><br><small>${UI.esc(r.paragens || '')}</small>`,
          `${UI.esc(r.motorista)}<br><small>${UI.esc(r.telefoneMotorista || '')}</small>`,
          vi ? `<a class="link" onclick="Via.ver('${vi.id}')">${UI.esc(vi.marca + ' ' + vi.modelo)}</a><br><small>${UI.esc(vi.matricula)}</small>${Via.alertasViatura(vi).length ? '<br>' + UI.badge('Documentos em alerta', 'vermelho') : ''}` : '<span class="suave">Sem viatura</span>', UI.esc(r.horario || ''),
          cap ? `${n} / ${cap} ${n > cap ? UI.badge('Lotado', 'vermelho') : ''}` : n, UI.money(r.valorMensal),
          `<div class="acoes-linha"><button class="btn peq" onclick="Adm.criancasRota('${r.id}')">Crianças</button><button class="btn peq" onclick="Adm.formRota('${r.id}')">Editar</button><button class="btn peq perigo" onclick="Adm.eliminarRota('${r.id}')">Eliminar</button></div>`];
      }), 'Ainda não há rotas registadas.') +
      `<p class="nota">Os pagamentos do transporte são cobrados automaticamente todos os meses às crianças que usam uma rota, e aparecem na Tesouraria.</p>`;
  },
  formRota(id) {
    const r = id ? DB.get('rotas', id) : {};
    UI.modal(id ? 'Editar rota' : 'Nova rota', `<div class="grade">
      ${UI.campo('Nome da rota', 'nome', r.nome, { req: true })}
      ${UI.campo(`Valor mensal (${DB.data.config.moeda})`, 'valorMensal', r.valorMensal, { tipo: 'number', min: 0, req: true })}
      ${UI.campo('Motorista', 'motorista', r.motorista, { req: true })}
      ${UI.campo('Telefone do motorista', 'telefoneMotorista', r.telefoneMotorista, { tipo: 'tel' })}
      ${UI.campo('Viatura', 'viaturaId', r.viaturaId, { tipo: 'select', opcoes: Via.opcoes(), ajuda: 'Registe as viaturas em Secretaria → Viaturas' })}
      ${UI.campo('Capacidade (lugares)', 'capacidade', r.capacidade, { tipo: 'number', min: 0, ajuda: 'Vazio = lugares da viatura' })}
      ${UI.campo('Horário (ida / volta)', 'horario', r.horario, { ph: '07:00 / 17:30' })}
      ${UI.campo('Paragens', 'paragens', r.paragens, { tipo: 'textarea', largo: true })}</div>`, {
      aoAbrir: f => {
        f.elements.viaturaId.addEventListener('change', () => {
          const v = DB.get('viaturas', f.elements.viaturaId.value); if (!v) return;
          if (!f.elements.motorista.value && v.motorista) f.elements.motorista.value = v.motorista;
          if (!f.elements.telefoneMotorista.value && v.telefoneMotorista) f.elements.telefoneMotorista.value = v.telefoneMotorista;
        });
      },
      onSubmit: d => { if (id) DB.update('rotas', id, d); else DB.insert('rotas', d); UI.toast('Rota guardada.'); App.render(); }
    });
  },
  criancasRota(id) {
    const r = DB.get('rotas', id), l = DB.list('criancas').filter(c => c.ativo && c.transporte?.usa && c.transporte.rotaId === id);
    UI.modal('Crianças — ' + r.nome, UI.tabela(['Criança', 'Paragem', 'Encarregado', 'Contacto'],
      l.map(c => [UI.esc(c.nome), UI.esc(c.transporte.paragem || ''), UI.esc(c.encarregado1?.nome || ''), UI.btnWa(this.contacto(c), '', this.contacto(c) || 'WhatsApp')]), 'Nenhuma criança nesta rota.'), { largo: true });
  },
  eliminarRota(id) {
    const n = DB.list('criancas').filter(c => c.transporte?.usa && c.transporte.rotaId === id).length;
    if (n) { UI.toast(`Há ${n} criança(s) nesta rota. Mude-as de rota primeiro.`, 'erro'); return; }
    UI.confirmar('Eliminar esta rota?', () => { DB.remove('rotas', id); App.render(); }, 'Eliminar');
  },

  /* ================= RECLAMAÇÕES (caixa de correio) ================= */
  renderReclamacoes(el) {
    const cfg = DB.data.config;
    const l = DB.list('reclamacoes').filter(r => !this.filtroRec || r.estado === this.filtroRec).sort((a, b) => b.data.localeCompare(a.data));
    const cont = e => DB.list('reclamacoes').filter(r => r.estado === e).length;
    const linkPais = UI.waLink(cfg.whatsapp, `Olá ${cfg.nome}, gostaria de deixar uma reclamação/sugestão:`);
    el.innerHTML = UI.cabecalho('Caixa de reclamações', 'Reclamações e sugestões dos pais, recebidas pelo site, WhatsApp, presencialmente ou por e-mail',
      `<button class="btn prim" onclick="Adm.formReclamacao()">+ Nova reclamação</button>`) +
      `<div class="caixa-wa"><div><strong>WhatsApp da creche para reclamações:</strong> ${UI.esc(cfg.whatsapp || 'não configurado')}<br>
        <small>Partilhe este link com os pais. Ao abrir, o WhatsApp já vem com a mensagem pronta para a creche.</small><br>
        <code id="link-pais">${UI.esc(linkPais || 'Configure o número em Administrador → Configurações')}</code></div>
        ${linkPais ? `<button class="btn" onclick="Adm.copiarLink()">Copiar link</button>` : ''}</div>` +
      `<div class="kpis">${UI.cartao('Abertas', cont('Aberta'), '', 'vermelho')}${UI.cartao('Em análise', cont('Em análise'), '', 'amarelo')}${UI.cartao('Resolvidas', cont('Resolvida'), '', 'verde')}</div>
      <div class="barra"><select onchange="Adm.filtroRec=this.value;App.render()">${[['', 'Todos os estados'], ['Aberta', 'Abertas'], ['Em análise', 'Em análise'], ['Resolvida', 'Resolvidas']].map(([v, t]) => `<option value="${v}" ${v === this.filtroRec ? 'selected' : ''}>${t}</option>`).join('')}</select></div>` +
      UI.tabela(['Data', 'Encarregado', 'Criança', 'Canal', 'Assunto', 'Estado', ''], l.map(r => [
        UI.data(r.data), `${UI.esc(r.encarregado)}<br><small>${UI.esc(r.telefone || '')}</small>`, r.criancaId ? UI.esc(this.nome(r.criancaId)) : '—', UI.esc(r.canal),
        `${r.tipoMensagem ? UI.badge(r.tipoMensagem, r.tipoMensagem === 'Sugestão' ? 'azul' : 'amarelo') + ' ' : ''}<strong>${UI.esc(r.assunto)}</strong><br><small>${UI.esc(r.descricao)}</small>${r.resposta ? `<br><small class="txt-verde">Resposta: ${UI.esc(r.resposta)}</small>` : ''}`,
        UI.badge(r.estado, { Aberta: 'vermelho', 'Em análise': 'amarelo', Resolvida: 'verde' }[r.estado]),
        `<div class="acoes-linha">${UI.btnWa(r.telefone, r.resposta ? `Olá ${r.encarregado}, sobre a sua mensagem "${r.assunto}": ${r.resposta}\n\n${cfg.nome}` : `Olá ${r.encarregado}, recebemos a sua mensagem sobre "${r.assunto}". ${cfg.nome}`, 'Responder')}
         <button class="btn peq" onclick="Adm.formReclamacao('${r.id}')">Editar</button><button class="btn peq perigo" onclick="Adm.eliminarReclamacao('${r.id}')">Eliminar</button></div>`
      ]), 'Sem reclamações.');
  },
  copiarLink() {
    const t = document.getElementById('link-pais').textContent;
    if (navigator.clipboard) navigator.clipboard.writeText(t).then(() => UI.toast('Link copiado.'), () => UI.toast('Selecione e copie o link manualmente.', 'erro'));
    else UI.toast('Selecione e copie o link manualmente.', 'erro');
  },
  formReclamacao(id) {
    const r = id ? DB.get('reclamacoes', id) : { data: Util.hoje(), canal: 'WhatsApp', estado: 'Aberta' };
    UI.modal(id ? 'Editar reclamação' : 'Nova reclamação', `<div class="grade">
      ${UI.campo('Data', 'data', r.data, { tipo: 'date', req: true })}
      ${UI.campo('Canal', 'canal', r.canal, { tipo: 'select', opcoes: ['WhatsApp', 'Presencial', 'Telefone', 'E-mail', 'Caixa de sugestões', 'Site'] })}
      ${UI.campo('Criança (opcional)', 'criancaId', r.criancaId, { tipo: 'select', opcoes: UI.opcoesCriancas() })}
      ${UI.campo('Nome do encarregado', 'encarregado', r.encarregado, { req: true })}
      ${UI.campo('Telefone / WhatsApp', 'telefone', r.telefone, { tipo: 'tel' })}
      ${UI.campo('Assunto', 'assunto', r.assunto, { req: true })}
      ${UI.campo('Descrição', 'descricao', r.descricao, { tipo: 'textarea', largo: true, req: true })}
      ${UI.campo('Estado', 'estado', r.estado, { tipo: 'select', opcoes: ['Aberta', 'Em análise', 'Resolvida'] })}
      ${UI.campo('Resposta / solução', 'resposta', r.resposta, { tipo: 'textarea', largo: true })}</div>`, {
      aoAbrir: form => {
        const sel = form.elements.criancaId;
        sel.addEventListener('change', () => {
          const c = DB.get('criancas', sel.value); if (!c) return;
          if (!form.elements.encarregado.value) form.elements.encarregado.value = c.encarregado1?.nome || '';
          if (!form.elements.telefone.value) form.elements.telefone.value = this.contacto(c);
        });
      },
      onSubmit: d => { d.atualizadoPor = App.user.nome; if (id) DB.update('reclamacoes', id, d); else DB.insert('reclamacoes', d); UI.toast('Reclamação guardada.'); App.render(); }
    });
  },
  eliminarReclamacao(id) { UI.confirmar('Eliminar esta reclamação?', () => { DB.remove('reclamacoes', id); App.render(); }, 'Eliminar'); }
};

Pages.criancas = { titulo: 'Crianças', icone: '👶', area: 'administracao', render: el => Adm.renderCriancas(el) };
Pages.presencas = { titulo: 'Entradas e Saídas', icone: '🕘', area: 'administracao', render: el => Adm.renderPresencas(el) };
Pages.transporte = { titulo: 'Transporte', icone: '🚐', area: 'administracao', render: el => Adm.renderTransporte(el) };
Pages.reclamacoes = { titulo: 'Reclamações', icone: '✉️', area: 'administracao', render: el => Adm.renderReclamacoes(el) };
