#!/usr/bin/env node
// @ts-check
/**
 * Chequeo de las REGLAS DE FORMATO del autor (11-dic-2026), las tres primeras, que son las
 * obligatorias para TODO el código del ecosistema (`ts`, `js`, `mjs`):
 *
 *   1. `una-sentencia-por-linea` — una línea, una sentencia (la más importante).
 *   2. `un-type-por-linea` — un tipo por línea: cada declaración de tipo en su propia línea
 *      (y un tipo no se reparte en varias líneas).
 *   3. `type-en-vez-de-interface` — `type`, nunca `interface`.
 *
 * Fuente de las reglas: `ESTANDARES-FORMATO.md` (repo `dsh-agentes`). Sin dependencias: solo Node.
 *
 * Uso:
 *   node agents/scripts/check-format.mjs                       # barre D:/VPS (PC) o /root/work (VPS)
 *   node agents/scripts/check-format.mjs --raiz /root/work
 *   node agents/scripts/check-format.mjs --repo /root/work/projs/crm
 *   node agents/scripts/check-format.mjs --json
 *   node agents/scripts/check-format.mjs --salida informe.md   # escribe el informe (markdown)
 *
 * Salida: 0 si no hay violaciones; 1 si hay alguna. Cada violation se reporta como
 * `archivo:línea` (con la regla y el detalle).
 *
 * Como librería (lo usan las pruebas de cada repo):
 *   import { analyzeRepo, analyzeFile } from "./check-format.mjs";
 */

