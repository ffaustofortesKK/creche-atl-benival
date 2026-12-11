/* =========================================================
   SITE DA CRECHE — gestão do conteúdo (Administração)
   Tudo o que está marcado "publicado" aparece no site público (site/).
   As sugestões e reclamações enviadas pelo site chegam a "Reclamações".
   ========================================================= */

const SiteEscola = {
  aba: 'geral',
  ICONES: { brincar: 'Brincar', musica: 'Música', arte: 'Arte', desporto: 'Desporto', livro: 'Leitura', natureza: 'Natureza', puzzle: 'Jogos', estrela: 'Estrela', refeicao: 'Refeições', autocarro: 'Transporte' },
  ATIVIDADES_PADRAO: [
    ['Brincar e aprender', 'Atividades pedagógicas adaptadas a cada idade, do berçário aos 5 anos.', 'brincar'],
    ['Música e dança', 'Canções, ritmos e movimento para desenvolver a coordenação e a alegria.', 'musica'],
    ['Expressão plástica', 'Pintura, recorte e modelagem para soltar a criatividade.', 'arte'],
    ['Educação física', 'Jogos e exercícios ao ar livre para crescer com saúde.', 'desporto'],
    ['Leitura e contos', 'A hora do conto e o primeiro contacto com as letras.', 'livro'],
    ['ATL', 'Apoio aos trabalhos de casa e atividades para as crianças do ensino primário.', 'puzzle']
  ],

  cfg() { return DB.get('siteConteudo', 'site-config') || { id: 'site-config', slogan: 'Aprender a brincar, crescer a sorrir', sobre: '', horario: '', festa: {} }; },
  itens(tipo) { return DB.list('siteConteudo').filter(x => x.tipo === tipo); },
  urlSite() { return (DB.data.config.linkAppPais || 'https://ffaustofortesKK.github.io/creche-atl-benival/pais.html').replace(/pais\.html.*$/, 'site/'); },
  retirarCrianca(cid) {
    const l = DB.list('siteConteudo').filter(x => x.tipo === 'honra' && x.criancaId === cid);
    if (l.length) { DB.data.siteConteudo = DB.list('siteConteudo').filter(x => !(x.tipo === 'honra' && x.criancaId === cid)); DB.save(); }
  },
  nomePublico(nome) { const p = String(nome || '').trim().split(/\s+/); return p.length > 1 ? `${p[0]} ${p[p.length - 1].charAt(0)}.` : p[0] || ''; },

  render(el) {
    const abas = [['geral', 'Geral e localização'], ['atividades', 'Atividades'], ['novidades', 'Novidades'], ['galeria', 'Galeria'], ['honra', 'Quadro de honra'], ['festa', 'Festa de final de ano'], ['publicar', 'Publicar o site']];
    const pend = DB.list('reclamacoes').filter(r => r.canal === 'Site' && r.estado === 'Aberta').length;
    el.innerHTML = UI.cabecalho('Site da creche', 'O que os pais e visitantes veem no site público',
      `<a class="btn" href="site/index.html" target="_blank" rel="noopener">Ver o site</a>${pend ? `<a class="btn" href="#/reclamacoes">✉️ ${pend} mensagem(ns) do site</a>` : ''}`) +
      `<div class="abas">${abas.map(([k, t]) => `<button class="${k === this.aba ? 'ativa' : ''}" onclick="SiteEscola.aba='${k}';App.render()">${t}</button>`).join('')}</div><div id="site-aba"></div>`;
    this['aba_' + this.aba](document.getElementById('site-aba'));
  },
  guardarCfg(patch) { const c = this.cfg(); Object.assign(c, patch); if (DB.get('siteConteudo', 'site-config')) DB.save(); else DB.insert('siteConteudo', c); },

  /* ---------- Geral ---------- */
  aba_geral(el) {
    const c = this.cfg(), cfg = DB.data.config;
    el.innerHTML = `<form id="f-site" class="cartao">${UI.grupo('Apresentação',
      UI.campo('Frase de boas-vindas', 'slogan', c.slogan, { largo: true }) +
      UI.campo('Sobre a creche', 'sobre', c.sobre, { tipo: 'textarea', linhas: 4, largo: true, ph: 'Quem somos, o que oferecemos, idades que recebemos…' }) +
      UI.campo('Horário', 'horario', c.horario, { largo: true, ph: 'Ex.: Segunda a sexta, das 6h30 às 18h30' }) +
      UI.campo('Facebook (link)', 'facebook', c.facebook) + UI.campo('Instagram (link)', 'instagram', c.instagram))}
      ${UI.grupo('Localização (GPS)',
        `<p class="campo largo suave">Morada mostrada: <strong>${UI.esc(cfg.morada || '—')}</strong> (muda em Administrador → Configurações). Para o mapa ficar exato, carregue em "Usar a localização deste aparelho" estando na creche, ou escreva as coordenadas.</p>` +
        UI.campo('Latitude', 'lat', c.lat, { ph: '-8.9…' }) + UI.campo('Longitude', 'lng', c.lng, { ph: '13.4…' }) +
        `<div class="campo"><label>&nbsp;</label><button type="button" class="btn" onclick="SiteEscola.gps()">📍 Usar a localização deste aparelho</button></div>`)}
      <div class="acoes"><button class="btn prim" type="submit">Guardar</button></div></form>
      ${c.lat && c.lng ? `<p class="nota">Mapa: <a href="https://www.google.com/maps?q=${encodeURIComponent(c.lat + ',' + c.lng)}" target="_blank" rel="noopener">ver no Google Maps</a></p>` : ''}`;
    document.getElementById('f-site').addEventListener('submit', e => {
      e.preventDefault(); const d = UI.lerForm(e.target);
      const num = v => v === '' ? '' : Number(String(v).replace(',', '.'));
      d.lat = num(d.lat); d.lng = num(d.lng);
      if ((d.lat !== '' && (isNaN(d.lat) || Math.abs(d.lat) > 90)) || (d.lng !== '' && (isNaN(d.lng) || Math.abs(d.lng) > 180))) { UI.toast('Coordenadas inválidas.', 'erro'); return; }
      this.guardarCfg(d); UI.toast('Guardado.'); App.render();
    });
  },
  gps() {
    if (!navigator.geolocation) { UI.toast('Este aparelho não dá a localização.', 'erro'); return; }
    UI.toast('A obter a localização…');
    navigator.geolocation.getCurrentPosition(p => {
      const f = document.getElementById('f-site'); f.elements.lat.value = p.coords.latitude.toFixed(6); f.elements.lng.value = p.coords.longitude.toFixed(6);
      UI.toast(`Localização obtida (precisão ~${Math.round(p.coords.accuracy)} m). Carregue em Guardar.`);
    }, () => UI.toast('Não foi possível obter a localização (autorize o acesso à localização).', 'erro'), { enableHighAccuracy: true, timeout: 15000 });
  },

  /* ---------- Listas genéricas ---------- */
  lista(el, tipo, titulo, colunas, linha, botao) {
    const l = this.itens(tipo).sort((a, b) => String(b.data || '').localeCompare(String(a.data || '')) || (a.ordem || 0) - (b.ordem || 0));
    el.innerHTML = `<div class="acoes" style="margin-bottom:12px">${botao}</div>` + UI.tabela([...colunas, 'No site', ''], l.map(x => [...linha(x),
      x.publicado ? UI.badge('Publicado', 'verde') : UI.badge('Rascunho', 'cinza'),
      `<div class="acoes-linha"><button class="btn peq" onclick="SiteEscola.alternar('${x.id}')">${x.publicado ? 'Retirar' : 'Publicar'}</button><button class="btn peq" onclick="SiteEscola.form_${tipo}('${x.id}')">Editar</button><button class="btn peq perigo" onclick="SiteEscola.eliminar('${x.id}')">Eliminar</button></div>`]), `Ainda não há ${titulo}.`);
  },
  alternar(id) { const x = DB.get('siteConteudo', id); x.publicado = !x.publicado; DB.save(); App.render(); },
  eliminar(id) { UI.confirmar('Eliminar do site?', () => { DB.remove('siteConteudo', id); App.render(); }, 'Eliminar'); },
  guardarItem(id, tipo, d) { if (id) DB.update('siteConteudo', id, d); else DB.insert('siteConteudo', { id: 'site_' + Util.uid(), tipo, ...d }); UI.toast('Guardado.'); App.render(); },

  /* ---------- Atividades ---------- */
  aba_atividades(el) {
    this.lista(el, 'atividade', 'atividades', ['Atividade', 'Ícone'], x => [`<strong>${UI.esc(x.titulo)}</strong><br><small>${UI.esc(x.descricao || '')}</small>`, UI.esc(this.ICONES[x.icone] || '')],
      `<button class="btn prim" onclick="SiteEscola.form_atividade()">+ Atividade</button>${this.itens('atividade').length ? '' : `<button class="btn" onclick="SiteEscola.atividadesPadrao()">Usar sugestões de atividades</button>`}`);
  },
  atividadesPadrao() {
    this.ATIVIDADES_PADRAO.forEach(([titulo, descricao, icone], i) => DB.data.siteConteudo.push({ id: 'site_' + Util.uid(), tipo: 'atividade', titulo, descricao, icone, ordem: i, publicado: false }));
    DB.save(); UI.toast('Atividades sugeridas criadas como rascunho. Reveja e publique.'); App.render();
  },
  form_atividade(id) {
    const x = id ? DB.get('siteConteudo', id) : { icone: 'brincar', publicado: true };
    UI.modal(id ? 'Editar atividade' : 'Nova atividade', `<div class="grade">${UI.campo('Atividade', 'titulo', x.titulo, { req: true, largo: true })}
      ${UI.campo('Descrição', 'descricao', x.descricao, { tipo: 'textarea', largo: true })}${UI.campo('Ícone', 'icone', x.icone, { tipo: 'select', opcoes: Object.entries(this.ICONES) })}
      ${UI.campo('Ordem', 'ordem', x.ordem || 0, { tipo: 'number' })}${UI.campo('Publicado no site', 'publicado', x.publicado, { tipo: 'checkbox' })}</div>`,
      { onSubmit: d => this.guardarItem(id, 'atividade', d) });
  },

  /* ---------- Novidades ---------- */
  aba_novidades(el) {
    this.lista(el, 'noticia', 'novidades', ['Data', 'Novidade'], x => [UI.data(x.data), `<strong>${UI.esc(x.titulo)}</strong>${x.imagem ? ' 🖼' : ''}<br><small>${UI.esc(String(x.texto || '').slice(0, 120))}</small>`],
      `<button class="btn prim" onclick="SiteEscola.form_noticia()">+ Novidade</button>`);
  },
  form_noticia(id) {
    const x = id ? DB.get('siteConteudo', id) : { data: Util.hoje(), publicado: true };
    let img = x.imagem || '';
    UI.modal(id ? 'Editar novidade' : 'Nova novidade', `<div class="grade">${UI.campo('Título', 'titulo', x.titulo, { req: true, largo: true })}${UI.campo('Data', 'data', x.data, { tipo: 'date', req: true })}
      ${UI.campo('Texto', 'texto', x.texto, { tipo: 'textarea', linhas: 6, largo: true, req: true })}
      <div class="campo largo"><label>Imagem (opcional)</label><input type="file" name="_img" accept="image/*"><small>${Nuvem.ativa() ? 'Fica guardada online.' : 'Precisa da ligação online ativa.'} Não publique fotos de crianças sem autorização dos pais.</small><div id="img-previa">${img ? `<img src="${UI.esc(img)}" class="previa-img" alt="">` : ''}</div></div>
      ${UI.campo('Publicado no site', 'publicado', x.publicado, { tipo: 'checkbox' })}</div>`, {
      largo: true,
      aoAbrir: f => f.elements._img.addEventListener('change', async () => {
        try { img = await this.enviarImagem(f.elements._img.files[0]); document.getElementById('img-previa').innerHTML = `<img src="${UI.esc(img)}" class="previa-img" alt="">`; } catch (e) { UI.toast(e.message, 'erro'); f.elements._img.value = ''; }
      }),
      onSubmit: d => this.guardarItem(id, 'noticia', { ...d, imagem: img })
    });
  },

  /* ---------- Galeria ---------- */
  aba_galeria(el) {
    const l = this.itens('foto').sort((a, b) => String(b.data).localeCompare(String(a.data)));
    el.innerHTML = `<div class="cartao"><h3>Adicionar fotos</h3>${Nuvem.ativa() ? `<p class="suave">Escolha uma ou várias fotos. São reduzidas e guardadas online. Publique só fotos de crianças cujos pais autorizaram (veja "Site: autorizado" na ficha).</p>
        <div class="grade">${UI.campo('Álbum', '_album', 'Dia a dia', { ph: 'Ex.: Festa de Natal 2026' })}<div class="campo"><label>Fotos</label><input type="file" id="galeria-ficheiros" accept="image/*" multiple></div>
        <label class="campo check largo"><input type="checkbox" id="galeria-autorizado"> Confirmo que as crianças nas fotos têm autorização dos pais para o site</label></div>
        <div class="acoes"><button class="btn prim" onclick="SiteEscola.adicionarFotos()">Enviar fotos</button></div>`
      : `<div class="painel-alerta"><p>A galeria precisa da <a href="#/configuracoes">ligação online</a> ativa (as fotos ficam guardadas na internet).</p></div>`}</div>
      <div class="galeria-adm">${l.map(x => `<figure class="${x.publicado ? '' : 'rascunho'}"><img src="${UI.esc(x.url)}" alt="" loading="lazy"><figcaption>${UI.esc(x.album || '')} ${x.legenda ? '· ' + UI.esc(x.legenda) : ''}<br>
        <button class="btn peq" onclick="SiteEscola.alternar('${x.id}')">${x.publicado ? 'Retirar' : 'Publicar'}</button><button class="btn peq" onclick="SiteEscola.form_foto('${x.id}')">Legenda</button><button class="btn peq perigo" onclick="SiteEscola.eliminar('${x.id}')">×</button></figcaption></figure>`).join('') || '<div class="vazio">Ainda não há fotos.</div>'}</div>`;
  },
  async adicionarFotos() {
    const fs = [...document.getElementById('galeria-ficheiros').files], album = document.querySelector('[name="_album"]').value.trim();
    if (!fs.length) { UI.toast('Escolha as fotos.', 'erro'); return; }
    if (!document.getElementById('galeria-autorizado').checked) { UI.toast('Confirme a autorização dos pais.', 'erro'); return; }
    let n = 0;
    for (const f of fs) {
      try { const url = await this.enviarImagem(f); DB.data.siteConteudo.push({ id: 'site_' + Util.uid(), tipo: 'foto', url, album, legenda: '', data: Util.hoje(), publicado: true }); n++; UI.toast(`Foto ${n} de ${fs.length} enviada.`); }
      catch (e) { UI.toast(`Falhou ${f.name}: ${e.message}`, 'erro'); }
    }
    DB.save(); App.render();
  },
  form_foto(id) {
    const x = DB.get('siteConteudo', id);
    UI.modal('Foto', `<img src="${UI.esc(x.url)}" class="previa-img" alt=""><div class="grade">${UI.campo('Legenda', 'legenda', x.legenda, { largo: true })}${UI.campo('Álbum', 'album', x.album)}</div>`,
      { onSubmit: d => this.guardarItem(id, 'foto', d) });
  },
  // Envia para o Storage do Supabase (pasta pública "site") e devolve o endereço público
  async enviarImagem(ficheiro) {
    if (!Nuvem.ativa()) throw new Error('Ative a ligação online para enviar imagens.');
    const dataUrl = await UI.foto(ficheiro, 1200, 0.78), blob = await (await fetch(dataUrl)).blob();
    const nome = `${Util.hoje().slice(0, 7)}/${Util.uid()}.jpg`, base = Nuvem.cfg.url.replace(/\/+$/, '');
    const r = await fetch(`${base}/storage/v1/object/site/${nome}`, { method: 'POST', headers: { apikey: Nuvem.cfg.chave, Authorization: 'Bearer ' + await Nuvem.token(), 'Content-Type': 'image/jpeg', 'x-upsert': 'true' }, body: blob });
    if (!r.ok) throw new Error('Não foi possível enviar (' + r.status + '). Confirme que correu o supabase.sql mais recente.');
    return `${base}/storage/v1/object/public/site/${nome}`;
  },

  /* ---------- Quadro de honra ---------- */
  aba_honra(el) {
    const l = this.itens('honra').sort((a, b) => String(a.turma).localeCompare(String(b.turma)));
    const semAut = DB.list('criancas').filter(c => c.ativo && c.autorizaSite !== true).length;
    el.innerHTML = `<p class="nota">Só aparecem para escolher as crianças cujos pais autorizaram a publicação no site (na matrícula ou na app). ${semAut ? `${semAut} criança(s) sem autorização não podem ser escolhidas.` : ''} No site aparece só o primeiro nome e a inicial do apelido.</p>`;
    const sub = document.createElement('div'); el.appendChild(sub);
    this.lista(sub, 'honra', 'distinções', ['Turma', 'Aluno', 'Distinção'], x => [UI.esc(x.turma), `${UI.esc(x.nome)}${x.mostrarFoto ? ' 📷' : ''}`, `<strong>${UI.esc(x.merito)}</strong><br><small>${UI.esc(x.periodo || '')}</small>`],
      `<button class="btn prim" onclick="SiteEscola.form_honra()">+ Distinção</button>`);
  },
  form_honra(id) {
    const x = id ? DB.get('siteConteudo', id) : { publicado: true, periodo: '', merito: '' };
    const cs = DB.list('criancas').filter(c => c.ativo && c.autorizaSite === true).sort((a, b) => a.nome.localeCompare(b.nome));
    if (!cs.length && !id) { UI.toast('Nenhuma criança tem autorização para aparecer no site.', 'erro'); return; }
    UI.modal(id ? 'Editar distinção' : 'Nova distinção no quadro de honra', `<div class="grade">
      ${UI.campo('Aluno (só com autorização)', 'criancaId', x.criancaId, { tipo: 'select', opcoes: cs.map(c => [c.id, `${c.nome} — ${c.turma}`]), largo: true })}
      ${UI.campo('Distinção', 'merito', x.merito, { req: true, ph: 'Ex.: Melhor leitor, Assiduidade, Colega amigo' })}${UI.campo('Período', 'periodo', x.periodo, { ph: 'Ex.: 1º trimestre 2026/27' })}
      ${UI.campo('Mostrar a foto da criança', 'mostrarFoto', x.mostrarFoto, { tipo: 'checkbox' })}${UI.campo('Publicado no site', 'publicado', x.publicado, { tipo: 'checkbox' })}</div>`, {
      onSubmit: d => {
        const c = DB.get('criancas', d.criancaId);
        if (!c || c.autorizaSite !== true) { UI.toast('Esta criança não tem autorização para o site.', 'erro'); return false; }
        this.guardarItem(id, 'honra', { ...d, nome: this.nomePublico(c.nome), turma: c.turma, foto: d.mostrarFoto && UI.fotoValida(c.foto) ? c.foto : '', autorizado: true });
      }
    });
  },

  /* ---------- Festa ---------- */
  aba_festa(el) {
    const f = this.cfg().festa || {};
    el.innerHTML = `<form id="f-festa" class="cartao">${UI.grupo('Festa de final de ano', UI.campo('Mostrar no site', 'ativa', f.ativa, { tipo: 'checkbox', largo: true }) +
      UI.campo('Título', 'titulo', f.titulo || 'Grande Festa de Final de Ano', { largo: true }) + UI.campo('Data', 'data', f.data, { tipo: 'date' }) + UI.campo('Hora', 'hora', f.hora, { tipo: 'time' }) +
      UI.campo('Local', 'local', f.local, { largo: true }) + UI.campo('Programa / descrição', 'descricao', f.descricao, { tipo: 'textarea', linhas: 5, largo: true, ph: 'Apresentações das turmas, entrega de diplomas, lanche…' }))}
      <div class="acoes"><button class="btn prim" type="submit">Guardar</button></div></form><p class="nota">No site aparece uma contagem decrescente até à festa. Os eventos com "Mostrar no site" (em Eventos) também aparecem na agenda.</p>`;
    document.getElementById('f-festa').addEventListener('submit', e => { e.preventDefault(); this.guardarCfg({ festa: UI.lerForm(e.target) }); UI.toast('Guardado.'); App.render(); });
  },

  /* ---------- Publicar ---------- */
  aba_publicar(el) {
    const c = Nuvem.cfg || {}, codigo = c.url && c.chave ? `window.SITE_CONFIG = { url: '${c.url}', chave: '${c.chave}' };` : '';
    el.innerHTML = `<section class="cartao"><h3>Endereço do site</h3><p><a href="${UI.esc(this.urlSite())}" target="_blank" rel="noopener">${UI.esc(this.urlSite())}</a></p>
      <p class="suave">Funciona depois de ligar o GitHub Pages (Settings → Pages).</p></section><br>
      <section class="cartao"><h3>Ligar o site aos dados da creche (uma só vez)</h3>
      ${codigo ? `<ol class="lista-simples"><li>Abra <a href="https://github.com/ffaustofortesKK/creche-atl-benival/edit/main/site/config.js" target="_blank" rel="noopener">site/config.js no GitHub</a> (com a sua conta).</li>
        <li>Apague o que lá está e cole esta linha:</li></ol><pre class="codigo" id="site-codigo">${UI.esc(codigo)}</pre>
        <div class="acoes"><button class="btn" onclick="navigator.clipboard&&navigator.clipboard.writeText(document.getElementById('site-codigo').textContent).then(()=>UI.toast('Copiado.'))">Copiar</button></div>
        <ol start="3" class="lista-simples"><li>Carregue em <strong>Commit changes</strong>. Em 1 ou 2 minutos o site mostra as novidades, a galeria, o quadro de honra e recebe as sugestões e reclamações.</li></ol>
        <p class="nota">Esta é a chave pública do Supabase (a mesma que vai no link da app dos pais). O site só consegue ler o que está publicado e enviar mensagens; não tem acesso aos dados das crianças.</p>`
      : `<div class="painel-alerta"><p>Ative primeiro a <a href="#/configuracoes">ligação online</a>. Sem ela o site mostra só os contactos, a localização e as atividades base.</p></div>`}</section>`;
  }
};

Pages.siteCreche = { titulo: 'Site da creche', icone: '🌐', area: 'administracao', render: el => SiteEscola.render(el) };
