/* CONFIG REMOTO — validacao, precedencia e o contrato dos valores.
 *
 * O config remoto e um JSON baixado da internet que manda no comportamento de ~60
 * maquinas. Este arquivo e o que torna isso seguro: nada entra sem passar pelo ESQUEMA,
 * e a REGRA DE OURO — falhou, vale o embutido — e testada explicitamente.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { carregarExtensao, lerSrc, RAIZ } from './ajuda/carregar-extensao.mjs';

carregarExtensao();
const CFG = globalThis.EnviagoraConfig;

/* Tabela congelada da v16.33. A unificacao dos padroes NAO podia mudar nenhum valor —
   e este teste e a prova. Se voce mudar um padrao de proposito, mude aqui tambem e
   explique no commit por que a operacao aguenta. */
const PADRAO_v16_33 = {
  enabled: true,
  lockEnabled: true,
  printScaling: 'none',
  pickTrayByPdfSize: true,
  printSafeMarginMm: 0,
  outputWidthMm: 100,
  outputHeightMm: 150,
  marginMm: 2,
  safeScale: 100,
  centerContent: true,
  addTimestamp: true,
  timestampPosition: 'bottom',
  timestampText: 'DDI:',
  timestampFontSize: 9,
  addHeaderText: true,
  headerText: 'PEDIDO PROCESSADO E EMBALADO POR ENVIAGORA',
  headerFontSize: 8,
  headerLogo: true,
  faixaDpe: true,
  addOperatorName: true,
  operatorNameFontSize: 9,
  batchMode: false,
  correiosFit: true,
  correiosA4: true,
  alinharTopo: true,
  correiosScope: 'correios',
  correiosPadMm: 0.5,
  correiosMarginMm: 1,
  correiosFillFirst: true,
  interceptHttpPdfs: true,
  autoPrintStandalone: true,
  processUnknownPdfs: true,
  offsetXMm: 0,
  offsetYMm: 0
};

test('os padroes unificados batem campo a campo com a v16.33', () => {
  for (const [campo, valor] of Object.entries(PADRAO_v16_33)) {
    // Trocar um padrao de proposito e permitido; trocar sem registrar, nao. Quem esta em
    // MUDARAM_DEPOIS ja tem versao e motivo escritos, e e conferido pelo teste seguinte.
    if (campo in MUDARAM_DEPOIS) continue;
    assert.equal(CFG.PADRAO[campo], valor,
      campo + ' mudou de valor na unificacao — era ' + JSON.stringify(valor) +
      ', virou ' + JSON.stringify(CFG.PADRAO[campo]) +
      '. Se foi de proposito, declare em MUDARAM_DEPOIS com a versao e o motivo.');
  }
});

/* Campos que NASCERAM depois da v16.33. Cada um entra aqui com a versao e o motivo — a
   lista existe para que "apareceu um campo novo" seja sempre uma decisao registrada, e
   nunca um efeito colateral que ninguem notou. */
const NOVOS_DEPOIS_DA_v16_33 = {
  // v16.37.3 — ajuste local travado: as estacoes seguem so o padrao da empresa. Freio
  // remoto para voltar ao comportamento antigo sem publicar versao.
  permitirAjusteLocal: false,

  // v16.35.1 — pausa entre o PDF carregar e o print() ser chamado. Sem ela o Chrome as
  // vezes abre o dialogo e devolve "Falha ao imprimir - ocorreu um erro durante a
  // impressao". Ver o comentario "ASSENTAMENTO" em hook.js.
  printSettleMs: 400,

  // v16.35.3 — a operacao viu sair uma folha inteira PRETA junto com a etiqueta: era a
  // TELA do WMS sendo impressa, disparada pelo nosso proprio afterprint sintetico.
  // Os dois sao interruptores de diagnostico: dao para isolar a causa em producao, em
  // 1 hora, sem publicar versao. Ver o comentario longo em hook.js.
  afterprintSintetico: true,
  bloquearPrintDaTela: true,

  // v16.36.1 — o diagnostico de producao mostrou um segundo print() chegando 15 ms depois
  // do primeiro, sem ajuste, caindo em cima do preview aberto. Este bloqueia esse eco.
  bloquearEcoDePrint: true,

  // v16.37.10 — chave de desligar da fila por pedido (cada pedido imprime a propria etiqueta).
  filaPorPedido: false,
  filaPorPedidoV2: true,

  // v16.36.5 — o diagnostico mostrou TRES cropPdf por etiqueta: duas vezes o original
  // (hook.js e content.js pedem por caminhos diferentes) e uma vez a nossa propria saida.
  // As repeticoes rodavam o motor junto com a abertura da previa de impressao. Estes dois
  // cortam o trabalho repetido e sao desligaveis pelo config remoto.
  pularJaAjustado: true,
  deduplicarCrop: true,

  // v16.36.7 — o palpite "A4 retrato de 1 pagina = Shopee" passa a ser conferido pelo
  // motor antes de virar recorte. Duas etiquetas dos Correios sairam pequenas por causa
  // dele: 64 mm e 61 mm de largura numa etiqueta de 100 mm.
  conferirA4NoMotor: true
};

