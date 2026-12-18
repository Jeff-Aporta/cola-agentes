// store.mjs — el estado persistente en JSON, escrito de forma atómica (temporal + rename) con copia .bak.
import { readFileSync, writeFileSync, renameSync, mkdirSync, existsSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { migrateLegacy } from '../legacy-compat.mjs';

/** El estado vacío de la cola. */
export const EMPTY_STATE = () => ({
  jobs: [],
  globalPause: false,
  limit: null,
  quotas: {},
  suspensions: {},
  usage: {},
  extraNodes: [],
  removedNodes: [],
  timeWindow: null,
  sequence: 0,
});

/** El fichero de estado; el viejo (`estado.json`) se sigue leyendo (migración de idioma, 11-dic-2026). */
const STATE_FILE = 'state.json';
const LEGACY_STATE_FILE = 'estado.json';

/**
 * Crea el almacén del estado de la cola.
 * @param {string} folder - La carpeta de datos.
 * @returns {{path: string, load: () => any, save: (estado: any) => void}}
 */
export function createStore(folder) {
  mkdirSync(folder, { recursive: true });
  const path = join(folder, STATE_FILE);
  const legacyPath = join(folder, LEGACY_STATE_FILE);
  const read = (file) => ({ ...EMPTY_STATE(), ...migrateLegacy(JSON.parse(readFileSync(file, 'utf8'))) });
  function load() {
    for (const file of [path, legacyPath]) {
      if (!existsSync(file)) continue;
      try {
        return read(file);
      } catch {
        if (existsSync(file + '.bak')) return read(file + '.bak');
      }
    }
    return EMPTY_STATE();
  }
  function save(state) {
    const tmp = `${path}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(state, null, 2));
    if (existsSync(path)) copyFileSync(path, path + '.bak');
    renameSync(tmp, path);
  }
  return { path, load, save };
}
