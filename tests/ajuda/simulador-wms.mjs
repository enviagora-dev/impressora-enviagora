/* Simulador do WMS + content.js em volta do hook.js REAL (v16.37.10, eco do WMS na v16.37.11).
 * O WMS reaproveita o mesmo iframe: cria o blob do PDF, poe no iframe e chama print()
 * ~300 ms depois. O content.js responde o ajuste em 300-2500 ms. Conta quantas
 * etiquetas de cada pedido sairam: 0 = pedido sem etiqueta, 2+ = duplicada. */
// Simulador do WMS + content.js em volta do hook.js REAL, para estressar a fila de impressao.
import fs from 'node:fs';
import path from 'node:path';
const HOOK_PADRAO = path.join(import.meta.dirname, '..', '..', 'src', 'hook.js');

export async function rodar({ eco = true, config = null, hook = HOOK_PADRAO, n = 30, intervalo = 1500, atrasoPrintWms = 300, ajusteMs = [300, 2500], iframeNovo = false, seed = 1 }) {
  let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const listeners = [];
  const g = globalThis;
  const win = {
    location: { protocol: 'https:', hostname: 'enviagora.stokki.com.br', origin: 'https://enviagora.stokki.com.br', href: 'https://enviagora.stokki.com.br/x' },
    addEventListener: (t, f) => listeners.push([t, f]),
    removeEventListener: (t, f) => { const i = listeners.findIndex(x => x[0] === t && x[1] === f); if (i >= 0) listeners.splice(i, 1); },
    postMessage: (data) => setTimeout(() => listeners.filter(x => x[0] === 'message').slice().forEach(x => x[1]({ data, source: win })), 0),
    dispatchEvent: () => true, focus: () => {}, print: () => {},
  };
  win.top = win;
  const conteudo = new Map(); let seq = 0;
  const URLx = { createObjectURL: (b) => { const u = 'blob:https://enviagora.stokki.com.br/' + (++seq); conteudo.set(u, b); return u; } };
  class Frame { constructor() { this._src = ''; this.isConnected = true; this.style = { cssText: 'display:none' }; this.remove = () => {}; this.l = []; this.ultimoPrint = 0; this.ultimoEco = 0;
      this.janela = { focus() {}, print: () => {
        const t = Date.now();
        // Dois previews em cima um do outro no mesmo iframe = "Falha ao imprimir" no Chrome.
        if (t - this.ultimoPrint < 1000) falhas++;
        this.ultimoPrint = t;
        impressos.push(this._src);
        // O WMS real chama print() de novo ~15 ms depois (o eco visto no diagnostico).
        if (eco && t - this.ultimoEco > 200) { this.ultimoEco = t; setTimeout(() => this.contentWindow.print(), 15); }
      } }; }
    get src() { return this._src; }
    set src(v) { this._src = v; setTimeout(() => { const ls = this.l.filter(x => x[0] === 'load'); this.l = this.l.filter(x => x[0] !== 'load'); ls.forEach(x => x[1]()); }, 30); }
    addEventListener(t, f) { this.l.push([t, f]); } }
  Object.defineProperty(Frame.prototype, 'contentWindow', { configurable: true, get() { return this.janela; } });
  const impressos = []; let falhas = 0; const logs = []; const t0 = Date.now();
  const ctx = { window: win, location: win.location, URL: URLx, HTMLIFrameElement: Frame, document: { activeElement: null, createElement: () => new Frame(), body: { appendChild() {} }, documentElement: { appendChild() {} } }, Blob, setTimeout, clearTimeout, console: { log() {}, warn() {}, error() {} }, Promise, Proxy, Object, String, Number, Boolean, Date, Math, Uint8Array, Map, Error, Event: class { constructor(t) { this.type = t; } }, btoa, atob };
  win.addEventListener('message', (ev) => { const d = ev.data; if (d && d.__enviagora === 'log') logs.push((Date.now() - t0) + ' ' + d.tipo + ' ' + JSON.stringify(d.dados)); });
  // content.js simulado: responde 'processar' depois de ajusteMs com o PDF ajustado (marca AJ-)
  win.addEventListener('message', (ev) => {
    const d = ev.data; if (!d || d.__enviagora !== 'processar') return;
    const txt = atob(d.b64); const id = txt.replace('%PDF-', '');
    const ms = ajusteMs[0] + rnd() * (ajusteMs[1] - ajusteMs[0]);
    setTimeout(() => win.postMessage({ __enviagora: 'pronto', token: d.token, b64: btoa('%PDF-AJ-' + id) }), ms);
  });
  new Function(...Object.keys(ctx), 'self', fs.readFileSync(hook, 'utf8'))(...Object.values(ctx), win);
  if (config) { win.postMessage({ __enviagora: 'config', ...config }); await new Promise(r => setTimeout(r, 20)); }
  // WMS: para cada pedido cria o blob, poe no iframe e chama print() depois de um tempo fixo
  let iframe = new Frame();
  for (let i = 1; i <= n; i++) {
    if (iframeNovo) iframe = new Frame();
    const f = iframe;
    const u = URLx.createObjectURL(new Blob(['%PDF-P' + i], { type: 'application/pdf' }));
    f.src = u;
    setTimeout(() => f.contentWindow.print(), atrasoPrintWms);
    await new Promise(r => setTimeout(r, intervalo * (0.6 + rnd() * 0.8)));
  }
  await new Promise(r => setTimeout(r, ajusteMs[1] + 1500 + n * 600));
  const saiu = []; for (const u of impressos) { const b = conteudo.get(u); saiu.push(b ? (await b.text()).replace('%PDF-', '') : '?'); }
  const cont = {}; saiu.forEach(x => { const k = x.replace('AJ-', ''); cont[k] = (cont[k] || 0) + 1; });
  const faltou = [], duplo = [];
  for (let i = 1; i <= n; i++) { const c = cont['P' + i] || 0; if (c === 0) faltou.push(i); if (c > 1) duplo.push(i); }
  return { impressos: saiu.length, faltou, duplo, falhas, logs, ordem: saiu.join(' ') };
}
