// almacen.mjs — estado persistente en JSON, escrito de forma atómica (temporal + rename) con copia .bak.
import { readFileSync, writeFileSync, renameSync, mkdirSync, existsSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';

export const ESTADO_VACIO = () => ({
  trabajos: [],
  pausaGlobal: false,
  tope: null,
  cotas: {},
  suspensiones: {},
  uso: {},
  nodosExtra: [],
  nodosBaja: [],
  franja: null,
  secuencia: 0,
});

export function crearAlmacen(carpeta) {
  mkdirSync(carpeta, { recursive: true });
  const ruta = join(carpeta, 'estado.json');
  const leer = (r) => ({ ...ESTADO_VACIO(), ...JSON.parse(readFileSync(r, 'utf8')) });
  function cargar() {
    if (!existsSync(ruta)) return ESTADO_VACIO();
    try {
      return leer(ruta);
    } catch {
      if (existsSync(ruta + '.bak')) return leer(ruta + '.bak');
      return ESTADO_VACIO();
    }
  }
  function guardar(estado) {
    const tmp = `${ruta}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(estado, null, 2));
    if (existsSync(ruta)) copyFileSync(ruta, ruta + '.bak');
    renameSync(tmp, ruta);
  }
  return { ruta, cargar, guardar };
}