/* Campos que EXISTIAM na v16.33 e cujo PADRAO mudou depois. Ficam separados dos campos
   novos porque o risco e outro: campo novo ninguem sentia falta; padrao trocado muda o
   comportamento de 60 maquinas de uma vez. Cada linha precisa de versao e motivo. */
const MUDARAM_DEPOIS = {
  // v16.36.8 — desligado a pedido da operacao. Ligado, TODA etiqueta que chega ao motor
  // paga a renderizacao da pagina e a varredura de pixels (0,4 a 1 s no diagnostico de
  // producao), e nao so as dos Correios. A operacao passou a resolver os Correios por
  // fora e esse tempo deixou de se pagar. O recurso continua inteiro: liga no item 5 do
  // popup, maquina a maquina, ou no config remoto para todas.
  correiosFit: false
};

test('os padroes trocados depois da v16.33 estao declarados', () => {
  for (const [campo, valor] of Object.entries(MUDARAM_DEPOIS)) {
    assert.equal(CFG.PADRAO[campo], valor,
      campo + ' deveria ser ' + JSON.stringify(valor) + ' e e ' + JSON.stringify(CFG.PADRAO[campo]) +
      '. Se a mudanca e de proposito, atualize MUDARAM_DEPOIS com a versao e o motivo.');
  }
});

test('nao sobrou nenhum campo a mais nem a menos', () => {
  const atuais = Object.keys(CFG.PADRAO).filter((k) => k !== 'settingsSchemaVersion').sort();
  const esperados = [...Object.keys(PADRAO_v16_33), ...Object.keys(NOVOS_DEPOIS_DA_v16_33)].sort();
  assert.deepEqual(atuais, esperados,
    'campo novo ou removido sem registro. Se for de proposito, declare em ' +
    'NOVOS_DEPOIS_DA_v16_33 com a versao e o motivo.');
});

test('os campos novos tem o valor declarado', () => {
  for (const [campo, valor] of Object.entries(NOVOS_DEPOIS_DA_v16_33)) {
    assert.equal(CFG.PADRAO[campo], valor,
      campo + ' mudou de padrao — era ' + JSON.stringify(valor) +
      ', virou ' + JSON.stringify(CFG.PADRAO[campo]));
  }
});

test('as tres configuracoes mortas nao voltaram', () => {
  // autoPrint, debugBorder e corrigirCodigoBarras existiam no storage e no popup, mas
  // nenhum codigo lia o valor de nenhum dos tres. Sairam na v16.34.
  for (const morta of ['autoPrint', 'debugBorder', 'corrigirCodigoBarras']) {
    assert.equal(CFG.PADRAO[morta], undefined, morta + ' voltou ao PADRAO');
    assert.equal(CFG.ESQUEMA[morta], undefined, morta + ' voltou ao ESQUEMA');
  }
});

test('todo campo do PADRAO tem entrada no ESQUEMA, e vice-versa', () => {
  assert.deepEqual(Object.keys(CFG.PADRAO).sort(), Object.keys(CFG.ESQUEMA).sort());
});

test('o proprio PADRAO passa na validacao que ele define', () => {
  for (const campo of CFG.CAMPOS) {
    const r = CFG.validarCampo(campo, CFG.PADRAO[campo]);
    assert.ok(r.ok, campo + ' = ' + JSON.stringify(CFG.PADRAO[campo]) + ' e recusado pelo proprio esquema: ' + r.motivo);
  }
});

test('enabled e lockEnabled NUNCA sao configuraveis remotamente', () => {
  // Um "enabled: false" vindo do servidor seria uma porta dos fundos na trava por senha.
  // A parada de emergencia central e o killSwitch, que e outra coisa.
  assert.equal(CFG.ESQUEMA.enabled.remoto, false);
  assert.equal(CFG.ESQUEMA.lockEnabled.remoto, false);

  const v = CFG.validarRemoto({ configVersion: 9, enabled: false, lockEnabled: false });
  assert.equal(v.campos.enabled, undefined, 'o remoto conseguiu desligar a extensao');
  assert.equal(v.campos.lockEnabled, undefined, 'o remoto conseguiu desligar a trava');
});

