// v16.37.11: com a fila por pedido ligada, pedido em sequencia rapida nao pode ficar sem
// etiqueta, sair duplicado, nem cair no "Falha ao imprimir" (o eco do WMS que derrubou a
// v16.37.10 nas estacoes). O simulador reproduz o eco: o WMS chama print() de novo ~15 ms
// depois de cada impressao.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rodar } from './ajuda/simulador-wms.mjs';

const LIGADA = { filaPorPedido: true };

for (const intervalo of [2000, 1000]) {
  test(`fila ligada, bipando a cada ~${intervalo} ms, com eco do WMS: cada pedido sai uma vez e sem falha`, async () => {
    const r = await rodar({ n: 15, intervalo, ajusteMs: [300, 2500], seed: intervalo, config: LIGADA });
    assert.deepEqual(r.faltou, [], 'pedidos sem etiqueta: ' + r.ordem);
    assert.deepEqual(r.duplo, [], 'etiquetas duplicadas: ' + r.ordem);
    assert.equal(r.falhas, 0, 'dois previews em cima um do outro (Falha ao imprimir)');
    assert.equal(r.impressos, 15);
  });
}

test('padrao (chave desligada) se comporta exatamente como a v16.37.9', async () => {
  // A v16.37.9 perdia etiqueta nesse ritmo mas NUNCA dava Falha ao imprimir.
  const r = await rodar({ n: 15, intervalo: 1000, ajusteMs: [300, 2500], seed: 1000 });
  assert.ok(r.faltou.length > 0, 'desligada deveria repetir a v16.37.9');
  assert.equal(r.falhas, 0);
});
