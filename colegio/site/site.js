/* Site público da Colégio Santa Maria Gaspar
   Os conteúdos vêm da base de dados online (funções site_dados / site_mensagem).
   Sem ligação configurada: usa os dados deste aparelho (pré-visualização) ou o conteúdo base. */
{
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = id => document.getElementById(id);
  const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const MESES_L = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const hoje = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const dataLonga = d => { if (!d) return ''; const [a, m, dd] = d.split('-'); return `${Number(dd)} de ${MESES_L[Number(m) - 1]} de ${a}`; };
  const urlSegura = u => /^(https:\/\/|data:image\/jpeg;base64,)/.test(String(u || '')) ? u : '';
  const CORES = ['#14234b', '#14234b', '#14234b', '#14234b', '#14234b', '#14234b'];
  const ICONES = {
    brincar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="8" height="8" rx="1.5"/><rect x="13" y="11" width="8" height="8" rx="1.5"/><rect x="8" y="3" width="8" height="8" rx="1.5"/></svg>',
    musica: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
    arte: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.6-.9 1.6-1.7 0-1.2-1-1.6-1-2.6 0-.9.8-1.7 1.8-1.7H17a4 4 0 0 0 4-4C21 6.4 17 3 12 3z"/><circle cx="7.5" cy="11" r="1.2"/><circle cx="10.5" cy="7" r="1.2"/><circle cx="15" cy="7.5" r="1.2"/></svg>',
    desporto: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18M3 12h18"/></svg>',
    livro: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 5c3-1.5 7-1.5 10 1 3-2.5 7-2.5 10-1v14c-3-1.5-7-1.5-10 1-3-2.5-7-2.5-10-1z"/><path d="M12 6v14"/></svg>',
    natureza: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21c0-9 6-15 16-16-1 10-7 16-16 16z"/><path d="M5 21l8-8"/></svg>',
    puzzle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3h4v2a2 2 0 1 0 4 0V3h3v7h-2a2 2 0 1 0 0 4h2v7h-7v-2a2 2 0 1 0-4 0v2H3v-7h2a2 2 0 1 0 0-4H3V3h7z"/></svg>',
    estrela: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 3l2.8 5.8 6.2.9-4.5 4.4 1.1 6.3L12 17.4l-5.6 3 1.1-6.3L3 9.7l6.2-.9z"/></svg>',
    refeicao: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3v8a2 2 0 0 0 2 2v8M10 3v8a2 2 0 0 1-2 2M18 21V3c-2 0-4 2-4 6v4h4"/></svg>',
    autocarro: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="13" rx="3"/><path d="M3 11h18"/><circle cx="7.5" cy="19" r="1.5"/><circle cx="16.5" cy="19" r="1.5"/></svg>'
  };
  const IC = {
    tel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2"/></svg>',
    wa: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 21l1.7-5A9 9 0 1 1 8 19.3z"/></svg>',
    pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 22s7-6.5 7-12a7 7 0 0 0-14 0c0 5.5 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/></svg>',
    mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>',
    hora: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>'
  };
  const MEDALHA = '<svg viewBox="0 0 54 54"><circle cx="27" cy="27" r="25" fill="#ffc93c"/><circle cx="27" cy="27" r="19" fill="#ffe08a"/><path d="M27 14l3.9 8 8.8 1.2-6.4 6.1 1.6 8.7L27 33.9 19.1 38l1.6-8.7-6.4-6.1 8.8-1.2z" fill="#f29d00"/></svg>';

  const BASE = { escola: { nome: 'Colégio Santa Maria Gaspar', telefone: '', whatsapp: '', indicativo: '244', morada: '' }, site: {}, itens: [], eventos: [] };

  /* ---------- Fonte dos dados ---------- */
  const cfg = window.SITE_CONFIG || {};
  const online = !!(cfg.url && cfg.chave);
  async function rpc(fn, args) {
    const r = await fetch(cfg.url.replace(/\/+$/, '') + '/rest/v1/rpc/' + fn, { method: 'POST', headers: { apikey: cfg.chave, Authorization: 'Bearer ' + cfg.chave, 'Content-Type': 'application/json' }, body: JSON.stringify(args || {}) });
    if (!r.ok) throw new Error('Erro ' + r.status);
    return r.json();
  }
  function lerLocal() {
    try { const d = JSON.parse(localStorage.getItem('colegio_smg_v1') || 'null'); return d && d.config ? d : null; } catch (e) { return null; }
  }
  function dadosLocais(d) {
    const sc = d.siteConteudo || [], c = d.config;
    return {
      escola: { nome: c.nome, telefone: c.telefone, whatsapp: c.whatsapp, email: c.email, morada: c.morada, indicativo: c.indicativo },
      site: sc.find(x => x.id === 'site-config') || {},
      itens: sc.filter(x => x.id !== 'site-config' && x.publicado).map(x => { const y = { ...x }; delete y.autorizado; delete y.criancaId; return y; }),
      eventos: (d.eventos || []).filter(e => e.noSite && e.data >= hoje()).sort((a, b) => a.data.localeCompare(b.data))
    };
  }
  async function carregar() {
    if (online) { try { return await rpc('site_dados'); } catch (e) { console.warn(e); } }
    const l = lerLocal(); if (l) return dadosLocais(l);
    return BASE;
  }

  /* ---------- Desenhar ---------- */
  let D = BASE, fotos = [], fotoAtual = 0, filtroAlbum = '';
  function waNum(n, ind) { const d = String(n || '').replace(/\D/g, ''); return d ? (d.length <= 9 ? String(ind || '244') + d : d) : ''; }
  function mapaUrl(s, e) { return s.lat && s.lng ? `https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent((e.morada ? e.morada + ', ' : '') + 'Luanda, Angola')}`; }

  function desenhar() {
    const e = { ...BASE.escola, ...(D.escola || {}) }, s = D.site || {}, itens = D.itens || [];
    const tipo = t => itens.filter(x => x.tipo === t);
    const wa = waNum(e.whatsapp || e.telefone, e.indicativo), tel = String(e.telefone || '').replace(/[^\d+]/g, '');
    document.title = e.nome;
    $('titulo').textContent = e.nome; $('nome-topo').textContent = e.nome; $('nome-rodape').textContent = e.nome; $('morada-rodape').textContent = e.morada || '';
    if (s.slogan) $('slogan').textContent = s.slogan;
    $('botoes-heroi').innerHTML = `<a class="btn" href="#mensagens">Pedir informações</a>` + (tel ? `<a class="btn verde" href="tel:${esc(tel)}">${IC.tel.replace('<svg', '<svg width="20" height="20"')} Ligar ${esc(e.telefone)}</a>` : '') +
      (wa ? `<a class="btn verde" href="https://wa.me/${wa}" target="_blank" rel="noopener">WhatsApp</a>` : '') +
      `<a class="btn branco" href="${esc(mapaUrl(s, e))}" target="_blank" rel="noopener">Como chegar</a>`;
    $('sobre-texto').textContent = s.sobre || `O ${e.nome} acolhe os alunos da Iniciação ao II Ciclo num ambiente seguro e exigente, com professores dedicados e acompanhamento próximo das famílias.`;
    $('fichas').innerHTML = [['Níveis', 'Iniciação ao II Ciclo'], e.morada ? ['Onde', e.morada] : null, s.horario ? ['Horário', s.horario] : null, ['Contacto', e.telefone]].filter(x => x && x[1]).map(([k, v]) => `<li><b>${esc(k)}</b>${esc(v)}</li>`).join('');

    // atividades (as publicadas ou, se ainda não houver, as habituais de um colégio/)
    let ativ = tipo('atividade').sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
    if (!ativ.length) ativ = [['Ensino de qualidade', 'Da Iniciação ao II Ciclo, com professores qualificados.', 'livro'], ['Línguas e leitura', 'Português, Inglês e o gosto pela leitura.', 'estrela'], ['Ciências e tecnologia', 'Matemática, ciências e informática.', 'puzzle'], ['Desporto', 'Educação física e jogos.', 'desporto'], ['Artes e música', 'Educação visual, música e teatro.', 'musica'], ['Acompanhamento', 'Notas e provas acompanhadas pelos pais na app.', 'brincar']].map(([titulo, descricao, icone]) => ({ titulo, descricao, icone }));
    $('lista-atividades').innerHTML = ativ.map((a, i) => `<article class="atividade" style="--cor:${CORES[i % CORES.length]}"><div class="ic">${ICONES[a.icone] || ICONES.estrela}</div><h3>${esc(a.titulo)}</h3><p>${esc(a.descricao || '')}</p></article>`).join('');

    // festa
    const f = s.festa || {};
    $('festa').hidden = !(f.ativa && f.data);
    if (f.ativa && f.data) {
      $('festa-titulo').textContent = f.titulo || 'Festa de final de ano';
      $('festa-quando').textContent = `${dataLonga(f.data)}${f.hora ? ' · ' + f.hora : ''}${f.local ? ' · ' + f.local : ''}`;
      $('festa-desc').textContent = f.descricao || '';
      contagem(f.data, f.hora);
    }
    // agenda
    const evs = D.eventos || [];
    $('agenda').hidden = !evs.length;
    $('lista-agenda').innerHTML = evs.map(v => `<div class="ev"><div class="dia"><b>${Number(v.data.slice(8))}</b><small>${MESES[Number(v.data.slice(5, 7)) - 1]}</small></div><div><h3>${esc(v.titulo)}</h3><p>${esc(v.tipo || '')}${v.horaInicio ? ' · ' + esc(v.horaInicio) : ''}${v.local ? ' · ' + esc(v.local) : ''}</p></div></div>`).join('');
    // novidades
    const nov = tipo('noticia').sort((a, b) => String(b.data).localeCompare(String(a.data))).slice(0, 9);
    $('novidades').hidden = !nov.length;
    $('lista-novidades').innerHTML = nov.map(n => `<article class="novidade">${urlSegura(n.imagem) ? `<img src="${esc(n.imagem)}" alt="" loading="lazy">` : ''}<div><small>${esc(dataLonga(n.data))}</small><h3>${esc(n.titulo)}</h3><p>${esc(n.texto || '')}</p></div></article>`).join('');
    // quadro de honra (por turma)
    const hon = tipo('honra'), turmas = [...new Set(hon.map(h => h.turma))].sort();
    $('honra').hidden = !hon.length;
    $('lista-honra').innerHTML = turmas.map(t => `<div class="turma"><h3>Turma ${esc(t)}</h3>${hon.filter(h => h.turma === t).map(h => `<div class="estrela"><div class="medalha">${urlSegura(h.foto) ? `<img src="${esc(h.foto)}" alt="">` : MEDALHA}</div><div><b>${esc(h.nome)}</b><span>${esc(h.merito)}${h.periodo ? ' · ' + esc(h.periodo) : ''}</span></div></div>`).join('')}</div>`).join('');
    // galeria
    fotos = tipo('foto').filter(x => urlSegura(x.url)).sort((a, b) => String(b.data).localeCompare(String(a.data)));
    $('galeria').hidden = !fotos.length;
    desenharGaleria();
    // mapa e contactos
    $('mapa').innerHTML = s.lat && s.lng
      ? `<iframe title="Mapa do colégio" loading="lazy" src="https://www.openstreetmap.org/export/embed.html?bbox=${s.lng - 0.006},${s.lat - 0.004},${Number(s.lng) + 0.006},${Number(s.lat) + 0.004}&layer=mapnik&marker=${s.lat},${s.lng}"></iframe>`
      : `<iframe title="Mapa do colégio" loading="lazy" src="https://maps.google.com/maps?q=${encodeURIComponent((e.morada ? e.morada + ', ' : '') + 'Luanda, Angola')}&z=14&output=embed"></iframe>`;
    $('cartoes-contacto').innerHTML = [
      tel && ['tel:' + tel, IC.tel, '#ff6b6b', 'Telefone', e.telefone],
      wa && ['https://wa.me/' + wa, IC.wa, '#25d366', 'WhatsApp', e.whatsapp || e.telefone],
      e.email && ['mailto:' + e.email, IC.mail, '#9b5de5', 'E-mail', e.email],
      ['' + mapaUrl(s, e), IC.pin, '#2bb3e6', 'Morada (toque para ver o caminho)', e.morada || 'Ver no mapa'],
      s.horario && ['', IC.hora, '#ffb020', 'Horário', s.horario]
    ].filter(Boolean).map(([href, ic, cor, rot, val]) => `<${href ? `a href="${esc(href)}" ${/^https/.test(href) ? 'target="_blank" rel="noopener"' : ''}` : 'div'} class="contacto"><span class="ic">${ic}</span><div><b>${esc(rot)}</b><span>${esc(val)}</span></div></${href ? 'a' : 'div'}>`).join('') +
      (s.facebook || s.instagram ? `<div class="contacto"><div><b>Redes sociais</b><span>${s.facebook ? `<a href="${esc(s.facebook)}" target="_blank" rel="noopener">Facebook</a> ` : ''}${s.instagram ? `<a href="${esc(s.instagram)}" target="_blank" rel="noopener">Instagram</a>` : ''}</span></div></div>` : '');
    // menu
    const sec = [['ensino', 'Ensino'], ['atividades', 'O colégio'], ['agenda', 'Calendário'], ['novidades', 'Notícias'], ['honra', 'Quadro de honra'], ['galeria', 'Galeria'], ['contactos', 'Contactos'], ['mensagens', 'Matrículas']];
    $('menu').innerHTML = sec.filter(([id]) => !$(id).hidden).map(([id, t]) => `<a href="#${id}" onclick="document.body.classList.remove('menu-aberto')">${t}</a>`).join('') + '<a class="menu-pais" href="../pais.html">Portal do encarregado</a>';
  }

  let relogio = null;
  function contagem(data, hora) {
    const alvo = new Date(`${data}T${hora || '09:00'}:00`);
    const tick = () => {
      let s = Math.max(0, Math.floor((alvo - new Date()) / 1000));
      if (!s) { $('contagem').innerHTML = '<div style="width:auto;padding:14px 24px"><b>É hoje!</b><span>Venha festejar connosco</span></div>'; clearInterval(relogio); return; }
      const d = Math.floor(s / 86400); s %= 86400; const h = Math.floor(s / 3600); s %= 3600; const m = Math.floor(s / 60); s %= 60;
      $('contagem').innerHTML = [[d, 'dias'], [h, 'horas'], [m, 'minutos'], [s, 'segundos']].map(([v, t]) => `<div><b>${v}</b><span>${t}</span></div>`).join('');
    };
    clearInterval(relogio); tick(); relogio = setInterval(tick, 1000);
  }

  function desenharGaleria() {
    const albuns = [...new Set(fotos.map(f => f.album).filter(Boolean))];
    $('filtros-galeria').innerHTML = albuns.length > 1 ? [['', 'Todas'], ...albuns.map(a => [a, a])].map(([v, t]) => `<button class="${v === filtroAlbum ? 'ativo' : ''}" data-album="${esc(v)}">${esc(t)}</button>`).join('') : '';
    const l = fotos.filter(f => !filtroAlbum || f.album === filtroAlbum);
    $('lista-galeria').innerHTML = l.map((f, i) => `<button data-i="${i}" aria-label="Ver foto${f.legenda ? ': ' + esc(f.legenda) : ''}"><img src="${esc(f.url)}" alt="${esc(f.legenda || f.album || '')}" loading="lazy"></button>`).join('');
  }
  $('filtros-galeria').addEventListener('click', ev => { const b = ev.target.closest('button'); if (!b) return; filtroAlbum = b.dataset.album; desenharGaleria(); });
  const lb = $('lightbox');
  const visiveis = () => fotos.filter(f => !filtroAlbum || f.album === filtroAlbum);
  function mostrar(i) { const l = visiveis(); fotoAtual = (i + l.length) % l.length; lb.querySelector('img').src = l[fotoAtual].url; lb.querySelector('figcaption').textContent = l[fotoAtual].legenda || l[fotoAtual].album || ''; lb.hidden = false; }
  $('lista-galeria').addEventListener('click', ev => { const b = ev.target.closest('button'); if (b) mostrar(Number(b.dataset.i)); });
  lb.querySelector('.lb-fechar').onclick = () => lb.hidden = true;
  lb.querySelector('.lb-ant').onclick = () => mostrar(fotoAtual - 1);
  lb.querySelector('.lb-seg').onclick = () => mostrar(fotoAtual + 1);
  lb.addEventListener('click', ev => { if (ev.target === lb) lb.hidden = true; });
  document.addEventListener('keydown', ev => { if (lb.hidden) return; if (ev.key === 'Escape') lb.hidden = true; if (ev.key === 'ArrowLeft') mostrar(fotoAtual - 1); if (ev.key === 'ArrowRight') mostrar(fotoAtual + 1); });

  /* ---------- Sugestões e reclamações ---------- */
  $('f-mensagem').addEventListener('submit', async ev => {
    ev.preventDefault();
    const f = ev.target, est = $('msg-estado'), b = f.querySelector('button[type=submit]');
    const d = { p_tipo: f.tipo.value, p_nome: f.nome.value.trim(), p_telefone: f.telefone.value.trim(), p_assunto: f.assunto.value.trim(), p_texto: f.texto.value.trim() };
    if (d.p_nome.length < 2 || d.p_texto.length < 5) { est.className = 'msg-estado erro'; est.textContent = 'Escreva o seu nome e a mensagem.'; return; }
    b.disabled = true; est.className = 'msg-estado'; est.textContent = 'A enviar…';
    try {
      if (online) { const r = await rpc('site_mensagem', d); if (r && r.erro) throw new Error(r.erro); }
      else {
        const l = lerLocal();
        if (!l) throw new Error('SEM_LIGACAO');
        const v = new Date(), dt = hoje();
        (l.reclamacoes = l.reclamacoes || []).push({ id: 'site_' + Date.now().toString(36), data: dt, encarregado: d.p_nome, telefone: d.p_telefone, canal: 'Site', tipoMensagem: d.p_tipo, assunto: d.p_assunto || d.p_tipo, descricao: d.p_texto, estado: 'Aberta', resposta: '' });
        localStorage.setItem('colegio_smg_v1', JSON.stringify(l));
      }
      f.reset(); est.className = 'msg-estado ok'; est.textContent = `Obrigado! A sua ${d.p_tipo.toLowerCase()} foi enviada ao colégio.`;
    } catch (e) {
      const e2 = { ...BASE.escola, ...(D.escola || {}) }, wa = waNum(e2.whatsapp || e2.telefone, e2.indicativo);
      est.className = 'msg-estado erro';
      est.innerHTML = e.message === 'SEM_LIGACAO' || /Erro|fetch/i.test(e.message)
        ? `Não foi possível enviar pelo site. <a href="https://wa.me/${wa}?text=${encodeURIComponent(`${d.p_tipo} de ${d.p_nome}: ${d.p_texto}`)}" target="_blank" rel="noopener">Envie por WhatsApp</a>.`
        : esc(e.message);
    } finally { b.disabled = false; }
  });

  desenhar();
  carregar().then(d => { D = d || BASE; desenhar(); });
}