test('correiosMarginMm tem teto de 3 mm e recusa acima disso', () => {
  // Acima de ~3 mm a etiqueta dos Correios ganha borda branca lateral e o leitor deles
  // nao bipa. E o bug da v16.32, agora com trava na entrada.
  assert.equal(CFG.ESQUEMA.correiosMarginMm.max, 3);
  assert.ok(CFG.validarCampo('correiosMarginMm', 1).ok);
  assert.ok(CFG.validarCampo('correiosMarginMm', 3).ok);
  assert.equal(CFG.validarCampo('correiosMarginMm', 5).ok, false);

  const v = CFG.validarRemoto({ settings: { correiosMarginMm: 8 } });
  assert.equal(v.campos.correiosMarginMm, undefined);
  assert.ok(v.erros.some((e) => e.includes('correiosMarginMm')));
});

test('campo invalido e descartado sozinho, sem derrubar os validos ao lado', () => {
  const v = CFG.validarRemoto({
    configVersion: 3,
    settings: {
      marginMm: 4,                 // valido
      safeScale: 999,              // fora da faixa
      headerText: 'NOVO TEXTO',    // valido
      timestampPosition: 'meio',   // enum invalido
      campoQueNaoExiste: 1         // ignorado em silencio
    }
  });
  assert.equal(v.campos.marginMm, 4);
  assert.equal(v.campos.headerText, 'NOVO TEXTO');
  assert.equal(v.campos.safeScale, undefined);
  assert.equal(v.campos.timestampPosition, undefined);
  assert.equal(v.campos.campoQueNaoExiste, undefined);
  assert.equal(v.erros.length, 2);
  assert.equal(v.aplicavel, true);
});

test('JSON quebrado nao aplica nada — vale o embutido', () => {
  for (const lixo of [null, undefined, 'texto', 42, []]) {
    const v = CFG.validarRemoto(lixo);
    assert.deepEqual(v.campos, {});
    assert.equal(v.killSwitch, false);
  }
  // e o efetivo com config vazio devolve exatamente o padrao embutido
  const s = CFG.efetivo({}, {});
  for (const campo of Object.keys(PADRAO_v16_33)) assert.equal(s[campo], CFG.PADRAO[campo]);
});

test('minSchemaVersion maior que a extensao ignora o config inteiro', () => {
  const v = CFG.validarRemoto({
    minSchemaVersion: CFG.SCHEMA_VERSION + 1,
    settings: { marginMm: 9 }
  });
  assert.equal(v.aplicavel, false);
  assert.deepEqual(v.campos, {});
});

test('killSwitch so liga com true booleano', () => {
  assert.equal(CFG.validarRemoto({ killSwitch: true }).killSwitch, true);
  for (const quase of ['true', 1, 'sim', {}, null, undefined]) {
    assert.equal(CFG.validarRemoto({ killSwitch: quase }).killSwitch, false,
      'killSwitch ligou com ' + JSON.stringify(quase) + ' — so pode ligar com true booleano');
  }
});

test('as faixas impedem, por aritmetica, que a margem coma a etiqueta inteira', () => {
  // Nao existe checagem cruzada "marginMm cabe em outputWidthMm" no validarRemoto porque
  // ela seria inalcancavel: a pior combinacao possivel dentro das faixas ainda sobra arte.
  // Este teste guarda essa aritmetica — se alguem alargar marginMm ou estreitar
  // outputWidthMm, ele quebra e avisa que agora a guarda cruzada passou a fazer falta.
  const piorMargem = CFG.ESQUEMA.marginMm.max;
  const menorLargura = CFG.ESQUEMA.outputWidthMm.min;
  assert.ok(piorMargem * 2 < menorLargura,
    'margem maxima (' + piorMargem + ' mm dos dois lados) nao cabe mais na etiqueta mais ' +
    'estreita permitida (' + menorLargura + ' mm) — agora o validarRemoto PRECISA de uma ' +
    'checagem cruzada, que foi removida de proposito por ser codigo morto');

  // e a margem fora da faixa continua sendo recusada normalmente
  const v = CFG.validarRemoto({ settings: { marginMm: 60 } });
  assert.equal(v.campos.marginMm, undefined);
  assert.ok(v.erros.some((e) => e.includes('marginMm') && e.includes('fora da faixa')));
});

test('texto com caractere que a Helvetica nao imprime e recusado', () => {
  // Se passasse, o pdf-lib LANCA na hora de desenhar e a etiqueta simplesmente nao sai.
  assert.equal(CFG.validarCampo('headerText', 'ENVIAGORA — EXPEDICAO \u{1F4E6}').ok, false);
  assert.ok(CFG.validarCampo('headerText', 'PEDIDO PROCESSADO POR ENVIAGORA').ok);
  assert.ok(CFG.validarCampo('headerText', 'EXPEDICAO CONFERIDA - ACAO RAPIDA').ok);
});

