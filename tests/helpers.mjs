// helpers.mjs — utilidades de prueba: carpeta temporal, config de ejemplo y un spawner falso (sin procesos ni red).
import { EventEmitter } from 'node:events';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadConfig } from '../src/service/config.mjs';

/**
 * Una carpeta temporal para la prueba.
 * @returns {string}
 */
export const tempFolder = () => mkdtempSync(join(tmpdir(), 'cola-prueba-'));

/**
 * La configuración de una prueba (sin datos reales, con el reloj parado).
 * @param {Record<string, unknown>} extra - Lo que se quiere cambiar.
 * @returns {any}
 */
export function testConfig(extra = {}) {
  const config = loadConfig({ path: join(tempFolder(), 'no-existe.json'), env: {} });
  return Object.assign(config, { dataDir: tempFolder(), tickMs: 1e9 }, extra);
}

/**
 * Un spawner falso: no lanza nada, solo devuelve un proceso de mentira.
 * @returns {any} El spawner (con la lista de lanzados).
 */
export function fakeSpawner() {
  const launched = [];
  const fn = (command, args, options) => {
    const child = new EventEmitter();
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    child.cmd = command;
    child.args = args;
    child.opts = options;
    child.finish = (code = 0) => child.emit('close', code);
    child.kill = () => setImmediate(() => child.emit('close', null));
    launched.push(child);
    return child;
  };
  fn.launched = launched;
  return fn;
}
