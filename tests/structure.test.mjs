// estructura.test.mjs — la ESTRUCTURA del repo (autor, 11-dic-2026): la demo dentro de `view/`,
// el índice maestro `AGENTS.md` sin huérfanos y la demo apuntando a lo que el build publica.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { tempFolder } from './helpers.mjs';

const RAIZ = join(import.meta.dirname, '..');

/** Las carpetas que NO son del repo (el worktree que vive dentro, los artefactos, las dependencias). */
const IGNORADAS = ['.git', '.worktrees', 'node_modules', 'dist', '.tmp', '.tmp-scss', '.cache'];

/** Todos los `.md` del repo (los que el índice maestro tiene que nombrar). */
export function mds(dir = RAIZ) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (IGNORADAS.includes(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...mds(p));
    else if (name.endsWith('.md')) out.push(p);
  }
  return out;
}

test('estructura: la demo vive dentro de `view/`, nunca en la raíz', () => {
  assert.equal(existsSync(join(RAIZ, 'demo')), false, 'no hay `demo/` en la raíz');
  assert.ok(existsSync(join(RAIZ, 'view', 'demo', 'manifest.json')), 'el catálogo de la demo está en `view/demo/`');
});

test('estructura: el catálogo de la demo tiene la ficha de cada componente del plugin', () => {
  const catalog = JSON.parse(readFileSync(join(RAIZ, 'view', 'demo', 'manifest.json'), 'utf8'));
  assert.ok(Array.isArray(catalog) && catalog.length > 0, 'el catálogo tiene entradas');
  for (const entry of catalog) {
    assert.ok(entry.tag, 'cada entrada nombra su tag');
    const card = resolve(RAIZ, 'view', 'demo', entry.file);
    assert.ok(existsSync(card), `la ficha de «${entry.tag}» existe: ${entry.file}`);
  }
});

test('estructura: la demo apunta a los módulos que el build publica', () => {
  const page = join(RAIZ, 'view', 'demo', 'panel', 'index.html');
  assert.ok(existsSync(page), 'la página de la demo existe');
  const text = readFileSync(page, 'utf8');
  const paths = [...text.matchAll(/["'](\.\.\/[^"']+dist\/cdn\/[^"']+)["']/g)].map((m) => m[1]);
  assert.ok(paths.length > 0, 'la demo carga lo publicado');
  for (const r of paths) {
    const target = resolve(dirname(page), r.split(/[?#]/)[0]);
    assert.ok(existsSync(target), `la ruta publicada existe: ${r} → ${relative(RAIZ, target)}`);
  }
});

test('estructura: `AGENTS.md` es el índice maestro y no deja huérfanos', () => {
  const indice = join(RAIZ, 'AGENTS.md');
  assert.ok(existsSync(indice), 'existe `AGENTS.md`');
  const text = readFileSync(indice, 'utf8');
  for (const md of mds()) {
    if (md === indice) continue;
    const rel = relative(RAIZ, md).replace(/\\/g, '/');
    assert.ok(text.includes(rel), `«${rel}» está en el índice maestro`);
  }
});

test('estructura: el escaneo de `.md` ignora el worktree que vive dentro del repo', () => {
  const raiz = tempFolder();
  mkdirSync(join(raiz, '.worktrees', 'wt-encargo'), { recursive: true });
  writeFileSync(join(raiz, '.worktrees', 'wt-encargo', 'AGENTS.md'), '# el worktree\n');
  writeFileSync(join(raiz, 'guia.md'), '# la guía\n');
  const inside = mds(raiz).map((p) => relative(raiz, p).replace(/\\/g, '/'));
  rmSync(raiz, { recursive: true, force: true });
  assert.deepEqual(inside, ['guia.md'], 'el worktree de dentro no son `.md` del repo');
});
