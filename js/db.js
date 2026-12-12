/* =========================================================
   GESTÃO DA CRECHE — Base de dados local
   Guarda todos os dados no navegador (localStorage).
   ========================================================= */

const Util = {
  uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); },
  // Hash simples para não guardar a senha em texto. NÃO é segurança real (ver README).
  hash(s) {
    let h = 5381; s = 'creche::' + String(s);
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return 'h' + (h >>> 0).toString(16);
  },
  pad(n) { return String(n).padStart(2, '0'); },
  fmt(d) { return d.getFullYear() + '-' + Util.pad(d.getMonth() + 1) + '-' + Util.pad(d.getDate()); },
  hoje() { return Util.fmt(new Date()); },
  agora() { const d = new Date(); return Util.pad(d.getHours()) + ':' + Util.pad(d.getMinutes()); },
  mesAtual() { return Util.hoje().slice(0, 7); },
  mesDelta(ym, n) { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return d.getFullYear() + '-' + Util.pad(d.getMonth() + 1); },
  addDias(data, n) { const d = new Date(data + 'T00:00:00'); d.setDate(d.getDate() + n); return Util.fmt(d); },
  diffDias(a, b) { return Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 86400000); },
  idade(dn) {
    if (!dn) return '—';
    const n = new Date(dn + 'T00:00:00'), h = new Date();
    let meses = (h.getFullYear() - n.getFullYear()) * 12 + (h.getMonth() - n.getMonth());
    if (h.getDate() < n.getDate()) meses--;
    if (meses < 0) return '—';
    const a = Math.floor(meses / 12), m = meses % 12;
    if (a === 0) return m + (m === 1 ? ' mês' : ' meses');
    return a + (a === 1 ? ' ano' : ' anos') + (m ? ' e ' + m + (m === 1 ? ' mês' : ' meses') : '');
  },
  soma(lista, campo) { return lista.reduce((s, x) => s + (Number(x[campo]) || 0), 0); }
};