test('PRECEDENCIA v16.37.3: ajuste local travado — a maquina segue o padrao da empresa', () => {
  const remoto = { marginMm: 5, headerText: 'DA MATRIZ' };
  const delta = { marginMm: 7, printScaling: 'none', enabled: false };
  const s = CFG.efetivo(remoto, delta);
  assert.equal(s.marginMm, 5, 'ajuste do operador NAO pode ganhar da matriz');
  assert.equal(s.printScaling, CFG.PADRAO.printScaling);
  assert.equal(s.enabled, false, 'ligar/desligar continua local (protegido por senha)');
  assert.equal(s.headerText, 'DA MATRIZ');
  assert.equal(s.safeScale, 100, 'campo sem remoto segue o embutido');
});

test('PRECEDENCIA com permitirAjusteLocal (freio remoto): embutido < remoto < operador', () => {
  const remoto = { marginMm: 5, headerText: 'DA MATRIZ', permitirAjusteLocal: true };
  const s = CFG.efetivo(remoto, { marginMm: 7 });
  assert.equal(s.marginMm, 7, 'liberado pela matriz, o ajuste do operador volta a ganhar');
  assert.equal(s.headerText, 'DA MATRIZ');
});

test('delta corrompido no storage cai no padrao em vez de vazar', () => {
  const s = CFG.efetivo({ permitirAjusteLocal: true }, { safeScale: 9999, marginMm: NaN, outputWidthMm: 120 });
  assert.equal(s.safeScale, CFG.PADRAO.safeScale);
  assert.equal(s.marginMm, CFG.PADRAO.marginMm);
  assert.equal(s.outputWidthMm, 120, 'o valor bom no meio dos ruins tem que sobreviver');
});

test('config/defaults.json seria aceito pelas maquinas', () => {
  const bruto = JSON.parse(fs.readFileSync(path.join(RAIZ, 'config', 'defaults.json'), 'utf8'));
  const v = CFG.validarRemoto(bruto);

  assert.equal(v.aplicavel, true, 'o defaults.json publicado seria ignorado pelas maquinas');
  assert.deepEqual(v.erros, [], 'o defaults.json publicado tem campo invalido: ' + v.erros.join(' | '));
  assert.ok(v.configVersion >= 1, 'configVersion precisa existir e ser >= 1');
  assert.equal(typeof bruto.killSwitch, 'boolean', 'killSwitch precisa ser true ou false');

  // De proposito NAO existe aqui um "killSwitch tem que ser false". O kill switch e
  // acionado numa emergencia, com a operacao parada: um teste que reprovasse o commit
  // impediria o Pages de publicar exatamente o arquivo que resolve a emergencia. O CI
  // avisa em letras garrafais (scripts/validate.mjs) e deixa passar.
});

test('mudou um valor no defaults.json? entao a configVersion tem que subir', () => {
  // Sem isso e facil ajustar a margem, dar merge, e passar uma hora sem entender por que
  // nada mudou. A configVersion e o que aparece no item 9 do popup de cada maquina: e
  // como o suporte confere, a distancia, se aquela maquina ja pegou o ajuste.
  const bruto = JSON.parse(fs.readFileSync(path.join(RAIZ, 'config', 'defaults.json'), 'utf8'));
  const v = CFG.validarRemoto(bruto);

  const diferentes = Object.entries(v.campos)
    .filter(([campo, valor]) => valor !== CFG.PADRAO[campo])
    .map(([campo, valor]) => campo + ': ' + JSON.stringify(CFG.PADRAO[campo]) + ' -> ' + JSON.stringify(valor));

  if (diferentes.length) {
    assert.ok(v.configVersion > 1,
      'config/defaults.json muda ' + diferentes.length + ' valor(es) em relacao ao embutido (' +
      diferentes.join('; ') + ') mas a configVersion ainda e ' + v.configVersion +
      '. Suba a configVersion no mesmo commit.');
  }
});

test('a URL do config aponta para o Pages deste repositorio', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(RAIZ, 'package.json'), 'utf8'));
  assert.equal(CFG.URL_CONFIG, pkg.homepage + 'config/defaults.json');
  assert.ok(CFG.URL_CONFIG.startsWith('https://'), 'config remoto tem que vir por HTTPS');
});

test('o manifest pede a permissao alarms — sem ela o refresh de 1 h falha calado', () => {
  const manifest = JSON.parse(lerSrc('manifest.json'));
  assert.ok(manifest.permissions.includes('alarms'),
    'chrome.alarms nao existe sem a permissao "alarms" e o config remoto para de atualizar sozinho');
  assert.ok(manifest.permissions.includes('storage'));
});
