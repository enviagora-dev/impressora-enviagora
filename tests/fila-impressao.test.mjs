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
