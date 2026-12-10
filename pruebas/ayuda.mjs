// ayuda.mjs — utilidades de prueba: carpeta temporal, config de ejemplo y un spawner falso (sin procesos ni red).
import { EventEmitter } from 'node:events';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cargarConfig } from '../src/config.mjs';

export const carpetaTemporal = () => mkdtempSync(join(tmpdir(), 'cola-prueba-'));

export function configPrueba(extra = {}) {
  const c = cargarConfig({ ruta: join(carpetaTemporal(), 'no-existe.json'), env: {} });
  return Object.assign(c, { carpetaDatos: carpetaTemporal(), tickMs: 1e9 }, extra);
}

export function spawnerFalso() {
  const lanzados = [];
  const fn = (cmd, args, opts) => {
    const p = new EventEmitter();
    p.stdout = new EventEmitter();
    p.stderr = new EventEmitter();
    p.cmd = cmd;
    p.args = args;
    p.opts = opts;
    p.terminar = (codigo = 0) => p.emit('close', codigo);
    p.kill = () => setImmediate(() => p.emit('close', null));
    lanzados.push(p);
    return p;
  };
  fn.lanzados = lanzados;
  return fn;
}
