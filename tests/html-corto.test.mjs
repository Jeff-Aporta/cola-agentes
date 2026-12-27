// @ts-check
// html-corto.test -- WHAT: toda pagina HTML del repo cabe en 40 lineas, sin comentarios ni <style> en linea,
// y todo fichero local que pide existe. Los estilos van a su .css, el marcado largo a un modulo y los guiones a .js.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LIMIT = 40;
/** ruta -> motivo. Un documento para imprimir o un correo; una pagina normal no entra aqui. */
const EXCEPTIONS = /** @type {Record<string, string>} */ ({});

/** @param {string} text */
const lines = (text) => text.trimEnd().split('\n').length;

/**
 * @param {string} path
 * @param {string} text
 * @returns {string[]}
 */
export function problems(path, text) {
  const found = [];
  if (lines(text) > LIMIT) found.push(`${path}: ${lines(text)} lineas (tope ${LIMIT})`);
  if (text.includes('<!--')) found.push(`${path}: lleva comentarios`);
  if (/<style[\s>]/i.test(text)) found.push(`${path}: lleva <style> en linea`);
  return found;
}

/** @param {string} text */
const locals = (text) => [...text.matchAll(/\s(?:src|href)="(\.[^"?#]*)(?:[?#][^"]*)?"/g)].map((m) => m[1] ?? '');

const pages = () => execFileSync('git', ['ls-files', '*.html'], { cwd: ROOT, encoding: 'utf8' })
  .split('\n')
  .filter((f) => f && !/(^|\/)(dist|vendor|node_modules)\//.test(f));

test('html-corto: el control ve una pagina larga, una con comentario y una con <style>', () => {
  assert.deepEqual(problems('a.html', '<p>\n'.repeat(LIMIT)), []);
  assert.equal(problems('a.html', '<p>\n'.repeat(LIMIT + 1)).length, 1);
  assert.equal(problems('a.html', '<!-- x -->').length, 1);
  assert.equal(problems('a.html', '<style>p{}</style>').length, 1);
});

test(`html-corto: las paginas del repo caben en ${LIMIT} lineas`, () => {
  const list = pages();
  assert.ok(list.length >= 2, `solo se vieron ${list.length} paginas`);
  for (const path of Object.keys(EXCEPTIONS)) assert.ok(list.includes(path), `excepcion de una pagina que no existe: ${path}`);
  const found = list.filter((f) => !(f in EXCEPTIONS)).flatMap((f) => problems(f, readFileSync(join(ROOT, f), 'utf8')));
  assert.deepEqual(found, [], `\n${found.join('\n')}`);
});

test('html-corto: todo fichero local que pide una pagina existe', () => {
  assert.deepEqual(locals('<script src="./a.js?v=1"></script><link href="../b.css">'), ['./a.js', '../b.css']);
  const broken = pages().flatMap((page) => locals(readFileSync(join(ROOT, page), 'utf8')).filter((r) => !existsSync(join(ROOT, dirname(page), r))).map((r) => `${page} -> ${r}`));
  assert.deepEqual(broken, [], `\n${broken.join('\n')}`);
});
