#!/usr/bin/env node
// salud-api.mjs — el caso base de salud de la API de la cola (uno por argumento).
// Arranca la API en un puerto efimero con los datos en una carpeta temporal (hermetico: no toca
// el estado real, no abre puertos fijos y no lanza procesos) y comprueba UN invariante:
//   panel    → GET / devuelve el panel (la vista del plugin, con su tag <cola-panel>)
//   estado   → GET /state.json devuelve el estado de la cola (trabajos, nodos, llaves, limite)
//   rutas    → GET /api devuelve el catalogo de rutas (el contrato de la API)
//   encolado → POST /queue encola un trabajo y ese trabajo aparece en el estado
// Salida: codigo 0 si el invariante se cumple, 1 si no. El detalle va por la salida estandar.
import { EventEmitter } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadConfig } from '../../src/service/config.mjs';
import { createManager } from '../../src/queue/manager.mjs';
import { createServer } from '../../src/service/server.mjs';

/** Los casos base que este script sabe comprobar. */
export const CASOS = ['panel', 'estado', 'rutas', 'encolado'];

/**
 * Un spawner falso: el chequeo de salud NO lanza procesos (solo mira la API).
 * @returns {any} La funcion de lanzamiento.
 */
function spawnerFalso() {
  const lanzar = () => {
    const hijo = new EventEmitter();
    hijo.stdout = new EventEmitter();
    hijo.stderr = new EventEmitter();
    hijo.kill = () => hijo.emit('close', null);
    return hijo;
  };
  return lanzar;
}

/**
 * Arranca la API en un puerto efimero (los datos, en una carpeta temporal).
 * @returns {Promise<{base: string, manager: any, server: any, datos: string}>} La API viva.
 */
async function arrancar() {
  const datos = mkdtempSync(join(tmpdir(), 'cola-salud-'));
  const config = loadConfig({ path: join(datos, 'no-existe.json'), env: {} });
  Object.assign(config, { port: 0, host: '127.0.0.1', dataDir: datos, tickMs: 1e9 });
  const manager = createManager(config, { spawner: spawnerFalso() });
  const server = createServer(manager);
  await new Promise((ok) => server.listen(config.port, config.host, ok));
  const puerto = server.address().port;
  return { base: `http://127.0.0.1:${puerto}`, manager, server, datos };
}

/**
 * El caso pedido: comprueba UN invariante de la API viva.
 * @param {string} caso - El caso base.
 * @param {string} base - La base de la API.
 * @returns {Promise<{ok: boolean, detalle: string}>} El resultado del caso.
 */
async function comprobar(caso, base) {
  if (caso === 'panel') {
    const res = await fetch(`${base}/`);
    const cuerpo = await res.text();
    const conPanel = cuerpo.includes('<cola-panel>');
    return { ok: res.status === 200 && conPanel, detalle: `http=${res.status} con el panel=${conPanel}` };
  }
  if (caso === 'estado') {
    const res = await fetch(`${base}/state.json`);
    const doc = await res.json();
    const bien = Array.isArray(doc.jobs) && Array.isArray(doc.nodes) && Array.isArray(doc.keys) && typeof doc.limit === 'number';
    return { ok: res.status === 200 && bien, detalle: `http=${res.status} con el estado=${bien}` };
  }
  if (caso === 'rutas') {
    const res = await fetch(`${base}/api`);
    const doc = await res.json();
    const encola = doc.some((ruta) => ruta.method === 'POST' && ruta.path === '/queue');
    const estado = doc.some((ruta) => ruta.method === 'GET' && ruta.path === '/state.json');
    return { ok: res.status === 200 && encola && estado, detalle: `http=${res.status} con /queue=${encola} y /state.json=${estado}` };
  }
  const res = await fetch(`${base}/queue`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ brief: 'chequeo de salud', priority: 1 }) });
  const doc = await res.json();
  const estado = await (await fetch(`${base}/state.json`)).json();
  const enCola = estado.jobs.some((job) => job.id === doc.id);
  return { ok: res.status === 200 && typeof doc.id === 'string' && enCola, detalle: `http=${res.status} encolado=${doc.id ?? 'sin id'} en el estado=${enCola}` };
}

const caso = process.argv[2] ?? '';
if (!CASOS.includes(caso)) {
  console.error(`uso: node agents/scripts/salud-api.mjs <${CASOS.join('|')}>`);
  process.exit(2);
}

const api = await arrancar();
let resultado = { ok: false, detalle: 'el caso no se pudo comprobar' };
try {
  resultado = await comprobar(caso, api.base);
} catch (error) {
  resultado = { ok: false, detalle: error instanceof Error ? error.message : String(error) };
}
api.manager.shutdown();
api.server.close();
rmSync(api.datos, { recursive: true, force: true });
console.log(`[salud] ${caso}: ${resultado.ok ? 'verde' : 'rojo'} (${resultado.detalle})`);
process.exit(resultado.ok ? 0 : 1);
