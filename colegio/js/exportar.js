/* =========================================================
   Exportação: ficheiros Excel (.xlsx) e CSV sem bibliotecas externas
   (funciona sem internet). Xlsx.gerar([{nome, colunas, linhas, larguras}])
   ========================================================= */

const Xlsx = {
  esc(s) { return String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ''); },
  col(i) { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; },

  // célula: número → numérico com 2 casas; {data:'AAAA-MM-DD'} → texto dd/mm/aaaa; resto → texto
  celula(v, ref, estilo) {
    if (typeof v === 'number' && isFinite(v)) return `<c r="${ref}" s="${estilo === 1 ? 1 : 2}"><v>${v}</v></c>`;
    if (v && typeof v === 'object' && 'data' in v) v = v.data ? v.data.split('-').reverse().join('/') : '';
    return `<c r="${ref}" t="inlineStr" s="${estilo || 0}"><is><t xml:space="preserve">${this.esc(v)}</t></is></c>`;
  },
  folha(f) {
    const linhas = [f.colunas, ...f.linhas];
    const cols = f.colunas.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${(f.larguras && f.larguras[i]) || Math.min(45, Math.max(10, String(c).length + 4))}" customWidth="1"/>`).join('');
    const dados = linhas.map((l, r) => `<row r="${r + 1}">${l.map((v, c) => this.celula(v, this.col(c) + (r + 1), r === 0 ? 1 : 0)).join('')}</row>`).join('');
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols}</cols><sheetData>${dados}</sheetData></worksheet>`;
  },
  gerar(folhas) {
    const nomes = folhas.map(f => f.nome.replace(/[\[\]:*?\/\\]/g, ' ').slice(0, 31));
    const ficheiros = {
      '[Content_Types].xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${folhas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`,
      '_rels/.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
      'xl/workbook.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${nomes.map((n, i) => `<sheet name="${this.esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
      'xl/_rels/workbook.xml.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${folhas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${folhas.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
      'xl/styles.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0F766E"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`
    };
    folhas.forEach((f, i) => { ficheiros[`xl/worksheets/sheet${i + 1}.xml`] = this.folha(f); });
    return new Blob([this.zip(ficheiros)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  },

  /* ZIP sem compressão (suficiente para Excel, LibreOffice e Google Sheets) */
  crcTabela: null,
  crc32(b) {
    if (!this.crcTabela) { this.crcTabela = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; this.crcTabela[n] = c >>> 0; } }
    let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = this.crcTabela[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0;
  },
  zip(ficheiros) {
    const enc = new TextEncoder(), partes = [], central = []; let off = 0;
    const d = new Date(), hora = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), dia = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    const u16 = (v, n) => { v.push(n & 255, (n >>> 8) & 255); }, u32 = (v, n) => { v.push(n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255); };
    Object.entries(ficheiros).forEach(([nome, txt]) => {
      const nb = enc.encode(nome), db = enc.encode(txt), crc = this.crc32(db), h = [];
      u32(h, 0x04034b50); u16(h, 20); u16(h, 0x0800); u16(h, 0); u16(h, hora); u16(h, dia); u32(h, crc); u32(h, db.length); u32(h, db.length); u16(h, nb.length); u16(h, 0);
      partes.push(new Uint8Array(h), nb, db);
      const c = []; u32(c, 0x02014b50); u16(c, 20); u16(c, 20); u16(c, 0x0800); u16(c, 0); u16(c, hora); u16(c, dia); u32(c, crc); u32(c, db.length); u32(c, db.length); u16(c, nb.length); u16(c, 0); u16(c, 0); u16(c, 0); u16(c, 0); u32(c, 0); u32(c, off);
      central.push(new Uint8Array(c), nb);
      off += h.length + nb.length + db.length;
    });
    const tamCentral = central.reduce((s, x) => s + x.length, 0), fim = [], n = Object.keys(ficheiros).length;
    u32(fim, 0x06054b50); u16(fim, 0); u16(fim, 0); u16(fim, n); u16(fim, n); u32(fim, tamCentral); u32(fim, off); u16(fim, 0);
    return new Blob([...partes, ...central, new Uint8Array(fim)]);
  },

  // CSV para Excel em português: separador ";" e vírgula decimal
  csv(f) {
    const v = x => {
      if (typeof x === 'number') return String(Math.round(x * 100) / 100).replace('.', ',');
      if (x && typeof x === 'object' && 'data' in x) x = x.data ? x.data.split('-').reverse().join('/') : '';
      const s = String(x ?? ''); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    return new Blob(['﻿' + [f.colunas, ...f.linhas].map(l => l.map(v).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  },

  descarregar(blob, nome) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  }
};
