/* A LISTA DE EXPEDICAO (ROMANEIO) NAO E ETIQUETA — v16.37.3
 *
 * O WMS imprime a lista de expedicao do romaneio pelo mesmo caminho da etiqueta (blob em
 * iframe). Ela e A4 paisagem e caia na regra "A4 paisagem = Mercado Livre": saia UMA
 * etiqueta 10x15 com o canto esquerdo da primeira pagina, e as outras paginas sumiam.
 * Reproduzido em 06/12/2026 com dois romaneios reais baixados do WMS (9 e 2 paginas).
 *
 * Os PDFs reais tem nome e endereco de cliente e este repositorio e publico, entao aqui
 * o romaneio e sintetico: mesmo formato (A4 paisagem) e mesmo titulo.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { carregarExtensao, lerSrc } from './ajuda/carregar-extensao.mjs';
import { carregarBackgroundReal, mandar } from './ajuda/chrome-falso.mjs';

carregarExtensao();
const chromeBg = carregarBackgroundReal();

async function romaneio(paginas) {
  const doc = await globalThis.PDFLib.PDFDocument.create();
  for (let i = 0; i < paginas; i++) {
    const p = doc.addPage([841.89, 595.28]);                   // A4 paisagem
    p.drawText('LISTA DE EXPEDICAO  pag ' + (i + 1), { x: 300, y: 560, size: 14 });
  }
  return Buffer.from(await doc.save()).toString('base64');
}

test('romaneio com mais de 2 paginas: imprime o original, mesmo com o motor mudo', async () => {
  // No Node o motor nunca responde — e o pior caso: o background decide sozinho.
  const r = await mandar(chromeBg, { action: 'cropPdf', base64: await romaneio(9) }, { tab: { id: 3 } });
  assert.equal(r && r.croppedBase64, null,
    'a lista de expedicao de 9 paginas voltou a ser encolhida numa etiqueta 10x15');
});

test('a regra do Mercado Livre so vale para ate 2 paginas, nos dois detectores', () => {
  for (const arquivo of ['background.js', 'labeler.js']) {
    assert.match(lerSrc(arquivo), /a4Paisagem && pageCount <= 2\) return \{ name: 'Mercado Livre'/,
      arquivo + ': A4 paisagem de qualquer tamanho voltou a ser tratado como Mercado Livre');
  }
});

test('o motor le o titulo e manda passar o romaneio curto', () => {
  const lab = lerSrc('labeler.js');
  assert.match(lab, /LISTA\\s\+DE\\s\+EXPEDI/, 'o labeler parou de reconhecer a lista de expedicao');
  assert.match(lab, /passar: true/, 'o labeler nao avisa mais que o PDF deve passar');
  assert.match(lerSrc('motor.js'), /passar: Boolean\(passar\)/, 'o motor parou de repassar o "passar"');
  const bg = lerSrc('background.js');
  assert.match(bg, /resp && resp\.passar \? PASSAR/, 'o background nao distingue mais "passar" de "motor mudo"');
  assert.ok((bg.match(/viaMotor === PASSAR/g) || []).length >= 3,
    'alguma ida ao motor ignora o PASSAR e recortaria o romaneio mesmo assim');
});
