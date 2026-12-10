/* =========================================================
   Componentes de interface reutilizáveis
   ========================================================= */

const Pages = {}; // registo das páginas: Pages.chave = { titulo, icone, area, render(el) }

const UI = {
  MESES: ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'],

  esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); },
  num(v) { return Number(v || 0).toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); },
  money(v) { return this.num(v) + ' ' + this.esc(DB.data.config.moeda); },
  data(d) { if (!d) return '—'; const p = String(d).split('-'); return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : this.esc(d); },
  mes(ym) { if (!ym) return '—'; const [y, m] = ym.split('-'); return this.MESES[+m - 1] + ' ' + y; },

  toast(msg, tipo = 'ok') {
    const root = document.getElementById('toast-root');
    const t = document.createElement('div');
    t.className = 'toast ' + tipo; t.textContent = msg; root.appendChild(t);
    setTimeout(() => t.classList.add('sair'), 2800);
    setTimeout(() => t.remove(), 3300);
  },

  badge(txt, cor = 'cinza') { return `<span class="badge ${cor}">${this.esc(txt)}</span>`; },

  cabecalho(titulo, sub, acoes = '') {
    return `<div class="pag-topo"><div><h1>${this.esc(titulo)}</h1>${sub ? `<p>${this.esc(sub)}</p>` : ''}</div><div class="acoes">${acoes}</div></div>`;
  },

  cartao(rotulo, valor, extra = '', cor = '') {
    return `<div class="kpi ${cor}"><span>${this.esc(rotulo)}</span><strong>${valor}</strong>${extra ? `<small>${extra}</small>` : ''}</div>`;
  },

  /* ---------- Janelas (modais) ---------- */
  modal(titulo, corpo, opts = {}) {
    const root = document.getElementById('modal-root');
    const botoes = opts.onSubmit
      ? `<button type="button" class="btn" onclick="UI.fechar()">Cancelar</button><button type="submit" form="modal-form" class="btn prim">${this.esc(opts.botao || 'Guardar')}</button>`
      : `<button type="button" class="btn" onclick="UI.fechar()">Fechar</button>`;
    root.innerHTML = `<div class="modal-bg"><div class="modal ${opts.largo ? 'largo' : ''}" role="dialog" aria-modal="true">
      <header><h3>${this.esc(titulo)}</h3><button type="button" class="x" aria-label="Fechar" onclick="UI.fechar()">×</button></header>
      <form id="modal-form" class="modal-corpo">${corpo}</form>
      <footer>${opts.rodape || ''}${botoes}</footer></div></div>`;
    const form = root.querySelector('form');
    form.addEventListener('submit', e => {
      e.preventDefault();
      if (!opts.onSubmit) return;
      const r = opts.onSubmit(this.lerForm(form), form);
      if (r !== false) this.fechar();
    });
    root.querySelector('.modal-bg').addEventListener('mousedown', e => { if (e.target.classList.contains('modal-bg')) this.fechar(); });
    if (opts.aoAbrir) opts.aoAbrir(form);
    if (opts.onSubmit) { const f = form.querySelector('input:not([type=checkbox]),select,textarea'); if (f) f.focus(); }
    return form;
  },
  fechar() { document.getElementById('modal-root').innerHTML = ''; },
  confirmar(msg, cb, botao = 'Confirmar') {
    this.modal('Confirmar', `<p class="confirmar">${this.esc(msg)}</p>`, { botao, onSubmit: () => { setTimeout(cb, 0); } });
  },

  /* ---------- Formulários ---------- */
  campo(label, name, valor, o = {}) {
    const t = o.tipo || 'text', id = 'f_' + name.replace(/\W/g, '_'), req = o.req ? 'required' : '';
    const cls = 'campo' + (o.largo ? ' largo' : '');
    if (t === 'checkbox') return `<label class="campo check ${o.largo ? 'largo' : ''}"><input type="checkbox" name="${name}" ${valor ? 'checked' : ''}> ${this.esc(label)}</label>`;
    let input;
    if (t === 'select') {
      input = `<select id="${id}" name="${name}" ${req}>${(o.opcoes || []).map(op => {
        const [v, l] = Array.isArray(op) ? op : [op, op];
        return `<option value="${this.esc(v)}" ${String(v) === String(valor ?? '') ? 'selected' : ''}>${this.esc(l)}</option>`;
      }).join('')}</select>`;
    } else if (t === 'textarea') {
      input = `<textarea id="${id}" name="${name}" rows="${o.linhas || 3}" ${req} placeholder="${this.esc(o.ph || '')}">${this.esc(valor)}</textarea>`;
    } else {
      input = `<input id="${id}" type="${t}" name="${name}" value="${this.esc(valor)}" ${req} ${o.min != null ? `min="${o.min}"` : ''} ${t === 'number' ? `step="${o.step || 'any'}"` : ''} placeholder="${this.esc(o.ph || '')}">`;
    }
    return `<div class="${cls}"><label for="${id}">${this.esc(label)}${o.req ? ' *' : ''}</label>${input}${o.ajuda ? `<small>${this.esc(o.ajuda)}</small>` : ''}</div>`;
  },
  grupo(titulo, html) { return `<fieldset><legend>${this.esc(titulo)}</legend><div class="grade">${html}</div></fieldset>`; },

  // Lê o formulário para um objeto. Nomes com ponto criam objetos ("seguro.tem"). Nomes com "_" são ignorados.
  lerForm(form) {
    const o = {};
    form.querySelectorAll('[name]').forEach(el => {
      if (el.name.startsWith('_')) return;
      let v;
      if (el.type === 'checkbox') v = el.checked;
      else if (el.type === 'number') v = el.value === '' ? 0 : Number(el.value);
      else v = el.value.trim();
      const partes = el.name.split('.'); let cur = o;
      partes.slice(0, -1).forEach(p => { cur = cur[p] = cur[p] || {}; });
      cur[partes[partes.length - 1]] = v;
    });
    return o;
  },

  /* ---------- Tabelas ---------- */
  tabela(cols, linhas, vazio = 'Sem registos.') {
    if (!linhas.length) return `<div class="vazio">${this.esc(vazio)}</div>`;
    return `<div class="tabela-wrap"><table><thead><tr>${cols.map(c => `<th>${c}</th>`).join('')}</tr></thead>
      <tbody>${linhas.map(l => `<tr>${l.map(c => `<td>${c ?? ''}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  },

  /* ---------- WhatsApp ---------- */
  waNumero(n) {
    let d = String(n || '').replace(/\D/g, '');
    if (!d) return '';
    if (d.startsWith('00')) d = d.slice(2);
    if (d.length <= 9) d = String(DB.data.config.indicativo || '') + d;
    return d;
  },
  waLink(n, msg) { const d = this.waNumero(n); return d ? `https://wa.me/${d}${msg ? '?text=' + encodeURIComponent(msg) : ''}` : ''; },
  btnWa(n, msg, label = 'WhatsApp') {
    const l = this.waLink(n, msg);
    return l ? `<a class="btn wa peq" target="_blank" rel="noopener" href="${this.esc(l)}">${this.esc(label)}</a>`
      : `<span class="btn peq desativado" title="Sem número registado">${this.esc(label)}</span>`;
  },

  opcoesCriancas(incluirVazio = true, soAtivas = true) {
    const l = DB.list('criancas').filter(c => !soAtivas || c.ativo).sort((a, b) => a.nome.localeCompare(b.nome)).map(c => [c.id, c.nome + (c.turma ? ' — ' + c.turma : '')]);
    return incluirVazio ? [['', '— Selecione —'], ...l] : l;
  }
};
