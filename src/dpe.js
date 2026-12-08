/* DPE — DATA PARA EXPEDIR NA FAIXA DO TOPO (v16.37.3)
 *
 * O QUE FAZ
 * Calcula a data em que a etiqueta tem que sair do galpão e desenha uma faixa no topo:
 *   - DPE hoje ou atrasada  -> faixa PRETA  "PRIORITÁRIO · DPE: SEG 07/12"
 *   - DPE futura            -> faixa vazada "DPE: TER 08/12"
 * Sempre dia da semana + data, nunca "hoje"/"amanhã": operador que atrasou não se perde.
 *
 * DE ONDE VEM A INFORMAÇÃO (sem consultar nada, sem rede)
 * 1. O texto do PDF, lido direto dos fluxos de conteúdo com o pdf-lib que já está
 *    carregado — sem pdf.js e sem renderizar, por isso custa poucos milissegundos.
 *    O rodapé que o WMS cola é texto mesmo nas etiquetas rasterizadas: dele sai a
 *    transportadora e o canal, "Transportadora: MERCADO LIVRE (MKT)".
 * 2. Data escrita pela própria transportadora, quando existe e é legível:
 *    Mercado Livre "Despachar: terça 8/dec", Shopee "Envio previsto: 05/11",
 *    iMile "Data de envio:31/10", TikTok a data da venda "2026-10-31 10:51".
 * 3. Sem data na etiqueta: regra de corte por canal, contra a hora da impressão
 *    (regras definidas pelo Rafael em 07/12/2026):
 *      Mercado Livre e Shopee .... até 16h hoje, depois amanhã; sábado conta como dia útil
 *      Amazon, Magalu e Shein .... até 14h hoje, depois amanhã
 *      J3 Flex (ECOM) ............ até 11h hoje, depois amanhã
 *      TikTok e Kwai ............. data da venda (ou da impressão) + tabela D+2:
 *                                  seg->qua, ter->qui, qua->sex, qui->seg, sex/sáb/dom->ter
 *      E-commerce (ECOM) ......... sempre o próximo dia útil (sexta -> segunda)
 *      Full, B2B, retirada e o que não for reconhecido: sem faixa.
 *    Feriados não entram (não há calendário na extensão).
 *
 * NÃO PODE DERRUBAR A IMPRESSÃO: tudo dentro de try/catch; erro = etiqueta sem faixa.
 * Desliga pelo config remoto: faixaDpe:false.
 */