import { readdirSync, readFileSync, existsSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, basename, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const IS_MODULE = !process.argv[1] || fileURLToPath(import.meta.url) !== process.argv[1];

/** Carpetas que no se barren: código ajeno (vendor, node_modules, artefactos). */
const SKIP = new Set([
  'node_modules', '.git', 'dist', 'vendor', 'build', 'coverage', '.deno', '.tmp',
  '_cuarentena-2026-12-05', 'WT', '_apartados', 'out', '.cache',
]);

/** Extensiones que se barren. */
const EXTENSIONS = new Set(['.ts', '.tsx', '.mts', '.js', '.mjs', '.cjs']);

/**
 * Quita de una línea lo que no es código (comentarios y cadenas), para que los detectores
 * no se-tripen con un `;` dentro de un texto.
 *
 * @param {string} line
 * @returns {string} La línea con los comentarios y las cadenas enmascarados (misma longitud).
 */
const REGEX_ALLOWED_BEFORE = new Set(['(', ',', '=', ':', '[', '!', '&', '|', '?', '{', '}', ';', '+', '-', '*', '%', '^', '~', '>', '<', '`']);
const WORDS_BEFORE_REGEX = new Set(['return', 'typeof', 'case', 'in', 'of', 'new', 'delete', 'void', 'instanceof', 'else', 'do', 'await', 'yield', 'throw']);

/**
 * ¿Hay una `/` que CIERRE un regex en el resto de la línea? Sin ella, el `/` de una
 * división (`size / 2`) se tomaba por el inicio de un regex y enmascaraba el resto
 * de la línea (y hasta la siguiente línea): falsos positivos de sobra.
 *
 * @param {string} line
 * @param {number} from - Índice del `/` que abre el regex.
 * @returns {boolean}
 */
export function closesRegex(line, from) {
  let quote = '';
  for (let k = from + 1; k < line.length; k++) {
    const c = line[k];
    if (quote) {
      if (c === quote) quote = '';
      continue;
    }
    if (c === '\\') { k++; continue; }
    if (c === '"' || c === "'" || c === '`') { quote = c; continue; }
    if (c === '/') return true;
  }
  return false;
}

/**
 * Un marco del enmascarado: en qué está la línea ahora mismo.
 * @typedef {{kind: 'codigo'|'cadena'|'plantilla'|'interp'|'bloque', quote?: string, depth?: number}} Frame
 */

/**
 * Enmascara una línea. El estado se mantiene entre líneas (un comentario de bloque, una
 * plantilla o un regex pueden cruzar líneas).
 *
 * Las PLANTILLAS ANIDADAS se respetan: dentro de `${ … }` el enmascarado vuelve a
 * leer código (con sus cadenas y sus plantillas), y solo al cerrarse la interpolación
 * se vuelve a la plantilla. Sin esto, un `` `… ${x(`…`)} …` `` se rompía y las
 * reglas veían código donde solo hay texto.
 *
 * @param {string} line - La línea original.
 * @param {{stack: Frame[]}} state - El estado que viene de la línea anterior.
 * @returns {string} La línea enmascarada (MISMA longitud que la original).
 */
export function maskLine(line, state) {
  let out = '';
  let i = 0;
  /** @type {string} */
  let lastChar = '';
  /** @type {string} */
  let lastWord = '';
  const track = (/** @type {string} */ c) => {
    if (/[A-Za-z0-9_$]/.test(c)) lastWord += c;
    else lastWord = '';
    if (c !== ' ' && c !== '\t') lastChar = c;
  };
  const stack = state.stack;
  while (i < line.length) {
    const c = line[i];
    const s = line[i + 1];
    const frame = stack[stack.length - 1];
    const kind = frame ? frame.kind : 'codigo';
    // 1) Dentro de una cadena (o interpolación) que cruza líneas.
    if (kind === 'cadena') {
      if (c === '\\') { out += '  '; i += 2; continue; }
      if (c === frame.quote) { out += ' '; i++; stack.pop(); track(c); continue; }
      out += ' ';
      i++;
      continue;
    }
    // 2) Dentro de una plantilla.
    if (kind === 'plantilla') {
      if (c === '\\') { out += '  '; i += 2; continue; }
      if (c === '`') { out += ' '; i++; stack.pop(); track(c); continue; }
      if (c === '$' && s === '{') { out += '  '; i += 2; stack.push({ kind: 'interp', depth: 0 }); continue; }
      out += ' ';
      i++;
      continue;
    }
    // 3) Dentro de una interpolación `${ … }`: código normal (con sus cadenas).
    if (kind === 'interp') {
      if (c === '{') { frame.depth = (frame.depth ?? 0) + 1; out += c; track(c); i++; continue; }
      if (c === '}') {
        if ((frame.depth ?? 0) === 0) { out += ' '; i++; stack.pop(); continue; }
        frame.depth = (frame.depth ?? 0) - 1;
        out += c;
        track(c);
        i++;
        continue;
      }
      if (c === '"' || c === "'") { out += ' '; i++; stack.push({ kind: 'cadena', quote: c }); continue; }
      if (c === '`') { out += ' '; i++; stack.push({ kind: 'plantilla' }); continue; }
      if (c === '/' && s === '/') { out += ' '.repeat(line.length - i); break; }
      if (c === '/' && s === '*') { out += '  '; i += 2; stack.push({ kind: 'bloque' }); continue; }
      if (c === '/' && (lastChar === '' || REGEX_ALLOWED_BEFORE.has(lastChar) || WORDS_BEFORE_REGEX.has(lastWord)) ) {
        out += ' ';
        i++;
        let closed = false;
        while (i < line.length) {
          const rc = line[i];
          if (rc === '\\') { out += '  '; i += 2; continue; }
          if (rc === '/') { out += ' '; i++; closed = true; break; }
          if (rc === '[') {
            out += ' ';
            i++;
            while (i < line.length && line[i] !== ']') {
              if (line[i] === '\\') { out += '  '; i += 2; continue; }
              out += ' ';
              i++;
            }
            if (i < line.length) { out += ' '; i++; }
            continue;
          }
          out += ' ';
          i++;
        }
        if (!closed) stack.push({ kind: 'cadena', quote: '/' });
        track('/');
        continue;
      }
      out += c;
      track(c);
      i++;
      continue;
    }
    // 4) Dentro de un comentario de bloque.
    if (kind === 'bloque') {
      if (c === '*' && s === '/') { out += '  '; i += 2; stack.pop(); continue; }
      out += ' ';
      i++;
      continue;
    }
    // 5) Comentario de línea: el resto de la línea es comentario.
    if (c === '/' && s === '/') { out += ' '.repeat(line.length - i); break; }
    // 6) Comentario de bloque.
    if (c === '/' && s === '*') { out += '  '; i += 2; stack.push({ kind: 'bloque' }); continue; }
    // 7) Expresión regular: hasta la `/` que la cierra (salvo escapes).
    if (c === '/' && (lastChar === '' || REGEX_ALLOWED_BEFORE.has(lastChar) || WORDS_BEFORE_REGEX.has(lastWord)) ) {
      out += ' ';
      i++;
      let closed = false;
      while (i < line.length) {
        const rc = line[i];
        if (rc === '\\') { out += '  '; i += 2; continue; }
        if (rc === '/') { out += ' '; i++; closed = true; break; }
        if (rc === '[') {
          out += ' ';
          i++;
          while (i < line.length && line[i] !== ']') {
            if (line[i] === '\\') { out += '  '; i += 2; continue; }
            out += ' ';
            i++;
          }
          if (i < line.length) { out += ' '; i++; }
          continue;
        }
        out += ' ';
        i++;
      }
      if (!closed) stack.push({ kind: 'cadena', quote: '/' });
      track('/');
      continue;
    }
    // 8) Cadena o plantilla.
    if (c === '"' || c === "'") { out += ' '; i++; stack.push({ kind: 'cadena', quote: c }); track(c); continue; }
    if (c === '`') { out += ' '; i++; stack.push({ kind: 'plantilla' }); track(c); continue; }
    out += c;
    track(c);
    i++;
  }
  return out;
}

/**
 * Enmascara un fichero entero (o un bloque de líneas).
 *
 * @param {string[]} lines
 * @returns {string[]} Las líneas enmascaradas (misma longitud, una a una).
 */
export function maskLines(lines) {
  /** @type {{stack: Frame[]}} */
  const state = { stack: [] };
  return lines.map((l) => maskLine(l, state));
}
/**
 * Una declaración de tipo: `type X = …` o `interface X …` (con `export`/`declare` opcionales).
 * Solo cuenta una DECLARACIÓN de tipo: el `type` va al principio de la sentencia (con `export`
 * o `declare` opcionales). Un `type` dentro de un `import { type X }` o de un `export { type X }`
 * NO es una declaración (por eso el `{` no vale como contexto previo).
 * @param {string} code
 */
const RE_TYPE_DECL = /(?:^|[;}])[ \t]*(?:export[ \t]+)?(?:declare[ \t]+)?(type|interface)[ \t]+([A-Za-z_$][\w$]*)/g;

