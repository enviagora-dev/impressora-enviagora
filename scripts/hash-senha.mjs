#!/usr/bin/env node
/* Gera o SENHA_HASH de src/background.js a partir da senha do supervisor.
 *
 *   node scripts/hash-senha.mjs            pergunta a senha (nao aparece na tela)
 *   echo -n 'senha' | node scripts/hash-senha.mjs
 *
 * A senha nunca vai como argumento: argumento fica no historico do shell. O resultado
 * e so o bloco para colar em background.js. A senha em si vai para o cofre da empresa,
 * nunca para este repositorio, que e publico.
 *
 * A normalizacao TEM que ser a mesma de normalizarSenha() em background.js.
 */
import { webcrypto as crypto } from 'node:crypto';

const ITERACOES = 600000;
const normalizar = (s) => String(s || '').normalize('NFC').trim().toLowerCase();

async function lerSenha() {
  if (!process.stdin.isTTY) {
    let t = '';
    for await (const c of process.stdin) t += c;
    return t.replace(/\r?\n$/, '');
  }
  process.stdout.write('Senha do supervisor: ');
  process.stdin.setRawMode(true);
  let t = '';
  for await (const c of process.stdin) {
    for (const ch of c.toString('utf8')) {
      if (ch === '\r' || ch === '\n') { process.stdin.setRawMode(false); process.stdout.write('\n'); return t; }
      if (ch === '\u0003') process.exit(130);
      if (ch === '\u007f') t = t.slice(0, -1); else t += ch;
    }
  }
  return t;
}

export async function gerarRegistro(senha, iteracoes = ITERACOES) {
  const texto = normalizar(senha);
  if (texto.length < 12) throw new Error('senha curta demais (minimo 12 caracteres)');
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const chave = await crypto.subtle.importKey('raw', new TextEncoder().encode(texto), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: iteracoes }, chave, 256));
  const hex = (a) => Buffer.from(a).toString('hex');
  return { iteracoes, sal: hex(sal), hash: hex(bits) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await gerarRegistro(await lerSenha());
  console.log(`const SENHA_HASH = Object.freeze({\n  iteracoes: ${r.iteracoes},\n  sal: '${r.sal}',\n  hash: '${r.hash}'\n});`);
}