(function (raiz) {
  const DIAS = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SAB'];
  const MESES = { jan: 0, fev: 1, feb: 1, mar: 2, abr: 3, apr: 3, mai: 4, may: 4, jun: 5,
    jul: 6, ago: 7, aug: 7, set: 8, sep: 8, out: 9, oct: 9, nov: 10, dez: 11, dec: 11 };

  // ── texto do PDF sem pdf.js ────────────────────────────────────────────────
  // escapes de string literal do PDF (\n vira byte 0x0A, não a letra n — numa fonte CID
  // esse byte é metade do código de um glifo, ex.: o "1" da data do TikTok)
  const ESC = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', '\n': '', '\r': '' };
  function textoDaPagina(page) {
    const L = raiz.PDFLib;
    const ctx = page.doc.context;
    const partes = [];
    const N = (n) => L.PDFName.of(n);
    const look = (o) => (o instanceof L.PDFRef ? ctx.lookup(o) : o);
    const bytesDe = (st) => {
      try {
        if (st instanceof L.PDFRawStream) return L.decodePDFRawStream(st).decode();
        if (st && st.getContents) return st.getContents();
      } catch (e) {}
      return null;
    };
    const str = (bytes) => {
      let s = '';
      for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
      return s;
    };
    const hex2bin = (h) => {
      h = h.replace(/\s+/g, '');
      let o = '';
      for (let i = 0; i + 1 < h.length; i += 2) o += String.fromCharCode(parseInt(h.substr(i, 2), 16));
      return o;
    };
    // ToUnicode de fontes Type0 (Identity-H): mapa código(2 bytes) → texto. Cache por ref.
    const cmaps = new Map();
    const cmapDe = (fontRef) => {
      const k = fontRef instanceof L.PDFRef ? fontRef.toString() : null;
      if (k && cmaps.has(k)) return cmaps.get(k);
      let mapa = null;
      try {
        const f = look(fontRef);
        const sub = f && f.get(N('Subtype'));
        if (sub && sub.toString() === '/Type0') {
          const b = bytesDe(look(f.get(N('ToUnicode'))));
          if (b && b.length < 3e5) {
            mapa = new Map();
            const t = str(b);
            const u = (h) => { let o = ''; for (let i = 0; i + 3 < h.length; i += 4) o += String.fromCharCode(parseInt(h.substr(i, 4), 16)); return o; };
            let m;
            const reBlocoC = /beginbfchar([\s\S]*?)endbfchar/g;
            while ((m = reBlocoC.exec(t))) {
              const re = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g; let x;
              while ((x = re.exec(m[1]))) mapa.set(parseInt(x[1], 16), u(x[2]));
            }
            const reBlocoR = /beginbfrange([\s\S]*?)endbfrange/g;
            while ((m = reBlocoR.exec(t))) {
              // forma com lista: <lo> <hi> [<u1> <u2> ...]
              const corpo = m[1].replace(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*\[([^\]]*)\]/g, (_, a, b, lista) => {
                const lo = parseInt(a, 16), us = lista.match(/<[0-9A-Fa-f]+>/g) || [];
                for (let i = 0; i < us.length && i <= 512; i++) mapa.set(lo + i, u(us[i].slice(1, -1)));
                return ' ';
              });
              const re = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g; let x;
              while ((x = re.exec(corpo))) {
                const lo = parseInt(x[1], 16), hi = Math.min(parseInt(x[2], 16), lo + 512);
                const base = parseInt(x[3], 16);
                for (let c = lo; c <= hi; c++) mapa.set(c, String.fromCharCode(base + c - lo));
              }
            }
          }
        }
      } catch (e) { mapa = null; }
      if (k) cmaps.set(k, mapa);
      return mapa;
    };
    const ler = (st, res) => {
      const bytes = bytesDe(st);
      if (!bytes || bytes.length > 2e6) return;
      const s = str(bytes);
      if (s.indexOf('BT') < 0) return;
      let fontes = null;
      try { fontes = look(res) && look(res).lookup(N('Font')); } catch (e) {}
      let mapa = null;
      const out = [];
      // tokens: "/Nome tam Tf", strings literais "(...)" e hexadecimais "<...>"
      const re = /\/([^\s/<>()\[\]]+)\s+[-\d.]+\s+Tf|\((?:[^()\\]|\\.)*\)|<[0-9A-Fa-f\s]{2,}>/g;
      let m, fim = 0;
      while ((m = re.exec(s))) {
        const x = m[0];
        // dentro de um mesmo [...] TJ só há números de kerning entre as strings: junta sem espaço
        const colado = out.length && /^[\s\d.\-]*$/.test(s.slice(fim, m.index));
        fim = m.index + x.length;
        if (m[1] !== undefined) {
          mapa = null;
          try { const r = fontes && fontes.get(N(m[1])); if (r) mapa = cmapDe(r); } catch (e) {}
          continue;
        }
        const bin = x[0] === '(' ? x.slice(1, -1).replace(/\\([0-7]{1,3}|.)/g, (_, c) =>
          /^[0-7]+$/.test(c) ? String.fromCharCode(parseInt(c, 8)) : (ESC[c] !== undefined ? ESC[c] : c)) : hex2bin(x.slice(1, -1));
        if (mapa) {
          let o = '';
          for (let i = 0; i + 1 < bin.length; i += 2) o += mapa.get((bin.charCodeAt(i) << 8) | bin.charCodeAt(i + 1)) || '';
          if (colado) out[out.length - 1] += o; else out.push(o);
        } else if (colado) out[out.length - 1] += bin; else out.push(bin);
      }
      if (out.length) {
        let txt = out.join(' ');
        // gerador que posiciona letra por letra ("A n a   C a r o l i n a"): junta as letras
        const tok = txt.split(' ');
        if (tok.length > 40 && tok.filter((w) => w.length === 1).length > tok.length * 0.6) {
          txt = txt.replace(/(^|\s)((?:\S )+\S)(?=\s|$)/g, (_, p, seq) => p + seq.replace(/ /g, ''));
        }
        partes.push(txt);
      }
    };
    const conteudo = (c, res) => {
      c = look(c);
      if (c instanceof L.PDFArray) { for (let i = 0; i < c.size(); i++) ler(look(c.get(i)), res); }
      else ler(c, res);
    };
    // Etiqueta do WMS que embrulha a original como Form XObject: lê os forms também
    // (até 2 níveis, no máx. 12 forms; imagens são ignoradas sem decodificar).
    let forms = 0;
    const visto = new Set();
    const xobjs = (res, prof) => {
      try {
        res = look(res);
        if (!res || prof > 2 || forms >= 12) return;
        const xo = res.lookup && res.lookup(N('XObject'));
        if (!xo || !xo.entries) return;
        for (const [, ref] of xo.entries()) {
          if (forms >= 12) return;
          const k = ref instanceof L.PDFRef ? ref.toString() : null;
          if (k && visto.has(k)) continue;
          if (k) visto.add(k);
          const st = look(ref);
          if (!st || !st.dict) continue;
          const sub = st.dict.get(N('Subtype'));
          if (!sub || sub.toString() !== '/Form') continue;
          forms++;
          const r2 = st.dict.get(N('Resources')) || res;
          ler(st, r2);
          xobjs(r2, prof + 1);
        }
      } catch (e) {}
    };
    let res = null;
    try { res = page.node.Resources(); } catch (e) {}
    try { conteudo(page.node.Contents(), res); } catch (e) {}
    try { xobjs(res, 0); } catch (e) {}
    return partes.join(' ');
  }

  // ── calendário ─────────────────────────────────────────────────────────────
  const dia0 = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const soma = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const util = (d, sabado) => { const w = d.getDay(); return w !== 0 && (w !== 6 || sabado); };
  const proxUtil = (d, sabado) => { let x = soma(d, 1); while (!util(x, sabado)) x = soma(x, 1); return x; };

  function comCorte(agora, horaCorte, sabado) {
    const hoje = dia0(agora);
    if (!util(hoje, sabado)) return proxUtil(hoje, sabado);
    return agora.getHours() < horaCorte ? hoje : proxUtil(hoje, sabado);
  }
  // TikTok/Kwai: seg->qua, ter->qui, qua->sex, qui->seg, sex/sáb/dom->ter
  const TIKTOK = { 1: 2, 2: 2, 3: 2, 4: 4, 5: 4, 6: 3, 0: 2 };
  const tiktok = (venda) => soma(dia0(venda), TIKTOK[venda.getDay()]);

  function anoProvavel(mes, dia, agora) {
    let d = new Date(agora.getFullYear(), mes, dia);
    if (d - agora > 180 * 864e5) d = new Date(agora.getFullYear() - 1, mes, dia);
    if (agora - d > 180 * 864e5) d = new Date(agora.getFullYear() + 1, mes, dia);
    return d;
  }

  // ── canal pelo rodapé do WMS ──────────────────────────────────────────────
  // CNPJ da transportadora no rodapé → tipo, para quando o WMS corta o nome: "MERCADO LIVRE (..."
  const CNPJ_TIPO = {
    '34.028.316/5710-11': 'MKT',   // Mercado Livre
    '42.584.754/0002-67': 'MKT',   // J&T marketplace
    '42.584.754/0001-86': 'ECOM',  // J&T e-commerce
    '47.173.294/0008-93': 'MKT',   // iMile marketplace
    '47.173.294/0002-06': 'ECOM',  // iMile e-commerce
    '35.635.824/0001-12': 'MKT',   // Shopee
    '15.436.940/0001-03': 'MKT',   // Amazon
  };
  const RE_MARKETPLACE = /Despachar:|Envio previsto|Mercado\s*Livre|Mercado\s*Envios|Shopee|Amazon|Magalu|Magazine\s*Luiza|TikTok|Shein|Kwai/i;

  /** {canal, tipo} — canal decide a regra de corte; tipo (MKT/ECOM) decide a cor da faixa. */
  function identificar(t) {
    const m = t.match(/Transportadora:\s*([^·|\n(]{2,60}?)\s*\((MKT|ECOM|KWAI|FULL|\.\.\.?|…)\)?\s*·?\s*(\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2})?/i);
    if (m) {
      const nome = m[1].toUpperCase();
      let tipo = m[2].toUpperCase();
      if (tipo === 'FULL') return { canal: null, tipo: null };
      if (!/^(MKT|ECOM|KWAI)$/.test(tipo)) {               // nome cortado pelo WMS
        tipo = (m[3] && CNPJ_TIPO[m[3]]) || (/MERCADO|SHOPEE|AMAZON|MAGALU|SHEIN/.test(nome) ? 'MKT' : null);
      }
      if (tipo === 'KWAI') return { canal: 'tiktok', tipo: 'MKT' };
      if (/J3\s*FLEX/.test(nome)) return { canal: 'j3flex', tipo: 'ECOM' };
      if (tipo === 'ECOM') return { canal: 'ecom', tipo };
      if (/MERCADO|SHOPEE/.test(nome)) return { canal: 'ml_shopee', tipo: 'MKT' };
      if (/AMAZON|MAGALU|SHEIN/.test(nome)) return { canal: 'corte14', tipo: 'MKT' };
      if (/J&T|IMILE|TIKTOK/.test(nome)) return { canal: 'tiktok', tipo: 'MKT' };
      return { canal: null, tipo };
    }
    // Sem rodapé do WMS (etiqueta que o cliente sobe pronta): marketplace se tiver marca de
    // marketplace; senão, com texto legível, é e-commerce (Mandaê, FM, J&T do site...).
    if (RE_MARKETPLACE.test(t)) return { canal: null, tipo: 'MKT' };
    if (/DANFE|DOCUMENTO\s+AUXILIAR|NOTA\s+FISCAL\s+ELETR/i.test(t)) return { canal: null, tipo: null };  // nota, não etiqueta
    if (t.replace(/\s+/g, '').length >= 60) return { canal: 'ecom', tipo: 'ECOM' };
    return { canal: null, tipo: null };
  }
  const canal = (t) => identificar(t).canal;

  function dataEscrita(t, agora, c) {
    let m = t.match(/Despachar:\s*\S+\s+(\d{1,2})\s*\/\s*([a-zç]{3})/i);
    if (m && MESES[m[2].toLowerCase()] != null) return anoProvavel(MESES[m[2].toLowerCase()], +m[1], agora);
    m = t.match(/(?:Envio previsto|Data de envio)\s*:?\s*(\d{1,2})\/(\d{1,2})/i);
    if (m) return anoProvavel(+m[2] - 1, +m[1], agora);
    // Shopee: o rótulo e a data às vezes saem em blocos separados no PDF; pega a
    // primeira dd/mm/aaaa nos 400 caracteres seguintes que não seja emissão da NF.
    const k = t.search(/Envio previsto/i);
    if (k >= 0) {
      const re = /(Emiss\S*\s*:?\s*)?(\d{1,2})\/(\d{1,2})\/20\d{2}/g;
      re.lastIndex = k;
      let x;
      while ((x = re.exec(t)) && x.index - k < 400) {
        if (!x[1]) return anoProvavel(+x[3] - 1, +x[2], agora);
      }
    }
    if (c === 'tiktok') {
      m = t.match(/\b(20\d{2})-(\d{2})-(\d{2})\s*\d{2}:\d{2}/);
      if (m) return tiktok(new Date(+m[1], +m[2] - 1, +m[3]));
    }
    return null;
  }

  /** {data, prioritario, texto} ou null. Nunca lança. */
  function calcular(page, agora) {
    try {
      agora = agora || new Date();
      const t = textoDaPagina(page);
      if (!t) return null;
      const id = identificar(t);
      const c = id.canal;
      let data = dataEscrita(t, agora, c);
      if (!data) {
        if (c === 'ml_shopee') data = comCorte(agora, 16, true);
        else if (c === 'corte14') data = comCorte(agora, 14, false);
        else if (c === 'j3flex') data = comCorte(agora, 11, false);
        else if (c === 'tiktok') data = tiktok(agora);
        else if (c === 'ecom') data = proxUtil(dia0(agora), false);
      }
      if (!data) return null;
      const p2 = (n) => String(n).padStart(2, '0');
      const rot = DIAS[data.getDay()] + ' ' + p2(data.getDate()) + '/' + p2(data.getMonth() + 1);
      // MKT (e KWAI) = faixa preta; ECOM = zebrado claro escrito ECOM
      const tipo = id.tipo;
      const prioritario = tipo === 'MKT';   // PRIORITÁRIO é só de marketplace (Rafael, 07/12)
      // A DPE vem SEMPRE primeiro, colada na esquerda: é o dado que o operador lê antes de tudo.
      const texto = 'DPE: ' + rot + (prioritario ? '  ·  PRIORITÁRIO' : '') + (tipo === 'ECOM' ? '  ·  ECOM' : '');
      return { data, prioritario, canal: c, tipo, texto };
    } catch (e) { return null; }
  }

  /** BARRA ÚNICA DO TOPO (v16.37.3): a barra ocupa a largura toda; o texto fica à
   *  esquerda e o logo da Enviagora DENTRO dela, à direita, em contraste (branco na barra
   *  preta). info pode ser null: aí sai só o logo, preto, centralizado.
   *  MKT: barra preta, texto e logo brancos. ECOM: zebrado cinza-claro, texto e logo pretos
   *  sobre respiro branco. Sem tipo: só contorno. Devolve true se desenhou. Nunca lança. */
  // Logo "compacto": a seta (caminhos 0 e 1) fica mais perto do ENVIAGORA do que no SVG
  // oficial — o vão de 86 unidades vira 30 — para o logo ficar maior na mesma largura.
  const LOGO_APROX = 56;
  function medidasLogo(LG, hLogo) {
    const esc = hLogo / LG.VB_H;
    return { esc, w: (LG.VB_W - LOGO_APROX) * esc };
  }
  function desenharLogo(page, LG, x, yCentro, hLogo, cor) {
    const { esc } = medidasLogo(LG, hLogo);
    const topo = yCentro + hLogo / 2;
    for (let i = 0; i < LG.PATHS.length; i++) {
      const dx = i <= 1 ? 0 : -LOGO_APROX * esc;
      page.drawSvgPath(LG.PATHS[i], { x: x + dx, y: topo, scale: esc, color: cor, borderWidth: 0 });
    }
  }

  function desenharBarra(page, fontBold, info, W, margem, yBase, altura, comLogo) {
    try {
      const L = raiz.PDFLib;
      const preto = L.rgb(0, 0, 0), branco = L.rgb(1, 1, 1), cinza = L.rgb(0.78, 0.78, 0.78);
      const h = altura, x = margem, w = W - margem * 2;
      const LG = comLogo !== false ? raiz.EnviagoraLogo : null;
      if (!info) {
        if (!LG) return false;
        const hL = h * 0.62, m = medidasLogo(LG, hL);
        desenharLogo(page, LG, x + (w - m.w) / 2, yBase + h / 2, hL, preto);
        return true;
      }
      const escuro = info.tipo === 'MKT', zebra = info.tipo === 'ECOM';
      if (escuro) page.drawRectangle({ x, y: yBase, width: w, height: h, color: preto });
      else if (zebra) {
        const passo = 5;
        for (let c = -h; c < w; c += passo) {
          const a = Math.max(0, c), b = Math.min(w, c + h);
          if (b <= a) continue;
          page.drawLine({ start: { x: x + a, y: yBase + (a - c) }, end: { x: x + b, y: yBase + (b - c) },
            thickness: 1.1, color: cinza });
        }
        page.drawRectangle({ x, y: yBase, width: w, height: h, borderColor: preto, borderWidth: 0.8 });
      } else page.drawRectangle({ x, y: yBase, width: w, height: h, borderColor: preto, borderWidth: 1.2 });

      const corFrente = escuro ? branco : preto;
      // logo dentro da barra, à direita
      let wLogo = 0, hL = h * 0.5;
      if (LG) wLogo = medidasLogo(LG, hL).w;
      const pad = 5;
      const xLogo = x + w - pad - wLogo;
      const wTexto = wLogo ? (xLogo - pad) - (x + pad) : w - pad * 2;
      let size = h * 0.6;
      while (size > 5 && fontBold.widthOfTextAtSize(info.texto, size) > wTexto - (zebra ? 8 : 0)) size -= 0.5;
      const tw = fontBold.widthOfTextAtSize(info.texto, size);
      const tx = x + pad + (zebra ? 4 : 0), ty = yBase + (h - size * 0.72) / 2;
      if (zebra) {
        page.drawRectangle({ x: tx - 4, y: yBase + 1.2, width: tw + 8, height: h - 2.4, color: branco });
        if (wLogo) page.drawRectangle({ x: xLogo - 3, y: yBase + 1.2, width: wLogo + 6, height: h - 2.4, color: branco });
      }
      page.drawText(info.texto, { x: tx, y: ty, size, font: fontBold, color: corFrente });
      if (wLogo) { try { desenharLogo(page, LG, xLogo, yBase + h / 2, hL, corFrente); } catch (e) {} }
      return true;
    } catch (e) { return false; }
  }
  // compatibilidade: a faixa sozinha (sem logo), como na primeira versão
  const desenharFaixa = (page, fontBold, info, W, margem, yBase, altura) =>
    desenharBarra(page, fontBold, info, W, margem, yBase, altura, false);

  raiz.EnviagoraDPE = { calcular, desenharFaixa, desenharBarra, textoDaPagina, _canal: canal, _dataEscrita: dataEscrita,
    _comCorte: comCorte, _tiktok: tiktok, _proxUtil: proxUtil };
})(typeof self !== 'undefined' ? self : globalThis);
