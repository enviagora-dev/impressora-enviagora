/* Carrega arquivos da extensao dentro do Node, sem navegador e sem Chrome.
 *
 * Como funciona: pdf-lib e crop-etiqueta.js sao scripts classicos que se penduram num
 * global (`self`). No Node esse global nao existe, entao apontamos `self` para o
 * globalThis e avaliamos os arquivos com eval indireto — que roda em escopo global.
 * E o mesmo truque usado para rodar o detector fora do navegador desde a v16.32.
 *
 * O que este helper NAO faz: simular a API `chrome`. As funcoes que dependem dela
 * (carregar, atualizarRemoto) so tocam nela quando chamadas, entao o modulo carrega
 * limpo e os testes exercitam apenas a parte pura — validacao e precedencia.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const SRC = path.join(RAIZ, 'src');
export const FIXTURES = path.join(RAIZ, 'tests', 'fixtures');

/* As 14 etiquetas reais NAO ficam neste repositorio (ele e publico e elas tem nome e
 * endereco de cliente). Moram no repositorio PRIVADO enviagora-dev/impressora-enviagora-fixtures
 * e o Actions copia para tests/fixtures/ antes do `npm test` — ver tests/fixtures/LEIA-ME.txt.
 *
 * Sem elas, os testes que abrem etiqueta sao PULADOS com aviso, e o resto roda normal.
 * Com EXIGIR_FIXTURES=1 (release.yml e push no main), faltar etiqueta e ERRO: nenhum
 * release sai sem a rede de seguranca. */
const ETIQUETA_SENTINELA = path.join(FIXTURES, 'amazon', '6a70e1132967a.pdf');
export const TEM_FIXTURES = fs.existsSync(ETIQUETA_SENTINELA);

if (!TEM_FIXTURES && process.env.EXIGIR_FIXTURES === '1') {
  throw new Error(
    'EXIGIR_FIXTURES=1 mas as etiquetas reais nao estao em tests/fixtures/. ' +
    'Baixe o repositorio privado impressora-enviagora-fixtures (ver tests/fixtures/LEIA-ME.txt).',
  );
}

/** Use como `test(nome, { skip: precisaFixtures }, fn)`: pula com motivo quando faltam. */
export const precisaFixtures = TEM_FIXTURES
  ? false
  : 'etiquetas reais ausentes (repositorio privado impressora-enviagora-fixtures)';

export function lerSrc(nomeArquivo) {
  return fs.readFileSync(path.join(SRC, nomeArquivo), 'utf8');
}

let carregado = false;

/** Deixa PDFLib, EnviagoraCrop e EnviagoraConfig disponiveis em globalThis. */
export function carregarExtensao() {
  if (carregado) return globalThis;

  globalThis.self = globalThis;
  const avaliar = (codigo) => (0, eval)(codigo);

  avaliar(lerSrc('pdf-lib.min.js'));
  if (!globalThis.PDFLib) throw new Error('pdf-lib nao registrou PDFLib no global');

  avaliar(lerSrc('crop-etiqueta.js'));
  if (!globalThis.EnviagoraCrop) throw new Error('crop-etiqueta.js nao registrou EnviagoraCrop');

  avaliar(lerSrc('config-padrao.js'));
  if (!globalThis.EnviagoraConfig) throw new Error('config-padrao.js nao registrou EnviagoraConfig');

  avaliar(lerSrc('diagnostico.js'));
  if (!globalThis.EnviagoraDiag) throw new Error('diagnostico.js nao registrou EnviagoraDiag');

  carregado = true;
  return globalThis;
}

/** Abre um PDF das fixtures e devolve a primeira pagina, do jeito que o detector espera. */
export async function primeiraPagina(caminhoRelativo) {
  const bytes = fs.readFileSync(path.join(FIXTURES, caminhoRelativo));
  const doc = await globalThis.PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
  const paginas = doc.getPages();
  if (!paginas.length) throw new Error(caminhoRelativo + ' nao tem paginas');
  return { pagina: paginas[0], totalPaginas: paginas.length };
}
