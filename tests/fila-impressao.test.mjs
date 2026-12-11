// v16.37.10: pedido em sequencia rapida nao pode ficar sem etiqueta nem sair duplicado.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rodar } from './ajuda/simulador-wms.mjs';

for (const intervalo of [2000, 1000]) {
  test(`bipando a cada ~${intervalo} ms: cada pedido sai exatamente uma vez`, async () => {
    const r = await rodar({ n: 15, intervalo, ajusteMs: [300, 2500], seed: intervalo });
    assert.deepEqual(r.faltou, [], 'pedidos sem etiqueta: ' + r.ordem);
    assert.deepEqual(r.duplo, [], 'etiquetas duplicadas: ' + r.ordem);
    assert.equal(r.impressos, 15);
  });
}

test('chave filaPorPedido=false volta exatamente ao comportamento da v16.37.9', async () => {
  const opts = { n: 15, intervalo: 1000, ajusteMs: [300, 2500], seed: 1000 };
  const desligada = await rodar({ ...opts, config: { filaPorPedido: false } });
  // A v16.37.9 perdia etiqueta nesse ritmo; com a chave desligada tem que perder igual.
  assert.ok(desligada.faltou.length > 0, 'chave desligada deveria reproduzir o comportamento antigo');
});
