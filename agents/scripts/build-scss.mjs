// build-scss.mjs — compila cada `src/**/*.scss` a `.tmp-scss/<misma ruta>.css`.
// La fuente canónica es el `.scss` hermano; el `.css` es artefacto (staging, gitignored) y lo minifica el build.
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import * as sass from 'sass';

const ROOT = join(import.meta.dirname, '..', '..');
const STAGING = join(ROOT, '.tmp-scss');

const listFiles = (dir) => !existsSync(dir) ? [] : readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  const p = join(dir, e.name);
  if (e.isDirectory()) return e.name.startsWith('.') || e.name === 'node_modules' ? [] : listFiles(p);
  return e.name.endsWith('.scss') && !e.name.startsWith('_') ? [p] : [];
});

rmSync(STAGING, { recursive: true, force: true });
let n = 0;
for (const scss of listFiles(join(ROOT, 'src'))) {
  const { css } = sass.compile(scss, { style: 'expanded', loadPaths: [dirname(scss), join(ROOT, 'src')] });
  const output = join(STAGING, relative(ROOT, scss)).replace(/\.scss$/, '.css');
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, css);
  n++;
}
console.log(`[build:scss] ${n} hojas -> .tmp-scss/`);
