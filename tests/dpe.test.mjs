/* DPE — data para expedir na faixa do topo (v16.37.3).
 * Regras do Rafael, 07/12/2026. Datas fixas para o teste não depender do dia em que roda.
 * 2026-12-07 é uma SEGUNDA.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { carregarExtensao, lerSrc } from './ajuda/carregar-extensao.mjs';

carregarExtensao();
(0, eval)(lerSrc('dpe.js'));
const D = globalThis.EnviagoraDPE;
const ymd = (d) => d.toISOString().slice(0, 10);
const em = (dia, hora) => new Date(2026, 11, dia, hora, 0, 0);   // dezembro/2026

async function pagina(texto) {
  const doc = await globalThis.PDFLib.PDFDocument.create();
  const p = doc.addPage([283.46, 425.2]);
  p.drawText(texto, { x: 10, y: 20, size: 6 });
  // relê do zero, como a extensão faz com o PDF do WMS
  const lido = await globalThis.PDFLib.PDFDocument.load(await doc.save());
  return lido.getPages()[0];
}
const rot = (info) => info && info.texto;

test('canal sai do rodapé do WMS', () => {
  assert.equal(D._canal('Transportadora: MERCADO LIVRE (MKT) · 34.028'), 'ml_shopee');
  assert.equal(D._canal('Transportadora: SHOPEE (MKT) · 1'), 'ml_shopee');
  assert.equal(D._canal('Transportadora: AMAZON (MKT) · 1'), 'corte14');
  assert.equal(D._canal('Transportadora: SHEIN (MKT) · 1'), 'corte14');
  assert.equal(D._canal('Transportadora: J&T EXPRESS (MKT) · 1'), 'tiktok');
  assert.equal(D._canal('Transportadora: J&T EXPRESS (KWAI) · 1'), 'tiktok');
  assert.equal(D._canal('Transportadora: IMILE (MKT) · 1'), 'tiktok');
  assert.equal(D._canal('Transportadora: J3 FLEX (ECOM) · 1'), 'j3flex');
  assert.equal(D._canal('Transportadora: LOGGI (ECOM) · 1'), 'ecom');
  assert.equal(D._canal('Transportadora: MERCADO LIVRE (FULL) · 1'), null);
  assert.equal(D._canal('sem rodapé'), null);
});

test('Mercado Livre/Shopee: corte 16h, sábado conta', () => {
  assert.equal(ymd(D._comCorte(em(7, 15), 16, true)), '2026-12-07');
  assert.equal(ymd(D._comCorte(em(7, 16), 16, true)), '2026-12-08');
  assert.equal(ymd(D._comCorte(em(11, 17), 16, true)), '2026-12-12');  // sexta depois das 16h -> sábado
  assert.equal(ymd(D._comCorte(em(12, 17), 16, true)), '2026-12-14');  // sábado depois -> segunda
});

test('Amazon/Magalu/Shein: corte 14h, sábado não conta', () => {
  assert.equal(ymd(D._comCorte(em(7, 13), 14, false)), '2026-12-07');
  assert.equal(ymd(D._comCorte(em(11, 15), 14, false)), '2026-12-14');
});

test('TikTok/Kwai: tabela D+2', () => {
  const esperado = { 7: '2026-12-09', 8: '2026-12-10', 9: '2026-12-11', 10: '2026-12-14',
    11: '2026-12-15', 12: '2026-12-15', 13: '2026-12-15' };
  for (const [dia, saida] of Object.entries(esperado)) assert.equal(ymd(D._tiktok(em(+dia, 10))), saida, 'dia ' + dia);
});

test('e-commerce: sempre o próximo dia útil; sexta vai para segunda', () => {
  assert.equal(ymd(D._proxUtil(new Date(2026, 11, 7), false)), '2026-12-08');
  assert.equal(ymd(D._proxUtil(new Date(2026, 11, 11), false)), '2026-12-14');
});

test('data escrita na etiqueta ganha da regra de corte', async () => {
  const p = await pagina('Despachar: terca 9/dec  Transportadora: MERCADO LIVRE (MKT) ');
  assert.equal(rot(D.calcular(p, em(7, 17))), 'DPE: QUA 09/12  ·  PRIORITÁRIO');
  const s = await pagina('Envio previsto: 07/12 Transportadora: SHOPEE (MKT) ');
  assert.equal(rot(D.calcular(s, em(7, 17))), 'DPE: SEG 07/12  ·  PRIORITÁRIO');
});

test('sem data: regra de corte, e atrasada/hoje vira PRIORITÁRIO', async () => {
  const p = await pagina('Transportadora: AMAZON (MKT) ');
  assert.equal(rot(D.calcular(p, em(7, 9))), 'DPE: SEG 07/12  ·  PRIORITÁRIO');
  assert.equal(rot(D.calcular(p, em(7, 15))), 'DPE: TER 08/12  ·  PRIORITÁRIO', 'todo MKT é prioritário');
  const ec = await pagina('Transportadora: LOGGI (ECOM) ');
  assert.equal(rot(D.calcular(ec, em(7, 15))), 'DPE: TER 08/12  ·  ECOM', 'ECOM no prazo não é prioritário');
});

test('rasterizada sem rodapé reconhecível: sem faixa, sem erro', async () => {
  const p = await pagina('qualquer coisa');
  assert.equal(D.calcular(p, em(7, 9)), null);
});

test('labeler e background chamam a DPE com freio pelo config remoto', () => {
  for (const f of ['labeler.js', 'background.js']) {
    assert.match(lerSrc(f), /s\.faixaDpe !== false/, f + ': faixa sem chave para desligar');
  }
});

test('etiqueta embrulhada pelo WMS (Form XObject) e data da Shopee em bloco separado', async () => {
  const PL = globalThis.PDFLib;
  const orig = await PL.PDFDocument.create();
  const op = orig.addPage([283.46, 425.2]);
  op.drawText('Envio previsto:', { x: 10, y: 400, size: 6 });
  op.drawText('AGENCIA Rua Teste, 1', { x: 10, y: 390, size: 6 });
  op.drawText('Emissao: 01/12/2026', { x: 10, y: 380, size: 6 });
  op.drawText('05/12/2026', { x: 10, y: 370, size: 6 });
  const wms = await PL.PDFDocument.create();
  const [form] = await wms.embedPdf(await orig.save());
  const wp = wms.addPage([283.46, 425.2]);
  wp.drawPage(form, { x: 0, y: 30, width: 283.46, height: 395 });
  wp.drawText('Transportadora: SHOPEE (MKT)', { x: 10, y: 10, size: 6 });
  const lido = await PL.PDFDocument.load(await wms.save());
  assert.equal(rot(D.calcular(lido.getPages()[0], em(7, 10))), 'DPE: SAB 05/12  ·  PRIORITÁRIO');
});

test('tipo do pedido: MKT/KWAI faixa preta, ECOM escrito ECOM', async () => {
  const mkt = D.calcular(await pagina('Transportadora: MERCADO LIVRE (MKT) '), em(7, 17));
  assert.equal(mkt.tipo, 'MKT');
  assert.equal(D.calcular(await pagina('Transportadora: J&T EXPRESS (KWAI) '), em(7, 17)).tipo, 'MKT');
  const ec = D.calcular(await pagina('Transportadora: CORREIOS (ECOM) '), em(7, 17));
  assert.equal(ec.tipo, 'ECOM');
  assert.equal(ec.texto, 'DPE: TER 08/12  ·  ECOM');
  const doc = await globalThis.PDFLib.PDFDocument.create();
  const pg = doc.addPage([283.46, 425.2]);
  const f = await doc.embedFont(globalThis.PDFLib.StandardFonts.HelveticaBold);
  assert.equal(D.desenharFaixa(pg, f, ec, 283.46, 6, 400, 17), true);
  assert.equal(D.desenharFaixa(pg, f, mkt, 283.46, 6, 380, 17), true);
});

test('rodapé com nome cortado pelo WMS ("MERCADO LIVRE (...") usa o CNPJ', async () => {
  const ml = D.calcular(await pagina('Transportadora:  MERCADO LIVRE (...  ·  34.028.316/5710-11 3126'), em(7, 17));
  assert.equal(ml.tipo, 'MKT');
  assert.equal(ml.texto, 'DPE: TER 08/12  ·  PRIORITÁRIO');
  const jt = D.calcular(await pagina('Transportadora:  J&T EXPRESS (...  ·  42.584.754/0001-86 3126'), em(7, 17));
  assert.equal(jt.tipo, 'ECOM');
  assert.equal(jt.texto, 'DPE: TER 08/12  ·  ECOM');
});

test('sem rodapé do WMS: marca de marketplace vira MKT; etiqueta legível sem marca vira ECOM', async () => {
  const ml = D.calcular(await pagina('AURA BEAUTY Rua Teste 222 Despachar: terca 8/dec 4876'), em(7, 17));
  assert.equal(ml.tipo, 'MKT');
  assert.equal(ml.texto, 'DPE: TER 08/12  ·  PRIORITÁRIO');
  const ec = D.calcular(await pagina('FM TRANSPORTES GM SOLUTIONS LTDA NF: 066030 Pedido: 66104 Destinatario Rua Teste 136 CEP 01000-000'), em(7, 17));
  assert.equal(ec.tipo, 'ECOM');
  assert.equal(ec.texto, 'DPE: TER 08/12  ·  ECOM');
  assert.equal(D.calcular(await pagina('Transportadora: J&T EXPRESS (FULL) '), em(7, 17)), null);
});

test('DANFE solta (sem rodapé do WMS) não ganha faixa', async () => {
  assert.equal(D.calcular(await pagina('DANFE DOCUMENTO AUXILIAR DA NOTA FISCAL ELETRONICA RECEBEMOS DE GREEN LEAF OS PRODUTOS'), em(7, 17)), null);
});

test('barra única: info à esquerda + logo à direita; sem info desenha só o logo', async () => {
  (0, eval)(lerSrc('logo-enviagora.js'));
  const doc = await globalThis.PDFLib.PDFDocument.create();
  const pg = doc.addPage([283.46, 425.2]);
  const f = await doc.embedFont(globalThis.PDFLib.StandardFonts.HelveticaBold);
  const mkt = D.calcular(await pagina('Transportadora: SHOPEE (MKT) '), em(7, 17));
  assert.equal(D.desenharBarra(pg, f, mkt, 283.46, 6, 400, 17), true);
  assert.equal(D.desenharBarra(pg, f, null, 283.46, 6, 380, 17), true);
});

test('string literal com escape \\n (fonte CID): a data do TikTok não perde dígito', async () => {
  // Bug de 08/12: "2026-12-07 19:30" virava "2026-2-07" porque o escape \n (byte 0x0A,
  // metade do código do glifo "1") era lido como a letra n. Sem data, caía no D+2 a
  // partir do dia da impressão e a DPE saía um dia depois (QUI em vez de QUA).
  const PL = globalThis.PDFLib;
  const doc = await PL.PDFDocument.create();
  const pg = doc.addPage([283.46, 425.2]);
  const st = doc.context.stream('BT /F1 8 Tf 10 400 Td (2026-\\061\\n2-07 19:30) Tj ET\nBT 10 10 Td (Transportadora: J&T EXPRESS \\(MKT\\) ) Tj ET');
  pg.node.set(PL.PDFName.of('Contents'), doc.context.register(st));
  const t = D.textoDaPagina(pg);
  assert.match(t, /2026-1\n2-07/);
  // e sem o escape, o caminho normal: venda segunda 07/12 → DPE quarta 09/12, mesmo
  // impresso na madrugada de terça
  const p2 = await pagina('Transportadora: J&T EXPRESS (MKT) 2026-12-07 19:30');
  assert.equal(rot(D.calcular(p2, em(8, 3))), 'DPE: QUA 09/12  ·  PRIORITÁRIO');
});