/**
 * Analiza UN fichero y devuelve sus violaciones de formato.
 *
 * @param {string} path - Ruta del fichero.
 * @param {string} [root] - Raíz para las rutas relativas del informe.
 * @returns {{regla: string, archivo: string, linea: number, detalle: string}[]}
 */
export function analyzeFile(path, root = process.cwd()) {
  /** @type {{regla: string, archivo: string, linea: number, detalle: string}[]} */
  const out = [];
  let text;
  try { text = readFileSync(path, 'utf8'); } catch { return out; }
  if (text.startsWith('#!')) text = text.slice(text.indexOf('\n') + 1);
  const lines = text.split(/\r?\n/);
  const file = relative(root, path).split(sep).join('/');
  // El enmascarado mantiene el estado entre líneas (un comentario de bloque o una plantilla
  // de texto empieza en una línea y sigue en la siguiente).
  /** @type {string[]} */
  const codeLines = maskLines(lines);

  // ---- Regla 1: una sentencia por línea -----------------------------------------------
  let depth = 0;
  /** @type {number[]} */
  const stack = [];
  for (let n = 0; n < lines.length; n++) {
    const code = codeLines[n];
        // DEFENSA: si el enmascarado no ha conservado la longitud de la línea, no se analiza (nunca partir a ciegas).
        if (code.length !== lines[n].length) continue;
        // cuenta `;` y `}` de cierre a nivel de bloque (fuera de paréntesis y llaves de objeto)

    let inParen = 0;
    let inBrace = 0;
    for (let i = 0; i < code.length; i++) {
      const c = code[i];
      if (c === '(' || c === '[') inParen++;
      else if (c === ')' || c === ']') inParen--;
      else if (c === '{') inBrace++;
      else if (c === '}') inBrace--;
      else if (c === ';' && inParen === 0 && inBrace === 0) {
        const rest = code.slice(i + 1).trim();
        if (rest && !rest.startsWith('//') && !rest.startsWith('*')) {
          out.push({
            regla: 'una-sentencia-por-linea',
            archivo: file,
            linea: n + 1,
            detalle: 'dos sentencias en la misma línea',
          });
          break;
        }
      }
    }
  }

  // ---- Reglas 2 y 3: tipos ------------------------------------------------------------
  // Estado: dentro de una declaración de tipo (`inType`), para saber si el tipo se
  // reparte en varias líneas y si hay dos tipos en la misma línea.
  let inType = null;
  /** @type {{linea: number, tipos: number}[]} */
  const typeLines = [];
  for (let n = 0; n < lines.length; n++) {
    const code = codeLines[n];
    if (code.length !== lines[n].length) continue;
    let typesInLine = 0;
    RE_TYPE_DECL.lastIndex = 0;
    let m;
    while ((m = RE_TYPE_DECL.exec(code)) !== null) {
      typesInLine++;
      const word = m[1];
      const name = m[2];
      if (word === 'interface') {
        out.push({
          regla: 'type-en-vez-de-interface',
          archivo: file,
          linea: n + 1,
          detalle: `interface ${name} (se usa type ${name})`,
        });
      }
    }
    if (typesInLine > 1) {
      out.push({
        regla: 'un-type-por-linea',
        archivo: file,
        linea: n + 1,
        detalle: `${typesInLine} declaraciones de tipo en la misma línea`,
      });
    }
    // ¿el tipo se abre en esta línea y sigue en la siguiente?
    if (typesInLine === 1 && /(^|[;}])\s*(export\s+)?(declare\s+)?type\s+[A-Za-z_$][\w$]*[^\n]*[={]\s*$/.test(code)) {
      // se abre: hay que ver si la línea siguiente sigue siendo del tipo
      const sig = n + 1 < codeLines.length ? codeLines[n + 1] : '';
      if (sig.trim() && !sig.trim().startsWith('}') && !/^\s*(export\s+)?(type|interface)\b/.test(sig)) {
        out.push({
          regla: 'un-type-por-linea',
          archivo: file,
          linea: n + 1,
          detalle: 'el tipo se reparte en varias líneas (un tipo por línea)',
        });
      }
    }
    typeLines.push({ linea: n + 1, tipos: typesInLine });
  }

  return out;
}

