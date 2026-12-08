/* LOGO DA ENVIAGORA NO CABECALHO DA ETIQUETA (v16.37.3)
 *
 * O logo vai como DESENHO VETORIAL (caminhos do SVG oficial, menu/assets), nao como
 * imagem: nada de decodificar PNG por etiqueta, sai nitido em qualquer DPI da termica e
 * custa menos de 1 ms. Sempre em PRETO — o verde neon da marca vira pontilhado na
 * termica.
 *
 * NAO PODE DERRUBAR A IMPRESSAO: desenharCabecalho() devolve false em qualquer erro e
 * quem chama escreve o texto antigo. E o recurso desliga pelo config remoto
 * (headerLogo:false), sem publicar versao.
 */
(function (raiz) {
  const VB_W = 768, VB_H = 79.422;
  const PATHS = ["M79.6,44.6L63.2,31.2L63.2,79.4L79.6,79.4L79.6,44.6", "M63.2,0L0,0.5L0,16.6L56.7,16.1L0,67.9L0,79.4L11.4,79.4L79.6,15.8", "M427.8,58.8L435.8,50.7L435.8,58.8L427.8,58.8", "M452.3,58.8L435.8,58.8L435.8,50.7L452.3,50.7L452.3,58.8", "M507.8,50.2L515.8,42.2L515.8,50.2L507.8,50.2", "M536.5,50.2L515.8,50.2L515.8,42.2L536.5,42.2L536.5,50.2", "M294,17.3L294,71.9L285.7,71.9L243,28.8L243,71.9L234,71.9L234,17.3L244,17.3L284.8,58.7L284.8,17.3L294,17.3", "M314,17.3L337,62.3L360.1,17.3L370.3,17.3L342,71.9L332,71.9L303.6,17.3L314,17.3", "M380,17.3L389.4,17.3L389.4,71.9L380,71.9L380,17.3", "M447,50.7L433.7,25.5L420.4,50.7L416.1,58.7L409.2,71.9L399.1,71.9L428.6,17.3L438.9,17.3L468.4,71.9L458.2,71.9L451.2,58.7L447,50.7", "M545,44.6 C 545,26.6 557.9,15.6 578.9,15.6 C 599.9,15.6 612.8,26.6 612.8,44.6 C 612.8,62.6 599.9,73.5 578.9,73.5 C 557.9,73.5 545,62.6 545,44.6 M603.2,44.6 C 603.2,31.3 593.7,23.9 578.9,23.9 C 564.1,23.9 554.5,31.3 554.5,44.6 C 554.5,57.8 564,65.3 578.9,65.3 C 593.7,65.3 603.2,57.8 603.2,44.6", "M758.6,17.5L755.8,17.5L755.8,23L754.4,23L754.4,17.5L751.6,17.5L751.6,16.3L758.6,16.3L758.6,17.5 M768,16.3L768,23L766.7,23L766.7,18.2L763.8,21.9L763.7,21.9L760.9,18.2L760.9,23L759.6,23L759.6,16.3L761,16.3L763.8,20.1L766.6,16.3L768,16.3", "M166.6,63.7L220.9,63.7L220.9,71.9L166.6,71.9L166.6,63.7", "M166.6,39.9L213.1,39.9L213.1,48.2L166.6,48.2L166.6,39.9", "M166.6,17.3L220.1,17.3L220.1,25.5L166.6,25.5L166.6,17.3", "M166.6,25.5L175.8,35.1L175.8,25.5L166.6,25.5", "M621.7,25.5L631,35.1L631,25.5L621.7,25.5", "M175.8,71.9L166.6,71.9L166.6,44.6L175.8,44.6L175.8,71.9", "M717.1,58.8L725.2,50.7L725.2,58.8L717.1,58.8", "M741.7,58.8L725.2,58.8L725.2,50.7L741.7,50.7L741.7,58.8", "M736.4,50.7L723.1,25.5L709.7,50.7L705.5,58.7L698.6,71.9L688.4,71.9L718,17.3L728.3,17.3L757.8,71.9L747.6,71.9L740.5,58.7L736.4,50.7", "M527.4,42.3L527.4,50.3L527.5,50.3L527.5,56.6 C 523.5,62.8 515.7,65.3 506.1,65.3 C 490.4,65.3 480.8,58.3 480.8,44.6 C 480.8,30.8 490.3,23.8 505.6,23.8 C 514.7,23.8 521.1,26.4 525.9,31.8L532.4,25.3 C 526.8,20 518,15.6 505.6,15.6 C 484.2,15.6 471.3,26.6 471.3,44.6 C 471.3,62.6 484.2,73.5 505.7,73.5 C 520.7,73.5 531.5,67.7 536.5,59.6L536.5,42.3L527.4,42.3", "M664.9,51.6 C 674.4,49.9 680.9,44.1 680.9,34.7 C 680.9,23.4 671.6,17.3 658.9,17.3L621.7,17.3L621.7,25.5L658.2,25.5 C 666,25.5 671.4,28 671.4,34.7 C 671.4,41.5 666,44 658.2,44L621.7,44L621.7,71.9L631.1,71.9L631.1,52.1L654.1,52.1L671,71.9L682.6,71.9L664.9,51.6", "M631,25.5L621.7,25.5L621.7,44L631,44L631,25.5"];

  // Texto que fica antes do logo: o cabecalho sem a palavra ENVIAGORA no fim.
  function prefixo(texto) {
    return String(texto || '').trim().replace(/\s*ENVIAGORA\s*$/i, '').trim();
  }

  /* Desenha "PEDIDO PROCESSADO E EMBALADO POR [logo]" centralizado na linha do
   * cabecalho. Mesma altura de linha do texto antigo: a etiqueta NAO muda de tamanho.
   * yBase = linha de base do texto (o mesmo y que o drawText usava). */
  function desenharCabecalho(page, font, texto, size, W, margem, yBase) {
    try {
      const pre = prefixo(texto);
      const alturaLogo = size * 0.95;                 // um pouco acima das maiusculas; cabe na linha
      const esc = alturaLogo / VB_H;
      const larguraLogo = VB_W * esc;
      const gap = pre ? size * 0.45 : 0;
      const larguraTxt = pre ? font.widthOfTextAtSize(pre, size) : 0;
      const total = larguraTxt + gap + larguraLogo;
      if (total > W - margem * 2) return false;       // nao cabe: fica o texto antigo
      let x = (W - total) / 2;
      if (pre) { page.drawText(pre, { x, y: yBase, size, font }); x += larguraTxt + gap; }
      const preto = raiz.PDFLib.rgb(0, 0, 0);
      const topo = yBase + alturaLogo;                // drawSvgPath ancora no topo
      for (let i = 0; i < PATHS.length; i++) {
        page.drawSvgPath(PATHS[i], { x, y: topo, scale: esc, color: preto, borderWidth: 0 });
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  raiz.EnviagoraLogo = { desenharCabecalho, prefixo, PATHS, VB_W, VB_H };
})(typeof self !== 'undefined' ? self : globalThis);
