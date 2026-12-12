/* =========================================================
   NOTAS — cálculo das médias (usado pelo sistema, pela app do
   professor e pela app dos pais)
   Cada prova tem um tipo:
     MAC = avaliação contínua (várias por trimestre → média)
     NPP = prova do professor        NPT = prova trimestral
   Média do trimestre (MT) = média das componentes lançadas (MAC, NPP, NPT).
   Média final (MF) = média dos trimestres com nota.
   Escala por nível (Primário 0–10, I e II Ciclo 0–20); positiva = metade.
   ========================================================= */
const Notas = {
  TIPOS: [['MAC', 'Avaliação contínua (MAC)'], ['NPP', 'Prova do professor (NPP)'], ['NPT', 'Prova trimestral (NPT)']],
  NIVEIS: ['Iniciação', 'Ensino Primário', 'I Ciclo', 'II Ciclo'],
  CLASSES: [['Iniciação', 'Iniciação'], ['1ª Classe', 'Ensino Primário'], ['2ª Classe', 'Ensino Primário'], ['3ª Classe', 'Ensino Primário'],
    ['4ª Classe', 'Ensino Primário'], ['5ª Classe', 'Ensino Primário'], ['6ª Classe', 'Ensino Primário'], ['7ª Classe', 'I Ciclo'], ['8ª Classe', 'I Ciclo'],
    ['9ª Classe', 'I Ciclo'], ['10ª Classe', 'II Ciclo'], ['11ª Classe', 'II Ciclo'], ['12ª Classe', 'II Ciclo']],
  ESCALAS: { 'Iniciação': 10, 'Ensino Primário': 10, 'I Ciclo': 20, 'II Ciclo': 20 },

  nivelDe(classe) { const c = this.CLASSES.find(x => x[0] === classe); return c ? c[1] : ''; },
  escala(classe, escalas) { const n = this.nivelDe(classe); return Number((escalas || {})[n]) || this.ESCALAS[n] || 20; },
  r1(v) { return v == null || isNaN(v) ? null : Math.round(v * 10) / 10; },
  media(l) { const v = l.filter(x => x != null && !isNaN(x)).map(Number); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; },

  // provas: lista de provas; notas: lista {provaId, criancaId, valor}
  trimestre(provas, notas, alunoId, disciplinaId, turma, tri, anoLetivo) {
    const ps = provas.filter(p => p.disciplinaId === disciplinaId && p.turma === turma && Number(p.trimestre) === Number(tri) && (!anoLetivo || p.anoLetivo === anoLetivo));
    const val = p => { const n = notas.find(x => x.provaId === p.id && x.criancaId === alunoId); return n && n.valor !== '' && n.valor != null ? Number(n.valor) : null; };
    const comp = t => this.media(ps.filter(p => p.tipo === t).map(val));
    const mac = comp('MAC'), npp = comp('NPP'), npt = comp('NPT');
    return { mac: this.r1(mac), npp: this.r1(npp), npt: this.r1(npt), mt: this.r1(this.media([mac, npp, npt])) };
  },
  final(provas, notas, alunoId, disciplinaId, turma, anoLetivo) {
    const t = [1, 2, 3].map(i => this.trimestre(provas, notas, alunoId, disciplinaId, turma, i, anoLetivo));
    return { t1: t[0].mt, t2: t[1].mt, t3: t[2].mt, mf: this.r1(this.media(t.map(x => x.mt))) };
  },
  positiva(v, escala) { return v != null && v >= escala / 2; }
};