/**
 * Lista los ficheros de código de un repo (los `.ts`/`.js`/`.mjs`).
 * @param {string} dir
 * @param {string[]} [acc]
 * @returns {string[]}
 */
export function codeFiles(dir, acc = []) {
  let entries;
  try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return acc; }
  for (const entry of entries) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (SKIP.has(entry.name) || entry.name.startsWith('.')) continue;
      if (existsSync(join(p, '.git'))) continue;
      codeFiles(p, acc);
    } else if (EXTENSIONS.has(entry.name.slice(entry.name.lastIndexOf('.'))) && !entry.name.endsWith('.d.ts')) {
      acc.push(p);
    }
  }
  return acc;
}

/**
 * Analiza UN repo entero.
 *
 * @param {string} repo - Carpeta del repo.
 * @returns {{repo: string, ficheros: number, violaciones: {regla: string, archivo: string, linea: number, detalle: string}[]}}
 */
export function analyzeRepo(repo) {
  const files = codeFiles(repo);
  /** @type {{regla: string, archivo: string, linea: number, detalle: string}[]} */
  const violations = [];
  for (const f of files) {
    try { if (statSync(f).size > 4e6) continue; } catch { continue; }
    violations.push(...analyzeFile(f, repo));
  }
  return { repo: repo.split(sep).join('/'), ficheros: files.length, violaciones: violations };
}

