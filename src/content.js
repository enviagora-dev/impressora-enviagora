// content.js v16.27 — PONTE.
// Dois papéis:
//  1) No documento PDF (blob) do iframe: tenta o caminho clássico da v16.15 (fetch + ajuste).
//     Se o site já revogou o blob ("Failed to fetch"), tudo bem: quem salva é o hook, que
//     capturou os bytes na CRIAÇÃO do blob.
//  2) Na página do WMS: recebe do hook os bytes do PDF e manda ajustar pelo background.
//     O motor (que precisa de canvas) é injetado pelo background como content script —
//     não usamos mais iframe, porque o Stokki bloqueia iframe da extensão.
(function () {
  // v16.37.8: so roda nos sites da Enviagora (WMS Stokki, cockpit), da Amazon (inclusive o S3 das etiquetas) e em
  // arquivos locais. Antes rodava em TODO site e travava paginas como o claude.ai no Chrome do
  // escritorio. Iframes de PDF (blob:/about:blank) herdam a origem do WMS e continuam cobertos.
  const SITES_DA_OPERACAO = /enviagora|stokki|amazon/i;
  function sitePermitido() {
    try {
      if (location.protocol === 'file:') return true;
      if (SITES_DA_OPERACAO.test(location.hostname) || SITES_DA_OPERACAO.test(location.origin || '')) return true;
      const anc = location.ancestorOrigins;
      if (anc) for (let i = 0; i < anc.length; i++) if (SITES_DA_OPERACAO.test(anc[i])) return true;
      return false;
    } catch (e) { return true; }
  }
  if (!sitePermitido()) return;
  if (window.__zebraPonte) return;
  window.__zebraPonte = true;

  const url = window.location.href;
  const isBlobPdf = url.startsWith('blob:');

  // Nome do operador logado no WMS. O Stokki mudou o menu do usuario em dez/2026
  // (antes: span.d-none.d-md-inline.ml-2); mantemos os dois para nao quebrar de novo.
  const SELETORES_OPERADOR = [
    '.stk-usermenu__name',
    '.stk-usermenu__account',
    'span.d-none.d-md-inline.ml-2'
  ];
  function nomeNoDoc(doc) {
    for (const sel of SELETORES_OPERADOR) {
      const el = doc.querySelector(sel);
      const t = el && el.textContent.trim();
      if (t) return t;
    }
    return null;
  }

  function operadorAtual() {
    try {
      const doc = (window.top && window.top.document) || document;
      const n = nomeNoDoc(doc);
      if (n) return n;
    } catch (e) {}
    try { return nomeNoDoc(document); } catch (e) {}
    return null;
  }

  async function ajustar(b64) {
    try {
      const r = await chrome.runtime.sendMessage({
        action: 'cropPdf', base64: b64, operatorName: operadorAtual()
      });
      return (r && r.croppedBase64) || null;
    } catch (e) {
      console.warn('[Enviagora] background não respondeu:', e.message);
      return null;
    }
  }

  // ── 1) documento PDF blob ────────────────────────────────────────────────
  if (isBlobPdf) {
    if (url.startsWith('blob:null')) return;   // origem opaca: só o hook alcança
    (async () => {
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error('fetch ' + res.status);
        const u8 = new Uint8Array(await res.arrayBuffer());
        let bin = ''; const C = 8192;
        for (let i = 0; i < u8.length; i += C) bin += String.fromCharCode(...u8.subarray(i, i + C));

        const saida = await ajustar(btoa(bin));
        if (!saida) return;
        const b = atob(saida);
        const bytes = new Uint8Array(b.length);
        for (let i = 0; i < b.length; i++) bytes[i] = b.charCodeAt(i);
        console.log('[Enviagora] PDF ajustado — substituindo no mesmo iframe.');
        window.location.replace(URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })));
      } catch (e) {
        // esperado quando o site revoga o blob: o hook já cuidou disso
        console.log('[Enviagora] blob não pôde ser lido aqui (' + e.message + ') — o hook cuida.');
      }
    })();
    return;
  }

  // ── 2b) v16.32: tarja visível quando alguém desliga a extensão ───────────
  // A dor real da operação: a extensão era desligada, ninguém percebia, e as etiquetas
  // seguiam saindo erradas por horas. Agora a própria página denuncia.
  // v16.34: são DOIS motivos possíveis para a etiqueta sair sem ajuste, e o operador
  // precisa saber qual é. Desligada na máquina é problema local (alguém mexeu no popup);
  // kill switch é decisão central e temporária. Cores diferentes de propósito: vermelho
  // pede ação de quem está na máquina, âmbar avisa que a matriz já sabe.
  const ID_TARJA = '__enviagora_tarja';
  const MOTIVOS = {
    desligada: {
      cor: '#b91c1c',
      texto: 'IMPRESSORA ENVIAGORA DESLIGADA — as etiquetas estão saindo sem ajuste.'
    },
    killswitch: {
      cor: '#b45309',
      texto: 'IMPRESSORA ENVIAGORA PAUSADA PELA CENTRAL — as etiquetas estão saindo sem ajuste, ' +
             'como vinham antes da extensão. Não precisa mexer em nada nesta máquina.'
    }
  };

  // v16.37.5: a tarja tem botao de fechar. Antes ela so saia religando a extensao — e
  // havia um caso em que nem isso adiantava (ver "contexto morto" abaixo), entao ela ficava
  // travada em cima do WMS. Fechar vale para ESTA aba e para ESTE motivo: se o motivo mudar
  // (desligada -> pausada) ou a pagina recarregar ainda desligada, ela volta.
  let dispensada = null;
  let vigiaContexto = null;

  // Contexto morto: quando a extensao se atualiza, o content.js que ja estava nesta aba
  // perde a ligacao com ela (chrome.runtime.id some) e nunca mais ouve o storage. A tarja
  // que ele pintou ficava para sempre, mesmo com a extensao nova ligada. Agora, se a
  // ligacao cair, a tarja sai: quem decide se ela volta e o content.js novo, no proximo F5.
  function contextoVivo() {
    try { return Boolean(chrome.runtime && chrome.runtime.id); } catch (e) { return false; }
  }

  function pintarTarja(motivo) {
    const velha = document.getElementById(ID_TARJA);
    if (!motivo) dispensada = null;
    if (!motivo || motivo === dispensada || !contextoVivo()) {
      if (velha) velha.remove();
      return;
    }
    if (!document.body) return;
    if (velha) velha.remove();

    const m = MOTIVOS[motivo];
    const t = document.createElement('div');
    t.id = ID_TARJA;
    // v16.37.7: no canto inferior direito, e nao mais como faixa no topo. A faixa cobria o
    // topo de qualquer site (o WMS e o resto); no canto ela continua vermelha e visivel,
    // mas nao tampa menu, busca nem botao de ninguem.
    t.style.cssText = [
      'position:fixed', 'right:12px', 'bottom:12px', 'z-index:2147483647',
      'max-width:320px', 'border-radius:8px',
      'background:' + m.cor, 'color:#fff', 'font:700 12px/1.35 Arial,Helvetica,sans-serif',
      'padding:8px 26px 8px 12px', 'text-align:left', 'letter-spacing:.2px',
      'box-shadow:0 4px 14px rgba(0,0,0,.35)', 'pointer-events:none'
    ].join(';');
    t.appendChild(document.createTextNode(m.texto));

    const fechar = document.createElement('button');
    fechar.type = 'button';
    fechar.textContent = '\u00d7';
    fechar.title = 'Fechar este aviso';
    fechar.setAttribute('aria-label', 'Fechar este aviso');
    // Discreto de proposito (pedido da operacao): o aviso tem que continuar chamando
    // atencao, e o X nao pode convidar o operador a fechar e seguir com a extensao
    // desligada. Ele existe para quem sabe que esta ali; so fica nitido sob o mouse.
    fechar.style.cssText = [
      'position:absolute', 'right:3px', 'top:3px',
      'width:18px', 'height:18px', 'border:0', 'border-radius:3px', 'cursor:pointer',
      'background:transparent', 'color:#fff', 'opacity:.3', 'font:400 13px/18px Arial,sans-serif',
      'padding:0', 'margin:0', 'pointer-events:auto'
    ].join(';');
    fechar.addEventListener('mouseenter', () => { fechar.style.opacity = '1'; });
    fechar.addEventListener('mouseleave', () => { fechar.style.opacity = '.3'; });
    fechar.addEventListener('click', (ev) => {
      ev.preventDefault(); ev.stopPropagation();
      dispensada = motivo;
      t.remove();
    });
    t.appendChild(fechar);
    document.body.appendChild(t);

    if (!vigiaContexto) {
      vigiaContexto = setInterval(() => {
        if (contextoVivo() && document.getElementById(ID_TARJA)) return;
        if (!contextoVivo()) { const x = document.getElementById(ID_TARJA); if (x) x.remove(); }
        clearInterval(vigiaContexto); vigiaContexto = null;
      }, 3000);
    }
  }

  if (window.top === window) {
    const olhar = () => {
      try {
        chrome.storage.sync.get({ enabled: true }, (sync) => {
          if (sync && sync.enabled === false) return pintarTarja('desligada');
          chrome.storage.local.get({ configRemoto: null }, (loc) => {
            const kill = Boolean(loc && loc.configRemoto && loc.configRemoto.killSwitch);
            pintarTarja(kill ? 'killswitch' : null);
          });
        });
      } catch (e) {}
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', olhar, { once: true });
    } else { olhar(); }
    try {
      chrome.storage.onChanged.addListener((m, area) => {
        if ((area === 'sync' && m.enabled) || (area === 'local' && m.configRemoto)) olhar();
      });
    } catch (e) {}
  }

  // ── 2) página do WMS: memoriza o operador e atende o hook ────────────────
  // O menu do usuario e montado depois do carregamento: tenta ate achar o nome
  // e torna a gravar se trocar o operador logado.
  (function memorizarOperador() {
    let ultimo = null, tentativas = 0;
    function tentar() {
      try {
        const nome = nomeNoDoc(document);
        if (nome && nome !== ultimo) {
          ultimo = nome;
          chrome.runtime.sendMessage({ action: 'saveOperator', operatorName: nome });
        }
      } catch (e) {}
    }
    tentar();
    const t = setInterval(() => { tentar(); if (++tentativas >= 20) clearInterval(t); }, 1500);
  })();

  // Ponte da caixa-preta: o hook.js roda no MUNDO MAIN e nao alcanca chrome.storage.
  // Ele manda os eventos por postMessage e nos repassamos ao background, que grava.
  window.addEventListener('message', (ev) => {
    const d = ev.data;
    if (!d || d.__enviagora !== 'log' || ev.source !== window) return;
    try { chrome.runtime.sendMessage({ action: 'log', tipo: d.tipo, dados: d.dados }); } catch (e) {}
  });

  window.addEventListener('message', async (ev) => {
    const d = ev.data;
    if (!d || d.__enviagora !== 'processar' || ev.source !== window) return;
    const saida = await ajustar(d.b64);
    window.postMessage({ __enviagora: 'pronto', token: d.token, url: d.url, b64: saida }, '*');
  });

  // ── 3) entrega ao hook o que ele não consegue ler sozinho ────────────────
  // O hook.js roda no MUNDO MAIN e não enxerga chrome.storage. Ele precisa do
  // printSettleMs — a pausa entre o PDF carregar e o print() ser chamado, que é o que
  // evita o "Falha ao imprimir" do Chrome. Mandamos no começo e a cada mudança de
  // configuração, para um ajuste remoto valer sem recarregar a página.
  function avisarHook() {
    try {
      chrome.storage.local.get({ configRemoto: null, filaLocal: true }, (loc) => {
        chrome.storage.sync.get(null, (sync) => {
          const remoto = (loc && loc.configRemoto && loc.configRemoto.campos) || {};
          const escolher = (campo, padrao) =>
            (sync && sync[campo] !== undefined) ? sync[campo]
            : (remoto[campo] !== undefined) ? remoto[campo]
            : padrao;   // mesmos padrões embutidos de config-padrao.js
          window.postMessage({
            __enviagora: 'config',
            printSettleMs: Number(escolher('printSettleMs', 400)),
            afterprintSintetico: escolher('afterprintSintetico', true) !== false,
            bloquearPrintDaTela: escolher('bloquearPrintDaTela', true) !== false,
            bloquearEcoDePrint: escolher('bloquearEcoDePrint', true) !== false,
            // v16.37.12: fila por pedido LIGADA. Chave nova (filaPorPedidoV2) para a v16.37.10,
            // que tem o bug do eco e le 'filaPorPedido', continuar desligada. Desliga em todas:
            // filaPorPedidoV2=false no arquivo central. Desliga so nesta estacao: botao do popup.
            filaPorPedido: remoto.filaPorPedidoV2 !== false && !(loc && loc.filaLocal === false)
          }, '*');
        });
      });
    } catch (e) {}
  }
  avisarHook();
  try {
    chrome.storage.onChanged.addListener((m, area) => {
      const tocou = ['printSettleMs', 'afterprintSintetico', 'bloquearPrintDaTela', 'bloquearEcoDePrint'];
      if ((area === 'local' && (m.configRemoto || m.filaLocal)) ||
          (area === 'sync' && tocou.some((k) => m[k]))) avisarHook();
    });
  } catch (e) {}
})();
