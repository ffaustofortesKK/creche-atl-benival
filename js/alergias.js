/* =========================================================
   ALERGIAS — usado pela escola (cantina) e pela app dos pais
   Compara o que está escrito em "Alergias" na ficha da criança com os
   alergénios de cada produto / prato (marcados ou detetados no nome e
   nos ingredientes). Se houver risco, a venda é recusada.
   ========================================================= */

const Alergias = {
  GRUPOS: {
    'Peixe': ['peixe', 'carapau', 'atum', 'bacalhau', 'sardinha', 'cacusso', 'garoupa', 'pescada', 'corvina', 'salmao', 'calulu de peixe'],
    'Marisco': ['marisco', 'mariscos', 'camarao', 'camaroes', 'gamba', 'gambas', 'lagosta', 'caranguejo', 'mexilhao', 'lula', 'polvo', 'ameijoa'],
    'Amendoim': ['amendoim', 'ginguba'],
    'Frutos secos': ['frutos secos', 'noz', 'nozes', 'amendoa', 'amendoas', 'caju', 'avela', 'pistacio'],
    'Leite / lactose': ['leite', 'lactose', 'laticinios', 'lacticinios', 'queijo', 'iogurte', 'manteiga', 'natas', 'gelado'],
    'Ovo': ['ovo', 'ovos'],
    'Glúten': ['gluten', 'trigo', 'farinha de trigo', 'pao', 'bolacha', 'bolachas', 'massa', 'esparguete', 'bolo'],
    'Soja': ['soja'],
    'Sésamo': ['sesamo', 'gergelim'],
    'Chocolate / cacau': ['chocolate', 'cacau'],
    'Morango': ['morango', 'morangos'],
    'Mel': ['mel']
  },
  IGNORAR: ['alergia', 'alergias', 'alergica', 'alergico', 'intolerancia', 'intolerante', 'nenhuma', 'nenhum', 'nao', 'sem', 'leve', 'grave', 'muito', 'pouco', 'a', 'ao', 'as', 'de', 'do', 'da', 'e', 'ou'],

  norm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim(); },
  tem(texto, termo) { return (' ' + texto + ' ').includes(' ' + termo + ' '); },

  // Grupos de alergia e termos livres escritos na ficha da criança
  daCrianca(texto) {
    const t = this.norm(texto), grupos = [];
    if (!t) return { grupos, termos: [] };
    Object.entries(this.GRUPOS).forEach(([g, sin]) => { if (sin.some(s => this.tem(t, s)) || this.tem(t, this.norm(g))) grupos.push(g); });
    const termos = String(texto).split(/[,;\/\n]|\s+e\s+|\s+ou\s+/i).map(x => this.norm(x).split(' ').filter(w => !this.IGNORAR.includes(w)).join(' '))
      .filter(x => x.length >= 4 && !Object.values(this.GRUPOS).flat().includes(x));
    return { grupos, termos };
  },
  // Alergénios de um produto ou prato: os marcados + os detetados no nome/ingredientes
  doItem(item) {
    const g = new Set((item.alergenios || []).filter(x => this.GRUPOS[x]));
    const t = this.norm([item.nome, item.prato, item.descricao].filter(Boolean).join(' '));
    Object.entries(this.GRUPOS).forEach(([nome, sin]) => { if (sin.some(s => this.tem(t, s))) g.add(nome); });
    return [...g];
  },
  // Lista de motivos de risco (vazia = pode comer)
  conflito(textoAlergias, item) {
    const c = this.daCrianca(textoAlergias); if (!c.grupos.length && !c.termos.length) return [];
    const doItem = this.doItem(item), t = this.norm([item.nome, item.prato, item.descricao].filter(Boolean).join(' '));
    const m = c.grupos.filter(g => doItem.includes(g));
    c.termos.forEach(x => { if (this.tem(t, x) && !m.includes(x)) m.push(x); });
    return m;
  },
  checkboxes(nome, marcados) {
    return `<div class="checks-linha">${Object.keys(this.GRUPOS).map(g => `<label><input type="checkbox" name="${nome}" value="${g}" ${(marcados || []).includes(g) ? 'checked' : ''}> ${g}</label>`).join('')}</div>`;
  }
};
