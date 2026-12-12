/* =========================================================
   ACADÉMICO — ano letivo, turmas, disciplinas, professores,
   horários, provas, pautas (notas), boletins e matrículas.
   A Secretaria e o Administrador veem tudo; o Professor vê só as
   turmas e disciplinas que lhe foram atribuídas e lança as notas,
   que entram logo nas pautas, nos boletins e na app dos pais.
   ========================================================= */
const DIAS = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta'];
const TEMPOS_PADRAO = ['07:00–07:45', '07:50–08:35', '08:40–09:25', '09:45–10:30', '10:35–11:20', '11:25–12:10'];

const Acad = {
  filtroPauta: { turma: '', disc: '', tri: '' },
  filtroProvas: { turma: '', tri: '' },
  turmaHorario: '',
  turmaBoletim: '',

  /* ---------- Básico ---------- */
  cfg() { return DB.data.config; },
  anoPadrao() { const d = new Date(), y = d.getFullYear(); return d.getMonth() >= 8 ? `${y}/${y + 1}` : `${y - 1}/${y}`; },
  ano() { return this.cfg().anoLetivo || this.anoPadrao(); },
  tri() { return Number(this.cfg().trimestreAtual) || 1; },
  escala(classe) { return Notas.escala(classe, this.cfg().escalas); },
  ehProf() { return !!(App.user && App.user.perfil === 'professor'); },
  meuFunc() { return this.ehProf() ? App.user.funcionarioId || '__nenhum__' : null; },
  nomeFunc(id) { const f = DB.get('funcionarios', id); return f ? f.nome : '—'; },
  nomeDisc(id) { const d = DB.get('disciplinas', id); return d ? d.nome : '—'; },
  turmas(ano) { ano = ano || this.ano(); return DB.list('turmas').filter(t => t.anoLetivo === ano).sort((a, b) => this.ordemClasse(a.classe) - this.ordemClasse(b.classe) || a.nome.localeCompare(b.nome)); },
  turma(nome, ano) { return this.turmas(ano).find(t => t.nome === nome); },
  classeDe(turmaNome) { const t = this.turma(turmaNome); return t ? t.classe : ''; },
  ordemClasse(c) { const i = Notas.CLASSES.findIndex(x => x[0] === c); return i < 0 ? 99 : i; },
  proximaClasse(c) { const i = Notas.CLASSES.findIndex(x => x[0] === c); return i >= 0 && i < Notas.CLASSES.length - 1 ? Notas.CLASSES[i + 1][0] : ''; },
  alunos(turmaNome) { return DB.list('criancas').filter(c => c.ativo && c.turma === turmaNome).sort((a, b) => a.nome.localeCompare(b.nome)); },
  disciplinasDa(classe) { return DB.list('disciplinas').filter(d => d.ativa !== false && (!d.classes || !d.classes.length || d.classes.includes(classe))).sort((a, b) => (a.ordem || 0) - (b.ordem || 0) || a.nome.localeCompare(b.nome)); },
  professores() { return DB.list('funcionarios').filter(f => f.ativo !== false && /prof|educador|docente/i.test((f.cargo || '') + ' ' + (f.departamento || ''))).sort((a, b) => a.nome.localeCompare(b.nome)); },
  // atribuições (professor ↔ turma ↔ disciplina) do ano; o professor só vê as suas
  atrib(filtro = {}) {
    const me = this.meuFunc();
    return DB.list('atribuicoes').filter(a => a.anoLetivo === this.ano() && (!me || a.funcionarioId === me) &&
      (!filtro.turma || a.turma === filtro.turma) && (!filtro.disc || a.disciplinaId === filtro.disc));
  },
  profDe(turma, disc) { const a = DB.list('atribuicoes').find(x => x.anoLetivo === this.ano() && x.turma === turma && x.disciplinaId === disc); return a ? a.funcionarioId : ''; },
  // turmas e disciplinas que o utilizador pode ver/lançar
  minhasTurmas() { return this.ehProf() ? [...new Set(this.atrib().map(a => a.turma))].map(n => this.turma(n)).filter(Boolean) : this.turmas(); },
  minhasDisc(turma) {
    if (this.ehProf()) return this.atrib({ turma }).map(a => DB.get('disciplinas', a.disciplinaId)).filter(Boolean);
    return this.disciplinasDa(this.classeDe(turma));
  },
  podeLancar(turma, disc) { return !this.ehProf() || this.atrib({ turma, disc }).length > 0; },
  // config.turmas (usado nas fichas, eventos, avisos) = turmas do ano letivo atual
  sincronizarTurmas() {
    const l = this.turmas().map(t => t.nome);
    if (l.length) DB.data.config.turmas = l;
  },
  provas(f = {}) {
    return DB.list('provas').filter(p => p.anoLetivo === this.ano() && (!f.turma || p.turma === f.turma) && (!f.disc || p.disciplinaId === f.disc) && (!f.tri || Number(p.trimestre) === Number(f.tri)) && this.podeLancar(p.turma, p.disciplinaId))
      .sort((a, b) => (a.data || '').localeCompare(b.data || ''));
  },
  notasDaProva(id) { return DB.list('notasProvas').filter(n => n.provaId === id); },
  estadoProva(p) {
    if ((p.data || '') > Util.hoje()) return ['Marcada', 'azul'];
    const total = this.alunos(p.turma).length, lancadas = this.notasDaProva(p.id).length;
    if (!total) return ['Sem alunos', 'cinza'];
    if (lancadas >= total) return ['Notas lançadas', 'verde'];
    return [`Por lançar (${total - lancadas})`, 'amarelo'];
  },

  /* ---------- Dados iniciais (disciplinas e turmas de exemplo) ---------- */
  prepararBase() {
    const cfg = DB.data.config;
    if (!cfg.anoLetivo) cfg.anoLetivo = this.anoPadrao();
    if (!cfg.trimestreAtual) cfg.trimestreAtual = 1;
    if (!cfg.escalas) cfg.escalas = { ...Notas.ESCALAS };
    if (!cfg.tempos) cfg.tempos = TEMPOS_PADRAO.slice();
    if (cfg.negativasTransitar == null) cfg.negativasTransitar = 2;
    if (!DB.list('disciplinas').length && !cfg.disciplinasFeitas) {
      cfg.disciplinasFeitas = true;
      const P14 = ['1ª Classe', '2ª Classe', '3ª Classe', '4ª Classe'], P56 = ['5ª Classe', '6ª Classe'], I = ['7ª Classe', '8ª Classe', '9ª Classe'], II = ['10ª Classe', '11ª Classe', '12ª Classe'];
      const base = [
        ['Língua Portuguesa', 'LP', [...P14, ...P56, ...I, ...II]], ['Matemática', 'MAT', [...P14, ...P56, ...I, ...II]],
        ['Estudo do Meio', 'EM', P14], ['Ciências da Natureza', 'CN', P56], ['História', 'HIS', [...P56, ...I, ...II]], ['Geografia', 'GEO', [...P56, ...I, ...II]],
        ['Educação Moral e Cívica', 'EMC', [...P14, ...P56, ...I]], ['Educação Visual e Plástica', 'EVP', [...P14, ...P56, ...I]], ['Educação Musical', 'EMU', [...P14, ...P56]],
        ['Educação Física', 'EF', [...P14, ...P56, ...I, ...II]], ['Língua Estrangeira (Inglês)', 'ING', [...P56, ...I, ...II]],
        ['Biologia', 'BIO', [...I, ...II]], ['Física', 'FIS', [...I, ...II]], ['Química', 'QUI', [...I, ...II]], ['Educação Laboral', 'EL', I],
        ['Filosofia', 'FIL', II], ['Informática', 'INF', II], ['Empreendedorismo', 'EMP', II]
      ];
      base.forEach(([nome, sigla, classes], i) => DB.data.disciplinas.push({ id: 'disc_' + sigla.toLowerCase(), nome, sigla, classes, ordem: i + 1, ativa: true }));
    }
  },
  prepararDemo() {
    const cfg = DB.data.config, ano = this.ano();
    if (DB.list('turmas').length) return;
    [['Iniciação A', 'Iniciação'], ['1ª A', '1ª Classe'], ['5ª A', '5ª Classe'], ['7ª A', '7ª Classe'], ['10ª A', '10ª Classe']]
      .forEach(([nome, classe], i) => DB.data.turmas.push({ id: Util.uid(), nome, classe, nivel: Notas.nivelDe(classe), periodo: i < 3 ? 'Manhã' : 'Tarde', sala: 'Sala ' + (i + 1), capacidade: 30, anoLetivo: ano }));
    const cs = DB.list('criancas');
    const tn = ['5ª A', '7ª A', '1ª A'];
    cs.forEach((c, i) => { c.turma = tn[i % tn.length]; });
    // professores de exemplo
    let pr = DB.list('funcionarios').find(f => /prof/i.test(f.cargo || ''));
    if (!pr) { pr = { id: Util.uid(), nome: 'Paulo Mateus', cargo: 'Professor', departamento: 'Pedagógico', telefone: '923456789', salario: 180000, subsidios: 20000, dataAdmissao: Util.hoje(), contrato: 'Efetivo', ativo: true }; DB.data.funcionarios.push(pr); }
    ['disc_mat', 'disc_lp', 'disc_cn'].forEach(d => DB.data.atribuicoes.push({ id: Util.uid(), anoLetivo: ano, turma: '5ª A', disciplinaId: d, funcionarioId: pr.id }));
    DB.data.atribuicoes.push({ id: Util.uid(), anoLetivo: ano, turma: '7ª A', disciplinaId: 'disc_mat', funcionarioId: pr.id });
    const t = DB.list('turmas').find(x => x.nome === '5ª A'); if (t) t.diretorId = pr.id;
    if (!DB.list('users').some(u => u.perfil === 'professor')) DB.data.users.push({ id: Util.uid(), nome: pr.nome, username: 'professor', senha: Util.hash('prof123'), perfil: 'professor', funcionarioId: pr.id, ativo: true });
    // provas e notas de exemplo (1.º trimestre, Matemática 5ª A)
    const al = cs.filter(c => c.turma === '5ª A');
    const p1 = { id: Util.uid(), anoLetivo: ano, turma: '5ª A', disciplinaId: 'disc_mat', funcionarioId: pr.id, trimestre: 1, tipo: 'MAC', data: Util.addDias(Util.hoje(), -20), titulo: 'Ficha de avaliação 1' };
    const p2 = { id: Util.uid(), anoLetivo: ano, turma: '5ª A', disciplinaId: 'disc_mat', funcionarioId: pr.id, trimestre: 1, tipo: 'NPP', data: Util.addDias(Util.hoje(), -6), titulo: 'Prova do professor' };
    const p3 = { id: Util.uid(), anoLetivo: ano, turma: '5ª A', disciplinaId: 'disc_mat', funcionarioId: pr.id, trimestre: 1, tipo: 'NPT', data: Util.addDias(Util.hoje(), 7), titulo: 'Prova trimestral' };
    DB.data.provas.push(p1, p2, p3);
    al.forEach((c, i) => { DB.data.notasProvas.push({ id: p1.id + '_' + c.id, provaId: p1.id, criancaId: c.id, valor: 7 + i, lancadoPor: pr.nome, data: p1.data }); });
    if (al[0]) DB.data.notasProvas.push({ id: p2.id + '_' + al[0].id, provaId: p2.id, criancaId: al[0].id, valor: 8, lancadoPor: pr.nome, data: p2.data });
    // horário de exemplo da 5ª A
    ['disc_lp', 'disc_mat', 'disc_cn', 'disc_lp', 'disc_mat'].forEach((d, dia) => { DB.data.horarios.push({ id: `5ª A_${dia}_0`, turma: '5ª A', anoLetivo: ano, dia, tempo: 0, disciplinaId: d }); DB.data.horarios.push({ id: `5ª A_${dia}_1`, turma: '5ª A', anoLetivo: ano, dia, tempo: 1, disciplinaId: ['disc_mat', 'disc_lp', 'disc_ing', 'disc_mat', 'disc_his'][dia] }); });
    cfg.turmas = this.turmas().map(t => t.nome);
  },

  /* ================= ANO LETIVO E TURMAS ================= */
  renderTurmas(el) {
    const ts = this.minhasTurmas(), cfg = this.cfg();
    el.innerHTML = UI.cabecalho('Turmas', `Ano letivo ${this.ano()} · ${this.tri()}.º trimestre`,
      this.ehProf() ? '' : `<button class="btn" onclick="Acad.formAno()">⚙ Ano letivo e avaliação</button><button class="btn prim" onclick="Acad.formTurma()">+ Turma</button>`) +
      `<div class="kpis">${UI.cartao('Turmas', ts.length)}${UI.cartao('Alunos', ts.reduce((s, t) => s + this.alunos(t.nome).length, 0))}${UI.cartao('Disciplinas', DB.list('disciplinas').filter(d => d.ativa !== false).length)}${UI.cartao('Professores', this.professores().length)}</div>` +
      UI.tabela(['Turma', 'Classe', 'Nível', 'Período', 'Sala', 'Alunos', 'Diretor(a) de turma', ''], ts.map(t => {
        const n = this.alunos(t.nome).length;
        return [`<strong>${UI.esc(t.nome)}</strong>`, UI.esc(t.classe), UI.esc(t.nivel || Notas.nivelDe(t.classe)), UI.esc(t.periodo || ''), UI.esc(t.sala || ''),
          `${n}${t.capacidade ? ' / ' + t.capacidade : ''}${t.capacidade && n > t.capacidade ? ' ' + UI.badge('Cheia', 'vermelho') : ''}`, UI.esc(t.diretorId ? this.nomeFunc(t.diretorId) : '—'),
          `<div class="acoes-linha"><button class="btn peq" onclick="Acad.verTurma('${t.id}')">Alunos</button>${this.ehProf() ? '' : `<button class="btn peq" onclick="Acad.formTurma('${t.id}')">Editar</button>`}</div>`];
      }), this.ehProf() ? 'Ainda não tem turmas atribuídas. Fale com a secretaria.' : 'Ainda não há turmas neste ano letivo. Crie a primeira em "+ Turma".') +
      `<p class="nota">Ano letivo ${UI.esc(this.ano())} · trimestre atual: ${this.tri()}.º · escalas: Primário 0–${cfg.escalas?.['Ensino Primário'] || 10}, I e II Ciclo 0–${cfg.escalas?.['I Ciclo'] || 20} (positiva a partir de metade).</p>`;
  },
  formAno() {
    const c = this.cfg(), e = c.escalas || Notas.ESCALAS;
    UI.modal('Ano letivo e avaliação', `<div class="grade">
      ${UI.campo('Ano letivo atual', 'anoLetivo', this.ano(), { req: true, ph: '2026/2027' })}
      ${UI.campo('Trimestre atual', 'trimestreAtual', String(this.tri()), { tipo: 'select', opcoes: [['1', '1.º trimestre'], ['2', '2.º trimestre'], ['3', '3.º trimestre']] })}
      ${UI.campo('Escala do Ensino Primário (nota máxima)', '_ePrim', e['Ensino Primário'], { tipo: 'number', min: 5 })}
      ${UI.campo('Escala do I e II Ciclo (nota máxima)', '_eSec', e['I Ciclo'], { tipo: 'number', min: 5 })}
      ${UI.campo('Máximo de disciplinas negativas para transitar', 'negativasTransitar', c.negativasTransitar ?? 2, { tipo: 'number', min: 0, ajuda: 'Usado na passagem de classe ao abrir o novo ano letivo' })}
      ${UI.campo('Tempos letivos (um por linha)', '_tempos', (c.tempos || TEMPOS_PADRAO).join('\n'), { tipo: 'textarea', largo: true, linhas: 6 })}</div>
      <p class="nota">Para mudar de ano letivo com passagem de classe use Matrículas → "Abrir novo ano letivo".</p>`, {
      onSubmit: (d, f) => {
        const ep = Number(f.elements._ePrim.value) || 10, es = Number(f.elements._eSec.value) || 20;
        Object.assign(c, { anoLetivo: d.anoLetivo.trim(), trimestreAtual: Number(d.trimestreAtual), negativasTransitar: Number(d.negativasTransitar) || 0,
          escalas: { 'Iniciação': ep, 'Ensino Primário': ep, 'I Ciclo': es, 'II Ciclo': es },
          tempos: f.elements._tempos.value.split('\n').map(s => s.trim()).filter(Boolean) });
        this.sincronizarTurmas(); DB.save(); UI.toast('Ano letivo guardado.'); App.render();
      }
    });
  },
  formTurma(id) {
    const t = id ? DB.get('turmas', id) : { classe: '5ª Classe', periodo: 'Manhã', capacidade: 30 };
    UI.modal(id ? 'Editar turma' : 'Nova turma', `<div class="grade">
      ${UI.campo('Nome da turma', 'nome', t.nome, { req: true, ph: 'Ex.: 5ª A' })}
      ${UI.campo('Classe', 'classe', t.classe, { tipo: 'select', opcoes: Notas.CLASSES.map(c => c[0]) })}
      ${UI.campo('Período', 'periodo', t.periodo, { tipo: 'select', opcoes: ['Manhã', 'Tarde', 'Noite'] })}
      ${UI.campo('Sala', 'sala', t.sala)}
      ${UI.campo('Capacidade (alunos)', 'capacidade', t.capacidade, { tipo: 'number', min: 1 })}
      ${UI.campo('Diretor(a) de turma', 'diretorId', t.diretorId || '', { tipo: 'select', opcoes: [['', '— Nenhum —'], ...this.professores().map(p => [p.id, p.nome])] })}</div>`, {
      onSubmit: d => {
        d.nome = d.nome.trim(); d.nivel = Notas.nivelDe(d.classe); d.capacidade = Number(d.capacidade) || 0;
        if (this.turmas().some(x => x.nome === d.nome && x.id !== id)) { UI.toast('Já existe uma turma com esse nome neste ano letivo.', 'erro'); return false; }
        if (id) {
          const antigo = t.nome;
          DB.update('turmas', id, d);
          if (antigo !== d.nome) { // renomear em todo o lado
            DB.list('criancas').forEach(c => { if (c.turma === antigo) c.turma = d.nome; });
            ['atribuicoes', 'provas', 'horarios'].forEach(col => DB.list(col).forEach(x => { if (x.turma === antigo && (x.anoLetivo || this.ano()) === this.ano()) x.turma = d.nome; }));
          }
        } else DB.insert('turmas', { ...d, anoLetivo: this.ano() });
        this.sincronizarTurmas(); DB.save(); UI.toast('Turma guardada.'); App.render();
      }
    });
  },
  verTurma(id) {
    const t = DB.get('turmas', id), al = this.alunos(t.nome), ds = this.disciplinasDa(t.classe);
    UI.modal(`Turma ${t.nome} — ${t.classe}`, `<p>${al.length} aluno(s) · ${UI.esc(t.periodo || '')} · ${UI.esc(t.sala || '')} · Diretor(a): ${UI.esc(t.diretorId ? this.nomeFunc(t.diretorId) : '—')}</p>` +
      UI.tabela(['Nº', 'Aluno', 'Encarregado', 'Telefone'], al.map((c, i) => [i + 1, `${UI.avatar(c)} <strong>${UI.esc(c.nome)}</strong>`, UI.esc(c.encarregado1?.nome || ''), UI.esc(c.encarregado1?.telefone || '')]), 'Sem alunos nesta turma.') +
      `<h4>Disciplinas e professores</h4>` + UI.tabela(['Disciplina', 'Professor(a)'], ds.map(d => [UI.esc(d.nome), UI.esc(this.profDe(t.nome, d.id) ? this.nomeFunc(this.profDe(t.nome, d.id)) : '— por atribuir —')]), 'Sem disciplinas para esta classe.'), { largo: true });
  },

  /* ================= DISCIPLINAS ================= */
  renderDisciplinas(el) {
    const ds = DB.list('disciplinas').sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
    el.innerHTML = UI.cabecalho('Disciplinas', 'Disciplinas e as classes onde são dadas', `<button class="btn prim" onclick="Acad.formDisc()">+ Disciplina</button>`) +
      UI.tabela(['Disciplina', 'Sigla', 'Classes', 'Estado', ''], ds.map(d => [`<strong>${UI.esc(d.nome)}</strong>`, UI.esc(d.sigla || ''),
        `<small>${UI.esc((d.classes || []).map(c => c.replace(' Classe', '')).join(', ') || 'Todas')}</small>`, d.ativa === false ? UI.badge('Inativa', 'cinza') : UI.badge('Ativa', 'verde'),
        `<button class="btn peq" onclick="Acad.formDisc('${d.id}')">Editar</button>`]), 'Sem disciplinas.');
  },
  formDisc(id) {
    const d = id ? DB.get('disciplinas', id) : { classes: [], ativa: true };
    UI.modal(id ? 'Editar disciplina' : 'Nova disciplina', `<div class="grade">
      ${UI.campo('Nome', 'nome', d.nome, { req: true })}${UI.campo('Sigla', 'sigla', d.sigla, { ph: 'MAT' })}
      ${UI.campo('Ordem no boletim', 'ordem', d.ordem || DB.list('disciplinas').length + 1, { tipo: 'number', min: 1 })}
      ${UI.campo('Disciplina ativa', 'ativa', d.ativa !== false, { tipo: 'checkbox' })}
      <div class="campo largo"><label>Classes onde é dada</label><div class="checks-linha">${Notas.CLASSES.map(([c]) => `<label><input type="checkbox" name="_cl" value="${UI.esc(c)}" ${(d.classes || []).includes(c) ? 'checked' : ''}> ${UI.esc(c.replace(' Classe', 'ª').replace('ªª', 'ª'))}</label>`).join('')}</div></div></div>`, {
      onSubmit: (v, f) => {
        v.classes = [...f.querySelectorAll('input[name="_cl"]:checked')].map(i => i.value); v.ordem = Number(v.ordem) || 99; v.ativa = !!v.ativa;
        if (id) DB.update('disciplinas', id, v); else DB.insert('disciplinas', v);
        UI.toast('Disciplina guardada.'); App.render();
      }
    });
  },

  /* ================= PROFESSORES E ATRIBUIÇÕES ================= */
  renderProfessores(el) {
    const ps = this.professores();
    el.innerHTML = UI.cabecalho('Professores', `Turmas e disciplinas de cada professor em ${this.ano()}`,
      `<button class="btn prim" onclick="Acad.formAtrib()">+ Atribuir turma/disciplina</button>`) +
      `<p class="nota">Só a Administração, a Secretaria e o DCH (Recursos Humanos) atribuem as disciplinas. Um professor só de Matemática recebe apenas Matemática nas turmas indicadas: na <b>app do Professor</b> só vê e só lança notas dessas turmas e disciplinas, e as notas aparecem logo na Secretaria (pautas e boletins) e na app dos pais. Os professores são os funcionários do RH com cargo "Professor(a)" ou "Educador(a)".</p>` +
      UI.tabela(['Professor(a)', 'Turmas e disciplinas', 'Acesso à app', ''], ps.map(p => {
        const at = DB.list('atribuicoes').filter(a => a.anoLetivo === this.ano() && a.funcionarioId === p.id);
        const u = DB.list('users').find(x => x.perfil === 'professor' && x.funcionarioId === p.id);
        return [`<strong>${UI.esc(p.nome)}</strong><br><small>${UI.esc(p.cargo || '')} · ${UI.esc(p.telefone || '')}</small>`,
          at.length ? at.map(a => `<span class="chip">${UI.esc(a.turma)} · ${UI.esc(this.nomeDisc(a.disciplinaId))} <a href="javascript:void 0" title="Retirar" onclick="Acad.retirarAtrib('${a.id}')">×</a></span>`).join(' ') : '<small>Sem turmas</small>',
          u ? `${UI.badge(u.ativo ? 'Ativo' : 'Bloqueado', u.ativo ? 'verde' : 'cinza')} <small>utilizador: <b>${UI.esc(u.username)}</b></small>` : UI.badge('Sem acesso', 'amarelo'),
          `<div class="acoes-linha"><button class="btn peq" onclick="Acad.formAtrib('${p.id}')">+ Turma</button><button class="btn peq ${u ? '' : 'prim'}" onclick="Acad.acessoProf('${p.id}')">${u ? 'Nova senha' : 'Criar acesso'}</button></div>`];
      }), 'Ainda não há professores. Registe-os em Recursos Humanos → Funcionários com o cargo "Professor".');
  },
  formAtrib(funcId) {
    const ts = this.turmas();
    if (!ts.length) { UI.toast('Crie primeiro as turmas do ano letivo.', 'erro'); return; }
    UI.modal('Atribuir turma e disciplina', `<div class="grade">
      ${UI.campo('Professor(a)', 'funcionarioId', funcId || '', { tipo: 'select', req: true, opcoes: [['', '— Selecione —'], ...this.professores().map(p => [p.id, p.nome])] })}
      ${UI.campo('Turma', 'turma', ts[0].nome, { tipo: 'select', opcoes: ts.map(t => [t.nome, `${t.nome} (${t.classe})`]) })}
      <div class="campo largo" id="atr-discs"></div></div>`, {
      aoAbrir: f => { const upd = () => { const cl = this.classeDe(f.elements.turma.value); f.querySelector('#atr-discs').innerHTML = `<label>Disciplinas</label><div class="checks-linha">${this.disciplinasDa(cl).map(d => { const p = this.profDe(f.elements.turma.value, d.id); return `<label><input type="checkbox" name="_d" value="${d.id}"> ${UI.esc(d.nome)}${p ? ` <small>(${UI.esc(this.nomeFunc(p))})</small>` : ''}</label>`; }).join('')}</div>`; }; f.elements.turma.addEventListener('change', upd); upd(); },
      onSubmit: (d, f) => {
        const ds = [...f.querySelectorAll('input[name="_d"]:checked')].map(i => i.value);
        if (!d.funcionarioId || !ds.length) { UI.toast('Escolha o professor e pelo menos uma disciplina.', 'erro'); return false; }
        ds.forEach(disc => {
          DB.data.atribuicoes = DB.list('atribuicoes').filter(a => !(a.anoLetivo === this.ano() && a.turma === d.turma && a.disciplinaId === disc)); // uma disciplina por turma tem um só professor
          DB.data.atribuicoes.push({ id: Util.uid(), anoLetivo: this.ano(), turma: d.turma, disciplinaId: disc, funcionarioId: d.funcionarioId });
        });
        DB.save(); UI.toast('Atribuição guardada.'); App.render();
      }
    });
  },
  retirarAtrib(id) { UI.confirmar('Retirar esta turma/disciplina ao professor? As notas já lançadas mantêm-se.', () => { DB.remove('atribuicoes', id); App.render(); }, 'Retirar'); },
  acessoProf(funcId) {
    const p = DB.get('funcionarios', funcId);
    let u = DB.list('users').find(x => x.perfil === 'professor' && x.funcionarioId === funcId);
    const senha = String(Math.floor(100000 + Math.random() * 900000));
    if (u) { u.senha = Util.hash(senha); u.ativo = true; }
    else {
      let base = (p.nome || 'prof').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z ]/g, '').trim().split(/\s+/);
      let user = (base[0] + (base.length > 1 ? '.' + base[base.length - 1] : '')).slice(0, 24), n = 1;
      while (DB.list('users').some(x => x.username === user)) user = user.replace(/\d+$/, '') + (++n);
      u = { id: Util.uid(), nome: p.nome, username: user, perfil: 'professor', funcionarioId: funcId, ativo: true, senha: Util.hash(senha) };
      DB.data.users.push(u);
    }
    DB.save();
    const link = this.linkApp();
    const msg = `Olá ${p.nome.split(' ')[0]}, o seu acesso à app do Professor do ${DB.data.config.nome}:\n${link}\nUtilizador: ${u.username}\nSenha: ${senha}\nNa app pode marcar provas e lançar as notas das suas turmas. Mude a senha no primeiro acesso.`;
    UI.modal('Acesso do professor', `<div class="painel-ok"><p><b>${UI.esc(p.nome)}</b></p><p>Utilizador: <b>${UI.esc(u.username)}</b><br>Senha: <b style="font-size:1.3em">${senha}</b></p></div>
      <p class="nota">Guarde ou envie agora: por segurança a senha não volta a ser mostrada. Endereço da app: ${UI.esc(link)}</p>`,
      { rodape: UI.btnWa(p.telefone, msg, 'Enviar por WhatsApp') });
    App.render();
  },
  linkApp() {
    let base = '';
    try { if (/\.github\.io$/i.test(location.hostname)) base = location.href.replace(/[^/]*([?#].*)?$/, ''); } catch (e) { }
    return (base || 'https://ffaustofortesKK.github.io/creche-atl-benival/colegio/') + 'professor.html';
  },

  /* ================= HORÁRIOS ================= */
  renderHorarios(el) {
    const ts = this.minhasTurmas(), tempos = this.cfg().tempos || TEMPOS_PADRAO, me = this.meuFunc();
    if (this.ehProf()) {
      // horário do professor: todas as aulas das suas atribuições
      const minhas = DB.list('horarios').filter(h => (h.anoLetivo || this.ano()) === this.ano() && this.profDe(h.turma, h.disciplinaId) === me);
      el.innerHTML = UI.cabecalho('O meu horário', `Ano letivo ${this.ano()}`) + this.grelha(tempos, (dia, t) => {
        const l = minhas.filter(h => h.dia === dia && h.tempo === t);
        return l.map(h => `<b>${UI.esc(this.nomeDisc(h.disciplinaId))}</b><br><small>${UI.esc(h.turma)}</small>`).join('<hr>');
      });
      return;
    }
    if (!this.turmaHorario || !ts.some(t => t.nome === this.turmaHorario)) this.turmaHorario = ts[0] ? ts[0].nome : '';
    const tn = this.turmaHorario;
    el.innerHTML = UI.cabecalho('Horários', 'Horário semanal de cada turma', `<button class="btn" onclick="window.print()">Imprimir</button>`) +
      `<div class="barra"><select onchange="Acad.turmaHorario=this.value;App.render()">${ts.map(t => `<option ${t.nome === tn ? 'selected' : ''}>${UI.esc(t.nome)}</option>`).join('')}</select><span class="suave">Clique numa célula para escolher a disciplina.</span></div>` +
      (tn ? this.grelha(tempos, (dia, t) => {
        const h = DB.get('horarios', `${tn}_${dia}_${t}`), p = h && this.profDe(tn, h.disciplinaId);
        return `<a href="javascript:void 0" class="hor-cel" onclick="Acad.editarHora(${dia},${t})">${h && h.disciplinaId ? `<b>${UI.esc(this.nomeDisc(h.disciplinaId))}</b><br><small>${UI.esc(p ? this.nomeFunc(p) : 'sem professor')}</small>` : '<span class="suave">+</span>'}</a>`;
      }) : '<p class="suave">Crie primeiro as turmas.</p>');
  },
  grelha(tempos, cel) {
    return `<div class="tabela-wrap"><table class="tabela horario"><thead><tr><th>Tempo</th>${DIAS.map(d => `<th>${d}</th>`).join('')}</tr></thead><tbody>${tempos.map((tm, t) => `<tr><td><b>${t + 1}.º</b><br><small>${UI.esc(tm)}</small></td>${DIAS.map((_, dia) => `<td>${cel(dia, t)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  },
  editarHora(dia, t) {
    const tn = this.turmaHorario, id = `${tn}_${dia}_${t}`, h = DB.get('horarios', id), ds = this.disciplinasDa(this.classeDe(tn));
    UI.modal(`${tn} · ${DIAS[dia]} · ${t + 1}.º tempo`, `<div class="grade">${UI.campo('Disciplina', 'disciplinaId', h ? h.disciplinaId : '', { tipo: 'select', largo: true, opcoes: [['', '— Livre —'], ...ds.map(d => [d.id, d.nome + (this.profDe(tn, d.id) ? ' — ' + this.nomeFunc(this.profDe(tn, d.id)) : '')])] })}</div>`, {
      onSubmit: d => {
        DB.data.horarios = DB.list('horarios').filter(x => x.id !== id);
        if (d.disciplinaId) DB.data.horarios.push({ id, turma: tn, anoLetivo: this.ano(), dia, tempo: t, disciplinaId: d.disciplinaId });
        DB.save(); App.render();
      }
    });
  },

  /* ================= PROVAS ================= */
  renderProvas(el) {
    const ts = this.minhasTurmas(), f = this.filtroProvas;
    const l = this.provas({ turma: f.turma, tri: f.tri });
    const futuras = l.filter(p => p.data >= Util.hoje()), porLancar = l.filter(p => this.estadoProva(p)[0].startsWith('Por lançar'));
    el.innerHTML = UI.cabecalho(this.ehProf() ? 'As minhas provas' : 'Provas', 'Calendário de provas e avaliações, com o estado do lançamento das notas',
      `<button class="btn prim" onclick="Acad.formProva()">+ Marcar prova</button>`) +
      `<div class="kpis">${UI.cartao('Provas marcadas', futuras.length, 'a partir de hoje', 'azul')}${UI.cartao('Por lançar notas', porLancar.length, '', porLancar.length ? 'amarelo' : 'verde')}${UI.cartao('Total no ano', l.length)}</div>` +
      `<div class="barra"><select onchange="Acad.filtroProvas.turma=this.value;App.render()"><option value="">Todas as turmas</option>${ts.map(t => `<option ${t.nome === f.turma ? 'selected' : ''}>${UI.esc(t.nome)}</option>`).join('')}</select>
        <select onchange="Acad.filtroProvas.tri=this.value;App.render()"><option value="">Todos os trimestres</option>${[1, 2, 3].map(i => `<option value="${i}" ${String(i) === String(f.tri) ? 'selected' : ''}>${i}.º trimestre</option>`).join('')}</select></div>` +
      UI.tabela(['Data', 'Turma', 'Disciplina', 'Tipo', 'Trimestre', 'Descrição', 'Estado', ''], l.slice().reverse().map(p => {
        const [e, cor] = this.estadoProva(p);
        return [UI.data(p.data), `<strong>${UI.esc(p.turma)}</strong>`, UI.esc(this.nomeDisc(p.disciplinaId)), UI.esc(p.tipo), `${p.trimestre}.º`, UI.esc(p.titulo || ''), UI.badge(e, cor),
          `<div class="acoes-linha"><button class="btn prim peq" onclick="Acad.abrirPauta('${p.turma}','${p.disciplinaId}',${p.trimestre})">Lançar notas</button><button class="btn peq" onclick="Acad.formProva('${p.id}')">Editar</button><button class="btn peq perigo" onclick="Acad.apagarProva('${p.id}')">Apagar</button></div>`];
      }), 'Ainda não há provas marcadas.');
  },
  formProva(id, pre = {}) {
    const p = id ? DB.get('provas', id) : { trimestre: this.tri(), tipo: 'MAC', data: Util.hoje(), ...pre };
    const ts = this.minhasTurmas();
    if (!ts.length) { UI.toast(this.ehProf() ? 'Ainda não tem turmas atribuídas.' : 'Crie primeiro as turmas.', 'erro'); return; }
    if (!p.turma) p.turma = ts[0].nome;
    UI.modal(id ? 'Editar prova' : 'Marcar prova', `<div class="grade">
      ${UI.campo('Turma', 'turma', p.turma, { tipo: 'select', opcoes: ts.map(t => t.nome) })}
      <div class="campo" id="pv-disc"></div>
      ${UI.campo('Tipo', 'tipo', p.tipo, { tipo: 'select', opcoes: Notas.TIPOS })}
      ${UI.campo('Trimestre', 'trimestre', String(p.trimestre), { tipo: 'select', opcoes: [['1', '1.º'], ['2', '2.º'], ['3', '3.º']] })}
      ${UI.campo('Data', 'data', p.data, { tipo: 'date', req: true })}
      ${UI.campo('Descrição', 'titulo', p.titulo, { ph: 'Ex.: Ficha de avaliação 2 — frações' })}
      ${id ? '' : UI.campo('Avisar os pais na app', '_avisar', true, { tipo: 'checkbox', largo: true })}</div>`, {
      aoAbrir: f => { const upd = () => { const ds = this.minhasDisc(f.elements.turma.value); f.querySelector('#pv-disc').innerHTML = `<label>Disciplina</label><select name="disciplinaId">${ds.map(d => `<option value="${d.id}" ${d.id === p.disciplinaId ? 'selected' : ''}>${UI.esc(d.nome)}</option>`).join('')}</select>`; }; f.elements.turma.addEventListener('change', upd); upd(); },
      onSubmit: (d, f) => {
        if (!d.disciplinaId) { UI.toast('Escolha a disciplina.', 'erro'); return false; }
        if (!this.podeLancar(d.turma, d.disciplinaId)) { UI.toast('Esta disciplina não lhe está atribuída nesta turma.', 'erro'); return false; }
        d.trimestre = Number(d.trimestre);
        if (id) DB.update('provas', id, d);
        else {
          const np = DB.insert('provas', { ...d, anoLetivo: this.ano(), funcionarioId: this.meuFunc() || this.profDe(d.turma, d.disciplinaId), criadoPor: App.user.nome });
          if (f.elements._avisar && f.elements._avisar.checked && d.data >= Util.hoje() && typeof Notif !== 'undefined')
            this.alunos(d.turma).forEach(c => Notif.criar(c.id, 'prova', 'Prova marcada', `${this.nomeDisc(d.disciplinaId)}: ${d.titulo || Notas.TIPOS.find(x => x[0] === d.tipo)[1]} a ${UI.data(d.data)} (${c.turma}).`));
          DB.save(); void np;
        }
        UI.toast('Prova guardada.'); App.render();
      }
    });
  },
  apagarProva(id) {
    const n = this.notasDaProva(id).length;
    UI.confirmar(`Apagar esta prova${n ? ` e as ${n} nota(s) já lançadas` : ''}?`, () => {
      DB.data.notasProvas = DB.list('notasProvas').filter(x => x.provaId !== id); DB.remove('provas', id); UI.toast('Prova apagada.'); App.render();
    }, 'Apagar');
  },

  /* ================= PAUTAS (LANÇAR NOTAS) ================= */
  abrirPauta(turma, disc, tri) { this.filtroPauta = { turma, disc, tri: Number(tri) }; location.hash = '#/pautas'; App.render(); },
  renderPautas(el) {
    const ts = this.minhasTurmas(), f = this.filtroPauta;
    if (!ts.length) { el.innerHTML = UI.cabecalho('Pautas', '') + `<p class="suave">${this.ehProf() ? 'Ainda não tem turmas atribuídas. Fale com a secretaria.' : 'Crie primeiro as turmas.'}</p>`; return; }
    if (!ts.some(t => t.nome === f.turma)) f.turma = (ts.find(t => this.minhasDisc(t.nome).length && this.alunos(t.nome).length) || ts.find(t => this.minhasDisc(t.nome).length) || ts[0]).nome;
    const ds = this.minhasDisc(f.turma);
    if (!ds.some(d => d.id === f.disc)) f.disc = ds[0] ? ds[0].id : '';
    if (!f.tri) f.tri = this.tri();
    const t = this.turma(f.turma), esc = this.escala(t.classe), al = this.alunos(f.turma), ps = this.provas({ turma: f.turma, disc: f.disc, tri: f.tri });
    const todas = DB.list('provas'), notas = DB.list('notasProvas');
    const cab = ['Nº', 'Aluno', ...ps.map(p => `${p.tipo}<br><small>${UI.esc(p.titulo || '')}<br>${UI.data(p.data)}</small>`), 'MAC', 'NPP', 'NPT', `MT${f.tri}`, 'MF'];
    const nota = (p, c) => { const n = DB.get('notasProvas', p.id + '_' + c.id); return n ? n.valor : ''; };
    const cor = v => v == null ? '' : Notas.positiva(v, esc) ? 'pos' : 'neg';
    const fmt = v => v == null ? '—' : String(v).replace('.', ',');
    const linhas = al.map((c, i) => {
      const r = Notas.trimestre(todas, notas, c.id, f.disc, f.turma, f.tri, this.ano()), mf = Notas.final(todas, notas, c.id, f.disc, f.turma, this.ano()).mf;
      return [i + 1, `<strong>${UI.esc(c.nome)}</strong>`, ...ps.map(p => `<input class="nota-in" type="text" inputmode="decimal" autocomplete="off" maxlength="5" data-prova="${p.id}" data-aluno="${c.id}" value="${nota(p, c)}">`),
        `<span class="${cor(r.mac)}">${fmt(r.mac)}</span>`, `<span class="${cor(r.npp)}">${fmt(r.npp)}</span>`, `<span class="${cor(r.npt)}">${fmt(r.npt)}</span>`, `<b class="${cor(r.mt)}">${fmt(r.mt)}</b>`, `<b class="${cor(mf)}">${fmt(mf)}</b>`];
    });
    const prof = this.profDe(f.turma, f.disc);
    el.innerHTML = UI.cabecalho('Pauta e lançamento de notas', `${UI.esc(f.turma)} · ${UI.esc(this.nomeDisc(f.disc))} · ${f.tri}.º trimestre · escala 0–${esc}`,
      `<button class="btn" onclick="Acad.formProva(null,{turma:Acad.filtroPauta.turma,disciplinaId:Acad.filtroPauta.disc,trimestre:Acad.filtroPauta.tri})">+ Prova</button><button class="btn" onclick="Acad.exportarPauta()">⬇ Excel</button><button class="btn prim" onclick="Acad.guardarNotas()">💾 Guardar notas</button>`) +
      `<div class="barra"><select onchange="Acad.filtroPauta.turma=this.value;App.render()">${ts.map(x => `<option ${x.nome === f.turma ? 'selected' : ''}>${UI.esc(x.nome)}</option>`).join('')}</select>
        <select onchange="Acad.filtroPauta.disc=this.value;App.render()">${ds.map(d => `<option value="${d.id}" ${d.id === f.disc ? 'selected' : ''}>${UI.esc(d.nome)}</option>`).join('')}</select>
        <select onchange="Acad.filtroPauta.tri=Number(this.value);App.render()">${[1, 2, 3].map(i => `<option value="${i}" ${i === Number(f.tri) ? 'selected' : ''}>${i}.º trimestre</option>`).join('')}</select>
        <span class="suave">Professor(a): ${UI.esc(prof ? this.nomeFunc(prof) : '—')}</span></div>` +
      (ps.length ? '' : `<div class="painel-alerta"><p>Ainda não há provas desta disciplina neste trimestre. Carregue em <b>+ Prova</b> para criar a primeira coluna de notas.</p></div>`) +
      `<div class="pauta">${UI.tabela(cab, linhas, 'Sem alunos nesta turma.')}</div>` +
      `<p class="nota">Escreva as notas (0 a ${esc}, com décimas) e carregue em <b>Guardar notas</b>. MAC = média das avaliações contínuas; MT = média de MAC, NPP e NPT lançadas; MF = média dos trimestres. Azul = positiva, vermelho = negativa. As notas aparecem logo nos boletins e na app dos pais.</p>`;
    el.querySelectorAll('.nota-in').forEach(i => i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); const l = [...el.querySelectorAll('.nota-in')], k = l.indexOf(i), cols = ps.length; const n = l[k + cols] || l[k + 1]; if (n) n.focus(); } }));
  },
  guardarNotas() {
    const ins = [...document.querySelectorAll('.nota-in')]; let n = 0, erro = '';
    const f = this.filtroPauta, esc = this.escala(this.classeDe(f.turma));
    if (!this.podeLancar(f.turma, f.disc)) { UI.toast('Não pode lançar notas desta disciplina.', 'erro'); return; }
    const avisos = {};
    ins.forEach(i => {
      const id = i.dataset.prova + '_' + i.dataset.aluno, v = i.value.trim().replace(',', '.'), ant = DB.get('notasProvas', id);
      if (v === '') { if (ant) { DB.data.notasProvas = DB.list('notasProvas').filter(x => x.id !== id); n++; } return; }
      const num = Math.round(Number(v) * 10) / 10;
      if (isNaN(num) || num < 0 || num > esc) { erro = `Nota inválida: ${v} (0 a ${esc}).`; i.classList.add('erro'); return; }
      if (ant && Number(ant.valor) === num) return;
      if (ant) Object.assign(ant, { valor: num, lancadoPor: App.user.nome, data: Util.hoje(), atualizadoEm: new Date().toISOString() });
      else DB.data.notasProvas.push({ id, provaId: i.dataset.prova, criancaId: i.dataset.aluno, valor: num, lancadoPor: App.user.nome, data: Util.hoje() });
      (avisos[i.dataset.aluno] = avisos[i.dataset.aluno] || []).push([i.dataset.prova, num]); n++;
    });
    if (erro) { UI.toast(erro, 'erro'); return; }
    DB.save();
    if (typeof Notif !== 'undefined') Object.entries(avisos).forEach(([cid, l]) => {
      const txt = l.map(([pid, v]) => { const p = DB.get('provas', pid); return `${p.titulo || p.tipo}: ${String(v).replace('.', ',')}`; }).join('; ');
      Notif.criar(cid, 'nota', 'Nota lançada', `${this.nomeDisc(f.disc)} (${f.tri}.º trimestre) — ${txt}.`);
    });
    UI.toast(n ? `${n} nota(s) guardada(s). Já aparecem nos boletins e na app dos pais.` : 'Nada mudou.'); App.render();
  },
  exportarPauta() {
    const f = this.filtroPauta, ps = this.provas({ turma: f.turma, disc: f.disc, tri: f.tri }), todas = DB.list('provas'), notas = DB.list('notasProvas');
    const linhas = this.alunos(f.turma).map((c, i) => { const r = Notas.trimestre(todas, notas, c.id, f.disc, f.turma, f.tri, this.ano()); return [i + 1, c.nome, ...ps.map(p => { const n = DB.get('notasProvas', p.id + '_' + c.id); return n ? n.valor : ''; }), r.mac ?? '', r.npp ?? '', r.npt ?? '', r.mt ?? '']; });
    Xlsx.descarregar(Xlsx.gerar([{ nome: 'Pauta', colunas: ['Nº', 'Aluno', ...ps.map(p => `${p.tipo} ${p.data}`), 'MAC', 'NPP', 'NPT', 'MT'], linhas }]), `Pauta-${f.turma}-${this.nomeDisc(f.disc)}-T${f.tri}.xlsx`.replace(/[^\w.\- ª]/g, ''));
  },

  /* ================= BOLETINS ================= */
  boletimDados(c) {
    const t = this.turma(c.turma), classe = t ? t.classe : '', esc = this.escala(classe), todas = DB.list('provas'), notas = DB.list('notasProvas');
    const linhas = this.disciplinasDa(classe).map(d => ({ d, ...Notas.final(todas, notas, c.id, d.id, c.turma, this.ano()) }));
    const mfs = linhas.map(l => l.mf).filter(v => v != null), neg = linhas.filter(l => l.mf != null && !Notas.positiva(l.mf, esc)).length;
    const media = Notas.r1(Notas.media(mfs));
    const resultado = !mfs.length ? 'Sem notas' : neg <= (Number(this.cfg().negativasTransitar) || 0) ? 'Transita' : 'Não transita';
    return { t, classe, esc, linhas, media, neg, resultado };
  },
  renderBoletins(el) {
    const ts = this.minhasTurmas();
    if (!this.turmaBoletim || !ts.some(t => t.nome === this.turmaBoletim)) this.turmaBoletim = ts[0] ? ts[0].nome : '';
    const al = this.alunos(this.turmaBoletim);
    el.innerHTML = UI.cabecalho('Boletins e aproveitamento', `Ano letivo ${this.ano()}`) +
      `<div class="barra"><select onchange="Acad.turmaBoletim=this.value;App.render()">${ts.map(t => `<option ${t.nome === this.turmaBoletim ? 'selected' : ''}>${UI.esc(t.nome)}</option>`).join('')}</select></div>` +
      UI.tabela(['Aluno', 'Média geral', 'Negativas', 'Situação', ''], al.map(c => {
        const b = this.boletimDados(c);
        return [`${UI.avatar(c)} <strong>${UI.esc(c.nome)}</strong>`, b.media == null ? '—' : `<b class="${Notas.positiva(b.media, b.esc) ? 'pos' : 'neg'}">${String(b.media).replace('.', ',')}</b>`, b.neg,
          UI.badge(b.resultado, b.resultado === 'Transita' ? 'verde' : b.resultado === 'Não transita' ? 'vermelho' : 'cinza'), `<button class="btn peq" onclick="Acad.verBoletim('${c.id}')">Boletim</button>`];
      }), 'Sem alunos nesta turma.');
  },
  verBoletim(cid) {
    const c = DB.get('criancas', cid), b = this.boletimDados(c), cfg = this.cfg(), fmt = v => v == null ? '—' : String(v).replace('.', ',');
    const cl = v => v == null ? '' : Notas.positiva(v, b.esc) ? 'pos' : 'neg';
    UI.modal('Boletim de notas', `<div class="fatura boletim"><div class="fat-topo"><div><h2>${UI.esc(cfg.nome)}</h2><small>${UI.esc(cfg.morada || '')} · ${UI.esc(cfg.telefone || '')}</small></div><div class="dir"><b>BOLETIM DE NOTAS</b><br><small>Ano letivo ${UI.esc(this.ano())}</small></div></div>
      <p><b>Aluno:</b> ${UI.esc(c.nome)} · <b>Turma:</b> ${UI.esc(c.turma || '')} · <b>Classe:</b> ${UI.esc(b.classe)} · <b>Escala:</b> 0–${b.esc}</p>
      <table class="tabela"><thead><tr><th>Disciplina</th><th>1.º T</th><th>2.º T</th><th>3.º T</th><th>Média final</th></tr></thead><tbody>
      ${b.linhas.map(l => `<tr><td>${UI.esc(l.d.nome)}</td><td class="${cl(l.t1)}">${fmt(l.t1)}</td><td class="${cl(l.t2)}">${fmt(l.t2)}</td><td class="${cl(l.t3)}">${fmt(l.t3)}</td><td><b class="${cl(l.mf)}">${fmt(l.mf)}</b></td></tr>`).join('')}</tbody></table>
      <p><b>Média geral:</b> ${fmt(b.media)} · <b>Disciplinas negativas:</b> ${b.neg} · <b>Situação:</b> ${UI.esc(b.resultado)}</p>
      <p class="assinaturas"><span>O(A) Diretor(a) de turma</span><span>O(A) Encarregado(a) de educação</span></p></div>`,
      { largo: true, rodape: `<button type="button" class="btn prim" onclick="window.print()">Imprimir / Guardar PDF</button>` });
  },

  /* ================= MATRÍCULAS E ANO LETIVO ================= */
  matricula(cid, ano) { return DB.list('matriculas').find(m => m.criancaId === cid && m.anoLetivo === (ano || this.ano())); },
  renderMatriculas(el) {
    const ano = this.ano(), cs = DB.list('criancas').filter(c => c.ativo).sort((a, b) => (a.turma || '').localeCompare(b.turma || '') || a.nome.localeCompare(b.nome));
    const conf = cs.filter(c => (this.matricula(c.id) || {}).estado === 'Confirmada').length;
    el.innerHTML = UI.cabecalho('Matrículas', `Ano letivo ${ano}`, `<button class="btn" onclick="Acad.novoAno()">📅 Abrir novo ano letivo</button>`) +
      `<div class="kpis">${UI.cartao('Alunos ativos', cs.length)}${UI.cartao('Matrículas confirmadas', conf, '', 'verde')}${UI.cartao('Por confirmar', cs.length - conf, '', cs.length - conf ? 'amarelo' : 'verde')}</div>` +
      UI.tabela(['Aluno', 'Turma', 'Classe', 'Matrícula ' + ano, ''], cs.map(c => {
        const m = this.matricula(c.id), e = m ? m.estado : 'Por confirmar';
        return [`<strong>${UI.esc(c.nome)}</strong>`, UI.esc(c.turma || '—'), UI.esc(this.classeDe(c.turma) || '—'), UI.badge(e, e === 'Confirmada' ? 'verde' : e === 'Anulada' ? 'cinza' : 'amarelo') + (m && m.data ? ` <small>${UI.data(m.data)}</small>` : ''),
          e === 'Confirmada' ? '' : `<button class="btn prim peq" onclick="Acad.confirmar('${c.id}')">Confirmar matrícula</button>`];
      }), 'Sem alunos.') +
      `<p class="nota">Ao confirmar, pode criar a cobrança da matrícula/confirmação na Tesouraria. "Abrir novo ano letivo" passa de classe quem transita (pelas médias finais), copia as turmas e deixa as matrículas por confirmar.</p>`;
  },
  confirmar(cid) {
    const c = DB.get('criancas', cid), cfg = this.cfg();
    UI.modal('Confirmar matrícula', `<p><b>${UI.esc(c.nome)}</b> · ${UI.esc(c.turma || '')} · ${UI.esc(this.ano())}</p><div class="grade">
      ${UI.campo('Turma', 'turma', c.turma, { tipo: 'select', opcoes: this.turmas().map(t => t.nome) })}
      ${UI.campo(`Valor da matrícula/confirmação (${cfg.moeda})`, 'valor', cfg.valorConfirmacao || 0, { tipo: 'number', min: 0, ajuda: '0 = sem cobrança' })}</div>`, {
      botao: 'Confirmar', onSubmit: d => {
        c.turma = d.turma; cfg.valorConfirmacao = Number(d.valor) || 0;
        const m = this.matricula(cid);
        if (m) Object.assign(m, { estado: 'Confirmada', data: Util.hoje(), turma: d.turma, classe: this.classeDe(d.turma) });
        else DB.data.matriculas.push({ id: Util.uid(), criancaId: cid, anoLetivo: this.ano(), turma: d.turma, classe: this.classeDe(d.turma), estado: 'Confirmada', data: Util.hoje() });
        if (Number(d.valor) > 0) DB.data.cobrancas.push({ id: Util.uid(), criancaId: cid, tipo: 'Matrícula', referencia: Util.mesAtual(), descricao: `Matrícula/confirmação ${this.ano()}`, valor: Number(d.valor), vencimento: Util.addDias(Util.hoje(), 10), pago: false, criadoEm: Util.hoje() });
        DB.save(); UI.toast('Matrícula confirmada.'); App.render();
      }
    });
  },
  novoAno() {
    const atual = this.ano(), [a, b] = atual.split('/').map(Number), novo = a && b ? `${a + 1}/${b + 1}` : '';
    const cs = DB.list('criancas').filter(c => c.ativo && c.turma);
    const prev = cs.map(c => { const bd = this.boletimDados(c), nc = bd.resultado === 'Transita' ? this.proximaClasse(bd.classe) : bd.classe; return { c, bd, nc }; });
    UI.modal('Abrir novo ano letivo', `<div class="grade">${UI.campo('Novo ano letivo', 'ano', novo, { req: true })}</div>
      <p>O sistema vai: <b>1)</b> copiar as turmas de ${UI.esc(atual)} para o novo ano, subindo a classe (ex.: 5ª A → 6ª A); <b>2)</b> passar para a turma da classe seguinte quem transita; quem não transita ou ainda não tem notas fica na mesma classe; <b>3)</b> deixar as matrículas por confirmar. As notas de ${UI.esc(atual)} ficam guardadas.</p>` +
      UI.tabela(['Aluno', 'Turma atual', 'Situação', 'Nova classe'], prev.map(x => [UI.esc(x.c.nome), UI.esc(x.c.turma), UI.badge(x.bd.resultado, x.bd.resultado === 'Transita' ? 'verde' : x.bd.resultado === 'Não transita' ? 'vermelho' : 'cinza'), UI.esc(x.nc || 'Concluiu')])), {
      largo: true, botao: 'Abrir o novo ano letivo', onSubmit: d => {
        const na = d.ano.trim(); if (!na || na === atual) { UI.toast('Indique um ano letivo diferente.', 'erro'); return false; }
        const velhas = this.turmas(atual), mapa = {};
        velhas.forEach(t => {
          const ncl = this.proximaClasse(t.classe);
          const nomeNovo = ncl ? t.nome.replace(/^(\d+)ª/, (m, n) => (Number(n) + 1) + 'ª').replace(/^Iniciação/, '1ª') : '';
          if (ncl && !DB.list('turmas').some(x => x.anoLetivo === na && x.nome === nomeNovo)) DB.data.turmas.push({ ...t, id: Util.uid(), nome: nomeNovo, classe: ncl, nivel: Notas.nivelDe(ncl), anoLetivo: na });
          // a turma da mesma classe também continua (para quem não transita e para os novos alunos)
          if (!DB.list('turmas').some(x => x.anoLetivo === na && x.nome === t.nome)) DB.data.turmas.push({ ...t, id: Util.uid(), anoLetivo: na });
          mapa[t.nome] = nomeNovo;
        });
        prev.forEach(x => {
          // só passa de classe quem transita; sem notas ou não transita fica na mesma classe (a Secretaria pode mudar a turma depois)
          if (x.bd.resultado === 'Transita') { if (mapa[x.c.turma]) x.c.turma = mapa[x.c.turma]; else if (!this.proximaClasse(x.bd.classe)) x.c.ativo = false; }
          DB.data.matriculas.push({ id: Util.uid(), criancaId: x.c.id, anoLetivo: na, turma: x.c.turma, classe: x.nc || x.bd.classe, estado: 'Por confirmar', resultadoAnterior: x.bd.resultado });
        });
        // professores mantêm as turmas que continuam com o mesmo nome
        DB.list('atribuicoes').filter(x => x.anoLetivo === atual).forEach(x => { if (DB.list('turmas').some(t => t.anoLetivo === na && t.nome === x.turma) && !DB.list('atribuicoes').some(y => y.anoLetivo === na && y.turma === x.turma && y.disciplinaId === x.disciplinaId)) DB.data.atribuicoes.push({ ...x, id: Util.uid(), anoLetivo: na }); });
        this.cfg().anoLetivo = na; this.cfg().trimestreAtual = 1;
        this.sincronizarTurmas(); DB.save(); UI.toast(`Ano letivo ${na} aberto.`); App.render();
      }
    });
  },

  /* ================= PAINEL DA DIREÇÃO / SECRETARIA ================= */
  aproveitamento(turma, tri) {
    const t = this.turma(turma); if (!t) return null;
    const esc = this.escala(t.classe), todas = DB.list('provas'), notas = DB.list('notasProvas'), ds = this.disciplinasDa(t.classe);
    const mts = [];
    this.alunos(turma).forEach(c => ds.forEach(d => { const r = Notas.trimestre(todas, notas, c.id, d.id, turma, tri, this.ano()); if (r.mt != null) mts.push(r.mt); }));
    if (!mts.length) return { turma, classe: t.classe, esc, media: null, pos: null, n: 0 };
    return { turma, classe: t.classe, esc, media: Notas.r1(Notas.media(mts)), pos: Math.round(mts.filter(v => Notas.positiva(v, esc)).length / mts.length * 100), n: mts.length };
  },
  painelGestao() {
    const h = Util.hoje(), tri = this.tri(), ts = this.turmas(), cs = DB.list('criancas').filter(c => c.ativo);
    const nivel = c => Notas.nivelDe(this.classeDe(c.turma)) || 'Sem turma';
    const niveis = [...Notas.NIVEIS, 'Sem turma'].map(n => [n, cs.filter(c => nivel(c) === n).length]).filter(([n, v]) => v || n !== 'Sem turma');
    const maxN = Math.max(1, ...niveis.map(x => x[1]));
    const profs = this.professores(), comAcesso = profs.filter(p => DB.list('users').some(u => u.perfil === 'professor' && u.funcionarioId === p.id && u.ativo)).length;
    const presentes = DB.list('presencas').filter(p => p.data === h && p.entrada).length;
    const ps = DB.list('provas').filter(p => p.anoLetivo === this.ano());
    const semana = ps.filter(p => p.data >= h && p.data <= Util.addDias(h, 7)).sort((a, b) => a.data.localeCompare(b.data));
    const porLancar = ps.filter(p => this.estadoProva(p)[0].startsWith('Por lançar'));
    const mats = cs.filter(c => (this.matricula(c.id) || {}).estado === 'Confirmada').length;
    const aprov = ts.map(t => this.aproveitamento(t.nome, tri)).filter(Boolean);
    const pct = (v, t) => t ? Math.round(v / t * 100) : 0;
    const barra = (v, max, cor) => `<span class="pg-barra"><i style="width:${Math.max(2, Math.round(v / max * 100))}%;${cor ? 'background:' + cor : ''}"></i></span>`;
    return `<div class="painel-escola"><div class="pe-brasao">🎓</div><div><small>Ano letivo</small><b>${UI.esc(this.ano())}</b></div><div><small>Trimestre</small><b>${tri}.º</b></div>
        <div><small>Hoje</small><b>${new Date().toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' })}</b></div>
        <div class="pe-acoes"><a class="btn" href="#/pautas">✏️ Notas</a><a class="btn" href="#/provas">📝 Provas</a><a class="btn" href="#/boletins">📄 Boletins</a></div></div>
      <div class="kpis">${UI.cartao('Alunos', cs.length, `${ts.length} turma(s)`)}
        ${UI.cartao('Presentes hoje', presentes, `${pct(presentes, cs.length)}% dos alunos`, presentes ? 'verde' : '')}
        ${UI.cartao('Professores', profs.length, `${comAcesso} com acesso à app`, comAcesso < profs.length ? 'amarelo' : '')}
        ${UI.cartao('Provas nos próximos 7 dias', semana.length, '', 'azul')}
        ${UI.cartao('Notas por lançar', porLancar.length, 'provas já realizadas', porLancar.length ? 'amarelo' : 'verde')}
        ${UI.cartao('Matrículas confirmadas', `${mats} / ${cs.length}`, UI.esc(this.ano()), mats < cs.length ? 'amarelo' : 'verde')}</div>
      <div class="painel-grid pg-academico">
        <section class="cartao"><h3>Alunos por nível de ensino</h3>${niveis.map(([n, v]) => `<div class="pg-linha"><span>${UI.esc(n)}</span>${barra(v, maxN)}<b>${v}</b></div>`).join('')}</section>
        <section class="cartao"><h3>Aproveitamento por turma <small>· ${tri}.º trimestre</small></h3>${aprov.some(a => a.n) ? aprov.map(a => a.n ? `<div class="pg-linha"><span>${UI.esc(a.turma)}</span>${barra(a.pos, 100, a.pos >= 50 ? '' : 'var(--vermelho)')}<b title="Média · % de notas positivas">${String(a.media).replace('.', ',')} · ${a.pos}%</b></div>` : `<div class="pg-linha suave"><span>${UI.esc(a.turma)}</span><span class="pg-sem">sem notas</span></div>`).join('') + '<p class="suave">Média das notas do trimestre e % de notas positivas.</p>' : '<p class="suave">Ainda não há notas lançadas neste trimestre.</p>'}</section>
        <section class="cartao"><h3>Provas desta semana</h3>${semana.length ? semana.map(p => `<div class="alerta-linha"><div><b>${UI.data(p.data)}</b> · ${UI.esc(p.turma)} · ${UI.esc(this.nomeDisc(p.disciplinaId))} <small>${UI.esc(p.titulo || p.tipo)}</small></div></div>`).join('') : '<p class="suave">Nenhuma prova marcada para os próximos 7 dias.</p>'}</section>
        <section class="cartao"><h3>Notas por lançar ${porLancar.length ? UI.badge(porLancar.length, 'amarelo') : ''}</h3>${porLancar.length ? porLancar.slice(0, 8).map(p => `<div class="alerta-linha"><div><b>${UI.esc(p.turma)}</b> · ${UI.esc(this.nomeDisc(p.disciplinaId))} <small>${UI.esc(this.nomeFunc(p.funcionarioId || this.profDe(p.turma, p.disciplinaId)))} · ${UI.data(p.data)}</small></div><button class="btn peq" onclick="Acad.abrirPauta('${p.turma}','${p.disciplinaId}',${p.trimestre})">Ver</button></div>`).join('') : '<p class="suave">✔ Todas as provas realizadas têm notas.</p>'}</section>
      </div>`;
  },

  /* ================= PAINEL DO PROFESSOR ================= */
  painelProfessor() {
    const at = this.atrib(), turmas = [...new Set(at.map(a => a.turma))], h = Util.hoje();
    const ps = this.provas(), prox = ps.filter(p => p.data >= h).slice(0, 6), porLancar = ps.filter(p => this.estadoProva(p)[0].startsWith('Por lançar'));
    const hoje = new Date().getDay() - 1, tempos = this.cfg().tempos || TEMPOS_PADRAO;
    const aulas = hoje >= 0 && hoje < 5 ? DB.list('horarios').filter(x => (x.anoLetivo || this.ano()) === this.ano() && x.dia === hoje && this.profDe(x.turma, x.disciplinaId) === this.meuFunc()).sort((a, b) => a.tempo - b.tempo) : [];
    return `<div class="kpis">${UI.cartao('As minhas turmas', turmas.length, at.length + ' disciplina(s)')}${UI.cartao('Alunos', turmas.reduce((s, t) => s + this.alunos(t).length, 0))}${UI.cartao('Provas marcadas', prox.length, 'a partir de hoje', 'azul')}${UI.cartao('Notas por lançar', porLancar.length, 'provas já feitas', porLancar.length ? 'amarelo' : 'verde')}</div>
      <div class="painel-grid"><section class="cartao"><h3>Aulas de hoje</h3>${aulas.length ? aulas.map(a => `<div class="alerta-linha"><div><b>${UI.esc(tempos[a.tempo] || '')}</b> — ${UI.esc(this.nomeDisc(a.disciplinaId))}</div><div>${UI.esc(a.turma)}</div></div>`).join('') : '<p class="suave">Sem aulas no horário de hoje.</p>'}</section>
      <section class="cartao"><h3>Notas por lançar ${porLancar.length ? UI.badge(porLancar.length, 'amarelo') : ''}</h3>${porLancar.length ? porLancar.map(p => `<div class="alerta-linha"><div><b>${UI.esc(p.turma)}</b> · ${UI.esc(this.nomeDisc(p.disciplinaId))} <small>${UI.esc(p.titulo || p.tipo)} · ${UI.data(p.data)}</small></div><button class="btn prim peq" onclick="Acad.abrirPauta('${p.turma}','${p.disciplinaId}',${p.trimestre})">Lançar</button></div>`).join('') : '<p class="suave">✔ Todas as notas lançadas.</p>'}</section>
      ${(() => { const f = MeuRH.eu(); if (!f) return ''; const ym = Util.mesAtual(), r = RH.resumo(f.id, ym), ult = DB.list('salarios').filter(x => x.funcionarioId === f.id).sort((x, y) => y.mes.localeCompare(x.mes))[0];
        return `<section class="cartao"><h3>O meu RH · ${UI.mes(ym)}</h3><div class="alerta-linha"><div>Dias presente: <b>${r.presente}</b> · Atrasos: <b>${r.atraso}</b> · Faltas: <b>${r.fj + r.fi}</b>${r.fi ? ` <span class="neg">(${r.fi} injustificada(s))</span>` : ''}</div><a class="btn peq" href="#/meuRH">Ver</a></div>
          ${ult ? `<div class="alerta-linha"><div>Salário de ${UI.mes(ult.mes)}: <b>${UI.money(ult.liquido)}</b>${Number(ult.descontos) ? ` <small>(descontos ${UI.money(ult.descontos)})</small>` : ''} ${ult.pago ? UI.badge('Pago', 'verde') : UI.badge('Por pagar', 'amarelo')}</div><a class="btn peq" href="#/meuSalario">Ver</a></div>` : ''}</section>`; })()}
      <section class="cartao"><h3>Próximas provas</h3>${prox.length ? prox.map(p => `<div class="alerta-linha"><div><b>${UI.data(p.data)}</b> · ${UI.esc(p.turma)} · ${UI.esc(this.nomeDisc(p.disciplinaId))} <small>${UI.esc(p.titulo || p.tipo)}</small></div></div>`).join('') : '<p class="suave">Nenhuma prova marcada.</p>'}<p><button class="btn" onclick="Acad.formProva()">+ Marcar prova</button></p></section></div>`;
  }
};

Pages.turmasAcad = { titulo: 'Turmas', icone: '🏫', area: 'academico', render: el => Acad.renderTurmas(el) };
Pages.disciplinas = { titulo: 'Disciplinas', icone: '📚', area: 'academico', gestao: true, render: el => Acad.renderDisciplinas(el) };
Pages.professores = { titulo: 'Professores', icone: '👩‍🏫', area: 'academico', gestao: true, render: el => Acad.renderProfessores(el) };
// O DCH (Recursos Humanos) também atribui as disciplinas aos professores
Pages.professoresRH = { titulo: 'Professores e disciplinas', icone: '👩‍🏫', area: 'rh', render: el => Acad.renderProfessores(el) };
Pages.horarios = { titulo: 'Horários', icone: '🗓️', area: 'academico', render: el => Acad.renderHorarios(el) };
Pages.provas = { titulo: 'Provas', icone: '📝', area: 'academico', render: el => Acad.renderProvas(el) };
Pages.pautas = { titulo: 'Lançar notas (pautas)', icone: '✏️', area: 'academico', render: el => Acad.renderPautas(el) };
Pages.boletins = { titulo: 'Boletins', icone: '📄', area: 'academico', render: el => Acad.renderBoletins(el) };
Pages.matriculas = { titulo: 'Matrículas', icone: '🎓', area: 'academico', gestao: true, render: el => Acad.renderMatriculas(el) };

/* =========================================================
   O MEU RH — o professor acompanha as suas presenças, faltas,
   férias, descontos e folhas de salário (só leitura; quem
   regista é o DCH / Recursos Humanos)
   ========================================================= */
const MeuRH = {
  mes: '',
  eu() { const id = App.user && App.user.funcionarioId; return id ? DB.get('funcionarios', id) : null; },
  semFicha() { return '<div class="painel-alerta"><p>Este utilizador ainda não está ligado a uma ficha de funcionário. Peça ao DCH / Recursos Humanos para fazer a ligação.</p></div>'; },
  renderPresencas(el) {
    const f = this.eu(); if (!f) { el.innerHTML = UI.cabecalho('Presenças e faltas', '') + this.semFicha(); return; }
    const ym = this.mes || Util.mesAtual(), r = RH.resumo(f.id, ym), fr = RH.feriasResumo(f);
    const regs = DB.list('presencasFunc').filter(p => p.funcionarioId === f.id && p.data.slice(0, 7) === ym).sort((a, b) => b.data.localeCompare(a.data));
    const aus = DB.list('ausencias').filter(a => a.funcionarioId === f.id && (a.fim || a.inicio) >= Util.addDias(Util.hoje(), -365)).sort((a, b) => b.inicio.localeCompare(a.inicio));
    const sug = Math.round(Number(f.salario || 0) / 30 * r.fi);
    const cor = e => ({ Presente: 'verde', Atraso: 'amarelo', 'Falta justificada': 'azul', 'Falta injustificada': 'vermelho', 'Meio dia': 'amarelo', 'Saída antecipada': 'amarelo' }[e] || 'cinza');
    el.innerHTML = UI.cabecalho('As minhas presenças e faltas', `${UI.esc(f.nome)} · ${UI.esc(f.cargo || '')}`,
      `<input type="month" value="${ym}" onchange="MeuRH.mes=this.value;App.render()">`) +
      `<div class="kpis">${UI.cartao('Dias presente', r.presente, UI.mes(ym), 'verde')}${UI.cartao('Atrasos', r.atraso, '', r.atraso ? 'amarelo' : '')}
        ${UI.cartao('Faltas justificadas', r.fj, '', r.fj ? 'azul' : '')}${UI.cartao('Faltas injustificadas', r.fi, r.fi ? `desconto previsto ${UI.money(sug)}` : 'sem desconto', r.fi ? 'vermelho' : 'verde')}
        ${UI.cartao('Férias por marcar', `${fr.restantes} dias`, `de ${fr.direito} em ${fr.ano}${fr.emFerias ? ' · de férias hoje' : ''}`, 'azul')}</div>` +
      (r.fi ? `<div class="painel-alerta"><p><b>${r.fi} falta(s) injustificada(s)</b> em ${UI.mes(ym)}. Pela regra do colégio (salário base ÷ 30 × dias), o desconto previsto é de <b>${UI.money(sug)}</b>. O valor final é decidido pelo DCH na folha de salário.</p></div>` : '') +
      `<section class="cartao"><h3>Registos de ${UI.mes(ym)}</h3>` + UI.tabela(['Data', 'Situação', 'Entrada', 'Saída', 'Motivo / justificação'], regs.map(p => [UI.data(p.data), UI.badge(p.estado || '—', cor(p.estado)), UI.esc(p.entrada || '—'), UI.esc(p.saida || '—'), UI.esc([p.motivo, p.justificada ? 'justificação entregue' : ''].filter(Boolean).join(' · ') || '—')]), 'Sem registos neste mês.') + `</section>` +
      `<section class="cartao" style="margin-top:16px"><h3>Férias e ausências (últimos 12 meses)</h3>` + UI.tabela(['Tipo', 'De', 'Até', 'Dias', 'Observações'], aus.map(a => [UI.esc(a.tipo), UI.data(a.inicio), UI.data(a.fim), a.dias, UI.esc(a.obs || '')]), 'Sem férias ou ausências registadas.') + `</section>` +
      `<p class="nota">Só de consulta. Se algum registo estiver errado, fale com o DCH / Recursos Humanos.</p>`;
  },
  renderSalarios(el) {
    const f = this.eu(); if (!f) { el.innerHTML = UI.cabecalho('Folha de salário', '') + this.semFicha(); return; }
    const l = DB.list('salarios').filter(s => s.funcionarioId === f.id).sort((a, b) => b.mes.localeCompare(a.mes));
    const ano = Util.hoje().slice(0, 4), doAno = l.filter(s => s.mes.startsWith(ano));
    el.innerHTML = UI.cabecalho('A minha folha de salário', `${UI.esc(f.nome)} · ${UI.esc(f.cargo || '')}`) +
      `<div class="kpis">${UI.cartao('Salário base', UI.money(f.salario || 0), 'mensal')}${UI.cartao('Subsídios', UI.money(f.subsidios || 0), 'mensais')}
        ${UI.cartao('Descontos em ' + ano, UI.money(Util.soma(doAno, 'descontos')), `${doAno.filter(s => Number(s.descontos)).length} mês(es) com desconto`, 'amarelo')}
        ${UI.cartao('Recebido em ' + ano, UI.money(Util.soma(doAno.filter(s => s.pago), 'liquido')), `${doAno.filter(s => s.pago).length} mês(es) pagos`, 'verde')}</div>` +
      UI.tabela(['Mês', 'Base', 'Subsídios', 'Descontos', 'Líquido', 'Estado', 'Observações', ''], l.map(s => [`<strong>${UI.mes(s.mes)}</strong>`, UI.money(s.base), UI.money(s.subsidios),
        Number(s.descontos) ? `<span class="neg">− ${UI.money(s.descontos)}</span>` : '—', `<strong>${UI.money(s.liquido)}</strong>`,
        s.pago ? UI.badge('Pago' + (s.dataPagamento ? ' ' + UI.data(s.dataPagamento) : ''), 'verde') : UI.badge('Por pagar', 'amarelo'), `<small>${UI.esc(s.obs || '')}</small>`,
        `<button class="btn peq" onclick="RH.recibo('${s.id}')">Recibo</button>`]), 'Ainda não há folhas de salário.') +
      `<p class="nota">Os descontos (IRT, INSS, faltas injustificadas, adiantamentos) são lançados pelo DCH. Carregue em <b>Recibo</b> para ver ou imprimir o recibo de cada mês.</p>`;
  }
};
Pages.meuRH = { titulo: 'Presenças e faltas', icone: '🕘', area: 'professor', soProfessor: true, render: el => MeuRH.renderPresencas(el) };
Pages.meuSalario = { titulo: 'Folha de salário', icone: '💵', area: 'professor', soProfessor: true, render: el => MeuRH.renderSalarios(el) };