const DB = {
  KEY: 'creche_gestao_v1',
  COLECOES: ['users', 'criancas', 'presencas', 'rotas', 'reclamacoes', 'cobrancas', 'faturas',
    'despesas', 'produtos', 'movimentos', 'funcionarios', 'ausencias', 'salarios', 'viaturas', 'manutencoes', 'presencasFunc', 'saidasCaixa', 'reforcosCaixa',
    'movimentosCarteira', 'preferenciasPais', 'acessosPais', 'pinsPais', 'eventos', 'respostasEventos', 'notificacoes', 'ementa', 'pedidosPerfil', 'siteConteudo'],
  data: null,

  configPadrao() {
    return {
      nome: 'Creche e ATL - Benival', nif: '', morada: 'Zango II, depois do Banco Sol na pedonal da Unitel, depois da loja da Coca-Cola',
      telefone: '929 294 464', whatsapp: '929294464', email: '',
      moeda: 'Kz', indicativo: '244', diaVencimento: 10, propinaPadrao: 35000,
      faturacaoAuto: true, multaAtiva: false, multaTipo: 'Valor fixo', multaValor: 0, multaDesde: '', saldoMinimo: 500, iban: '', linkAppPais: '', serieFatura: 'FR', anoFatura: String(new Date().getFullYear()), proxFatura: 1,
      turmas: ['Berçário', '1 ano', '2 anos', '3 anos', '4 anos', '5 anos']
    };
  },

  load() {
    let raw = null;
    try { raw = localStorage.getItem(this.KEY); } catch (e) { /* navegador sem armazenamento */ }
    if (raw) { try { this.data = JSON.parse(raw); } catch (e) { this.data = null; } }
    if (!this.data) { this.data = this.seed(); this.save(); }
    this.normalizar();
  },
  normalizar() {
    this.COLECOES.forEach(c => { if (!Array.isArray(this.data[c])) this.data[c] = []; });
    this.data.config = Object.assign(this.configPadrao(), this.data.config || {});
    if (['Creche Pequenos Sonhos', 'ATL Benival'].includes(this.data.config.nome)) this.data.config.nome = 'Creche e ATL - Benival';
    const pad = this.configPadrao();
    ['morada', 'telefone', 'whatsapp'].forEach(k => { if (!this.data.config[k]) this.data.config[k] = pad[k]; });
    // versões antigas: a viatura era só texto dentro da rota → criar o registo da viatura
    this.data.rotas.forEach(r => {
      if (r.viaturaId || !(r.viatura || r.matricula)) return;
      const mat = (r.matricula || '').toUpperCase(), existe = mat && this.data.viaturas.find(x => x.matricula === mat);
      if (existe) { r.viaturaId = existe.id; return; }
      const v = { id: Util.uid(), marca: r.viatura || 'Viatura', modelo: '', matricula: (r.matricula || '').toUpperCase(), lugares: r.capacidade || '', estado: 'Ativa', combustivel: 'Gasóleo', motorista: r.motorista || '', telefoneMotorista: r.telefoneMotorista || '' };
      this.data.viaturas.push(v); r.viaturaId = v.id;
    });
    if (typeof this.data.config.turmas === 'string') this.data.config.turmas = this.data.config.turmas.split(',').map(s => s.trim()).filter(Boolean);
  },
  // interno = true: gravação feita pela própria sincronização (não volta a enviar)
  save(interno) {
    try { localStorage.setItem(this.KEY, JSON.stringify(this.data)); }
    catch (e) { console.error(e); if (typeof UI !== 'undefined') UI.toast('Não foi possível guardar os dados neste navegador.', 'erro'); }
    if (!interno && typeof Nuvem !== 'undefined') Nuvem.agendar();
  },
  list(col) { return this.data[col] || []; },
  get(col, id) { return this.list(col).find(x => x.id === id); },
  insert(col, obj) { obj.id = obj.id || Util.uid(); this.data[col].push(obj); this.save(); return obj; },
  update(col, id, patch) { const o = this.get(col, id); if (o) { Object.assign(o, patch); this.save(); } return o; },
  remove(col, id) { this.data[col] = this.list(col).filter(x => x.id !== id); this.save(); },

  utilizadoresPadrao() {
    const u = (nome, username, senha, perfil) => ({ id: Util.uid(), nome, username, senha: Util.hash(senha), perfil, ativo: true });
    return [
      u('Administrador Geral', 'admin', 'admin123', 'admin'),
      u('Secretaria', 'administracao', 'adm123', 'administracao'),
      u('Tesoureiro(a)', 'tesouraria', 'tes123', 'tesouraria'),
      u('Responsável do Armazém', 'estoque', 'est123', 'estoque'),
      u('Recursos Humanos', 'rh', 'rh123', 'rh'),
      u('Cantina', 'cantina', 'can123', 'cantina')
    ];
  },

  // Dados de demonstração (podem ser apagados em Administrador → Cópia de segurança)
  seed() {
    const U = Util, h = U.hoje(), m2 = U.mesDelta(U.mesAtual(), -2);
    const v1 = { id: U.uid(), marca: 'Toyota', modelo: 'Hiace', matricula: 'LD-12-34-AB', ano: 2019, cor: 'Branca', lugares: 14, combustivel: 'Gasóleo', km: 84500, estado: 'Ativa', motorista: 'Manuel Santos', telefoneMotorista: '923000111', seguradora: 'ENSA Seguros', apolice: 'AUTO-55120', seguroValidade: U.addDias(h, 15), inspecaoValidade: U.addDias(h, 140), licencaValidade: U.addDias(h, 300), proprietario: 'Creche e ATL - Benival' };
    const v2 = { id: U.uid(), marca: 'Hyundai', modelo: 'H1', matricula: 'LD-56-78-CD', ano: 2021, cor: 'Prata', lugares: 10, combustivel: 'Gasóleo', km: 41200, estado: 'Ativa', motorista: 'Joaquim Pedro', telefoneMotorista: '924000222', seguradora: 'Fidelidade Angola', apolice: 'AUTO-77310', seguroValidade: U.addDias(h, 220), inspecaoValidade: U.addDias(h, -3), licencaValidade: U.addDias(h, 260), proprietario: 'Creche e ATL - Benival' };
    const r1 = { id: U.uid(), nome: 'Rota Talatona', motorista: 'Manuel Santos', telefoneMotorista: '923000111', viaturaId: v1.id, capacidade: 14, valorMensal: 15000, horario: '07:00 / 17:30', paragens: 'Talatona, Belas Shopping, Camama' };
    const r2 = { id: U.uid(), nome: 'Rota Kilamba', motorista: 'Joaquim Pedro', telefoneMotorista: '924000222', viaturaId: v2.id, capacidade: 10, valorMensal: 18000, horario: '06:45 / 17:45', paragens: 'Kilamba bloco R, Kilamba bloco Q, Vila Flor' };
    const crianca = (o) => Object.assign({
      id: U.uid(), ativo: true, dataMatricula: m2 + '-01', propina: 35000, morada: '', obs: '',
      encarregado1: {}, encarregado2: {}, autorizados: '', saude: {}, seguro: { tem: false }, transporte: { usa: false }
    }, o);
    const criancas = [
      crianca({ nome: 'Ana Sofia Mendes', dataNasc: '2022-03-14', sexo: 'Feminino', turma: '3 anos', morada: 'Talatona, Rua 12, Casa 5',
        encarregado1: { nome: 'Joana Mendes', parentesco: 'Mãe', telefone: '923456789', whatsapp: '923456789', email: 'joana.mendes@email.com', profissao: 'Enfermeira', localTrabalho: 'Clínica Girassol', bi: '004567890LA041', nif: '004567890LA041' },
        encarregado2: { nome: 'Paulo Mendes', parentesco: 'Pai', telefone: '912345678', whatsapp: '912345678', profissao: 'Engenheiro' },
        autorizados: 'Maria Mendes (avó) — 924111222',
        saude: { tipoSanguineo: 'O+', alergias: 'Amendoim', medicacao: '', doencas: '', hospital: 'Clínica Girassol', contactoEmergencia: '923456789' },
        seguro: { tem: true, seguradora: 'ENSA Seguros', apolice: 'AP-2026-0912', cobertura: 'Acidentes pessoais e assistência médica', validade: U.addDias(h, 20), contacto: '222 000 000' },
        transporte: { usa: true, rotaId: r1.id, paragem: 'Belas Shopping' } }),
      crianca({ nome: 'Miguel Afonso', dataNasc: '2021-07-02', sexo: 'Masculino', turma: '4 anos', propina: 40000, morada: 'Maianga, Rua Rainha Ginga',
        encarregado1: { nome: 'Carla Afonso', parentesco: 'Mãe', telefone: '931222333', whatsapp: '931222333', email: 'carla.afonso@email.com', profissao: 'Professora' },
        autorizados: 'Tio Ricardo Afonso — 923999888', saude: { tipoSanguineo: 'A+', alergias: '' } }),
      crianca({ nome: 'Leonor Cassoma', dataNasc: '2023-01-20', sexo: 'Feminino', turma: '2 anos', morada: 'Kilamba, Bloco R',
        encarregado1: { nome: 'Domingos Cassoma', parentesco: 'Pai', telefone: '944555666', whatsapp: '944555666', profissao: 'Contabilista' },
        encarregado2: { nome: 'Isabel Cassoma', parentesco: 'Mãe', telefone: '945777888' },
        saude: { tipoSanguineo: 'B+', alergias: 'Lactose', medicacao: 'Nenhuma' },
        seguro: { tem: true, seguradora: 'Fidelidade Angola', apolice: 'FA-778812', cobertura: 'Acidentes escolares', validade: U.addDias(h, 200), contacto: '226 000 000' },
        transporte: { usa: true, rotaId: r2.id, paragem: 'Kilamba bloco R' } })
    ];
    const prod = (nome, categoria, unidade, quantidade, minimo, validade, fornecedor, preco, local) => ({ id: U.uid(), nome, categoria, unidade, quantidade, minimo, validade, fornecedor, preco, local });
    const func = (o) => Object.assign({ id: U.uid(), ativo: true, subsidios: 0, banco: '', iban: '', morada: '', obs: '' }, o);
    return {
      demo: true,
      config: this.configPadrao(),
      users: this.utilizadoresPadrao(),
      rotas: [r1, r2],
      viaturas: [v1, v2],
      manutencoes: [{ id: U.uid(), viaturaId: v1.id, data: U.addDias(h, -6), tipo: 'Abastecimento', descricao: '45 litros de gasóleo', custo: 18000, km: 84500, oficina: 'Bomba Sonangol' }],
      criancas,
      presencas: [], reclamacoes: [
        { id: U.uid(), data: U.addDias(h, -2), encarregado: 'Carla Afonso', telefone: '931222333', criancaId: criancas[1].id, canal: 'WhatsApp', assunto: 'Lanche da tarde', descricao: 'O Miguel chegou a casa com fome. Gostaria de saber o que foi servido ao lanche.', estado: 'Aberta', resposta: '' }
      ],
      cobrancas: [], faturas: [], despesas: [], movimentos: [], ausencias: [], salarios: [],
      produtos: [
        prod('Leite em pó infantil', 'Alimentação', 'lata', 12, 10, U.addDias(h, 25), 'Distribuidora Kero', 6500, 'Despensa A'),
        prod('Fraldas tamanho 4', 'Higiene', 'pacote', 4, 8, '', 'Farmácia Central', 9800, 'Armário higiene'),
        prod('Lixívia', 'Limpeza', 'litro', 20, 5, '', 'Shoprite', 900, 'Arrecadação'),
        prod('Lápis de cor (caixa 12)', 'Material didático', 'caixa', 30, 10, '', 'Papelaria Lello', 1500, 'Sala de material'),
        prod('Arroz', 'Alimentação', 'kg', 50, 20, U.addDias(h, 180), 'Distribuidora Kero', 1200, 'Despensa A')
      ],
      funcionarios: [
        func({ nome: 'Teresa Lopes', bi: '001234567LA031', nif: '001234567LA031', dataNasc: '1985-05-10', sexo: 'Feminino', cargo: 'Diretora pedagógica', departamento: 'Direção', telefone: '923100100', email: 'teresa@creche.ao', dataAdmissao: '2019-09-01', contrato: 'Efetivo', fimContrato: '', salario: 450000, subsidios: 50000, contactoEmergencia: 'Mário Lopes — 923100101' }),
        func({ nome: 'Rosa Domingos', bi: '002345678LA032', dataNasc: '1992-11-22', sexo: 'Feminino', cargo: 'Educadora de infância', departamento: 'Pedagógico', telefone: '923200200', dataAdmissao: '2022-02-01', contrato: 'Prazo determinado', fimContrato: U.addDias(h, 120), salario: 220000 }),
        func({ nome: 'Manuel Santos', bi: '003456789LA033', dataNasc: '1980-03-03', sexo: 'Masculino', cargo: 'Motorista', departamento: 'Transporte', telefone: '923000111', dataAdmissao: '2023-01-10', contrato: 'Prazo determinado', fimContrato: U.addDias(h, 25), salario: 180000 })
      ]
    };
  },

  // Apaga os registos (crianças, pagamentos, armazém, etc.) mas mantém utilizadores e configurações
  limparTudo() {
    const { users, config } = this.data;
    this.data = { users, config };
    this.normalizar();
    this.data.config.proxFatura = 1;
    this.save();
  },
  repor() { this.data = this.seed(); this.normalizar(); this.save(); }
};
