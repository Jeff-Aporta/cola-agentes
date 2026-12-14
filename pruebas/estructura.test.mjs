// estructura.test.mjs — la ESTRUCTURA del repo (autor, 11-dic-2026): la demo dentro de `view/`,
// el índice maestro `AGENTS.md` sin huérfanos y la demo apuntando a lo que el build publica.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const RAIZ = join(import.meta.dirname, '..');

/** Todos los `.md` del repo (los que el índice maestro tiene que nombrar). */
function mds(dir = RAIZ) {
  const salida = [];
  for (const nombre of readdirSync(dir)) {
    if (['.git', 'node_modules', 'dist', '.tmp', '.tmp-scss', '.cache'].includes(nombre)) continue;
    const p = join(dir, nombre);
    if (statSync(p).isDirectory()) salida.push(...mds(p));
    else if (nombre.endsWith('.md')) salida.push(p);
  }
  return salida;
}

test('estructura: la demo vive dentro de `view/`, nunca en la raíz', () => {
  assert.equal(existsSync(join(RAIZ, 'demo')), false, 'no hay `demo/` en la raíz');
  assert.ok(existsSync(join(RAIZ, 'view', 'demo', 'manifest.json')), 'el catálogo de la demo está en `view/demo/`');
});

test('estructura: el catálogo de la demo tiene la ficha de cada componente del plugin', () => {
  const catalogo = JSON.parse(readFileSync(join(RAIZ, 'view', 'demo', 'manifest.json'), 'utf8'));
  assert.ok(Array.isArray(catalogo) && catalogo.length > 0, 'el catálogo tiene entradas');
  for (const entrada of catalogo) {
    assert.ok(entrada.tag, 'cada entrada nombra su tag');
    const ficha = resolve(RAIZ, 'view', 'demo', entrada.file);
    assert.ok(existsSync(ficha), `la ficha de «${entrada.tag}» existe: ${entrada.file}`);
  }
});

test('estructura: la demo apunta a los módulos que el build publica', () => {
  const pagina = join(RAIZ, 'view', 'demo', 'panel', 'index.html');
  assert.ok(existsSync(pagina), 'la página de la demo existe');
  const texto = readFileSync(pagina, 'utf8');
  const rutas = [...texto.matchAll(/["'](\.\.\/[^"']+dist\/cdn\/[^"']+)["']/g)].map((m) => m[1]);
  assert.ok(rutas.length > 0, 'la demo carga lo publicado');
  for (const r of rutas) {
    const destino = resolve(dirname(pagina), r.split(/[?#]/)[0]);
    assert.ok(existsSync(destino), `la ruta publicada existe: ${r} → ${relative(RAIZ, destino)}`);
  }
});

test('estructura: `AGENTS.md` es el índice maestro y no deja huérfanos', () => {
  const indice = join(RAIZ, 'AGENTS.md');
  assert.ok(existsSync(indice), 'existe `AGENTS.md`');
  const texto = readFileSync(indice, 'utf8');
  for (const md of mds()) {
    if (md === indice) continue;
    const rel = relative(RAIZ, md).replace(/\\/g, '/');
    assert.ok(texto.includes(rel), `«${rel}» está en el índice maestro`);
  }
});