/**
 * Repos de una base (carpetas con `.git`), sin los apartados ni los worktrees.
 *
 * @param {string} dir
 * @param {number} [depth]
 * @param {string[]} [acc]
 * @returns {string[]}
 */
export function repos(dir, depth = 4, acc = []) {
  if (depth < 0) return acc;
  let entries;
  try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return acc; }
  if (entries.some((e) => e.name === '.git')) acc.push(dir);
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    if (SKIP.has(e.name) || e.name.startsWith('_wt-') || e.name.startsWith('.')) continue;
    repos(join(dir, e.name), depth - 1, acc);
  }
  return acc;
}

// ---------------------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------------------
if (!IS_MODULE) {
  const args = process.argv.slice(2);
  const opt = (/** @type {string} */ n, /** @type {string} */ d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
  const ROOT = opt('--raiz', process.platform === 'win32' ? 'D:/VPS' : '/root/work');
  const JSON_OUT = args.includes('--json');
  const OUTPUT = opt('--salida', '');
  const ONE_REPO = opt('--repo', '');

  /** @type {{repo: string, ficheros: number, violaciones: any[]}[]} */
  const report = [];
  if (ONE_REPO) {
    report.push(analyzeRepo(ONE_REPO));
  } else {
    for (const base of ['projs', 'transversales']) {
      const d = join(ROOT, base);
      if (!existsSync(d)) continue;
      for (const repo of repos(d)) report.push(analyzeRepo(repo));
    }
  }

  const count = report.reduce((n, r) => r.violaciones.length, 0);

  if (JSON_OUT) {
    console.log(JSON.stringify({ raiz: ROOT, repos: report, total: count }, null, 2));
  } else {
    for (const r of report) {
      if (!r.violaciones.length) continue;
      console.log(`\n${r.repo} (${r.violaciones.length} violaciones en ${r.ficheros} ficheros)`);
      for (const v of r.violaciones) console.log(`  ${v.archivo}:${v.linea}  [${v.regla}] ${v.detalle}`);
    }
    console.log(`\nTOTAL: ${count} violaciones en ${report.length} repos`);
  }

  if (OUTPUT) {
    const md = [];
    md.push(`# Auditoría de formato (reglas 1-3 del autor, 11-dic-2026)`);
    md.push('');
    md.push(`Generado por \`agents/scripts/check-format.mjs\` (raíz \`${ROOT}\`).`);
    md.push('');
    md.push('| repo | ficheros | R1 una sentencia por línea | R2 un type por línea | R3 type en vez de interface | total |');
    md.push('|---|---|---|---|---|---|');
    for (const r of report.sort((a, b) => b.violaciones.length - a.violaciones.length)) {
      const c = (/** @type {string} */ rule) => r.violaciones.filter((v) => v.regla === rule).length;
      md.push(`| ${r.repo} | ${r.ficheros} | ${c('una-sentencia-por-linea')} | ${c('un-type-por-linea')} | ${c('type-en-vez-de-interface')} | ${r.violaciones.length} |`);
    }
    md.push('');
    md.push(`**TOTAL: ${count} violaciones.**`);
    writeFileSync(OUTPUT, md.join('\n') + '\n', 'utf8');
    console.log(`informe escrito en ${OUTPUT}`);
  }

  process.exit(count > 0 ? 1 : 0);
}
