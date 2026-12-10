// config.mjs — cargador único de configuración: archivo JSON + variables de entorno, con validación y valores por defecto.
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';

export const POR_DEFECTO = {
  puerto: 4390,
  host: '127.0.0.1',
  carpetaDatos: './datos',
  tope: 2,
  tickMs: 5000,
  cotasPorDefecto: { cincoHoras: 100, semanal: 100 },
  lanzador: { comando: 'echo {brief}', unidadesPorMinuto: 1 },
  proveedores: [],
  nodos: [{ id: 'local', tipo: 'local', carpeta: '.', tope: 2, prestar: false }],
  franja: { activa: false, visible: false, desde: '21:00', hasta: '06:00', zona: 'UTC' },
  turnosPesados: { plazas: 1, enfriamientoMs: 15000, esperaMaxMs: 3600000, duracionMaxMs: 1200000 },
};

const esObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function mezclar(base, extra) {
  const r = { ...base };
  for (const [k, v] of Object.entries(extra ?? {})) r[k] = esObj(v) && esObj(base[k]) ? mezclar(base[k], v) : v;
  return r;
}

export function validar(c) {
  const errores = [];
  if (!Number.isInteger(c.puerto) || c.puerto < 0 || c.puerto > 65535) errores.push('puerto inválido');
  if (!Number.isInteger(c.tope) || c.tope < 0) errores.push('tope debe ser entero >= 0');
  if (typeof c.lanzador?.comando !== 'string' || !c.lanzador.comando.includes('{brief}')) errores.push('lanzador.comando debe incluir {brief}');
  const ids = new Set();
  for (const n of c.nodos) {
    if (!n.id) errores.push('nodo sin id');
    if (ids.has(n.id)) errores.push(`nodo duplicado: ${n.id}`);
    ids.add(n.id);
    if (!['local', 'ssh'].includes(n.tipo)) errores.push(`nodo ${n.id}: tipo debe ser local|ssh`);
    if (n.tipo === 'ssh' && !n.destino) errores.push(`nodo ${n.id}: falta destino ssh`);
  }
  const llaves = new Set();
  for (const p of c.proveedores) {
    for (const l of p.llaves ?? []) {
      if (!l.nombre) errores.push(`proveedor ${p.id}: llave sin nombre`);
      if (!/^[A-Z_][A-Z0-9_]*$/.test(l.env ?? '')) errores.push(`llave ${l.nombre}: env debe ser NOMBRE de variable de entorno`);
      if (llaves.has(l.nombre)) errores.push(`llave duplicada: ${l.nombre}`);
      llaves.add(l.nombre);
    }
  }
  return errores;
}

/** Normaliza nodos y llaves con sus valores por defecto. */
function completar(c) {
  c.nodos = c.nodos.map((n) => ({ tipo: 'local', carpeta: '.', tope: c.tope, prestar: false, ...n }));
  c.proveedores = c.proveedores.map((p) => ({
    ...p,
    llaves: (p.llaves ?? []).map((l) => ({ maxAgentes: 2, cupo5h: 300, cupoSemanal: 3000, proveedor: p.id, ...l })),
  }));
  return c;
}

export function cargarConfig({ ruta, env = process.env } = {}) {
  const archivo = ruta ?? env.COLA_CONFIG ?? './cola.config.json';
  let leido = {};
  if (existsSync(archivo)) leido = JSON.parse(readFileSync(archivo, 'utf8'));
  const c = completar(mezclar(POR_DEFECTO, leido));
  if (env.COLA_PUERTO) c.puerto = Number(env.COLA_PUERTO);
  if (env.COLA_HOST) c.host = env.COLA_HOST;
  if (env.COLA_DATOS) c.carpetaDatos = env.COLA_DATOS;
  if (env.COLA_TOPE) c.tope = Number(env.COLA_TOPE);
  const base = existsSync(archivo) ? dirname(resolve(archivo)) : process.cwd();
  c.carpetaDatos = resolve(base, c.carpetaDatos);
  c.tokenAdmin = env.COLA_ADMIN_TOKEN || null;
  const errores = validar(c);
  if (errores.length) throw new Error(`config inválida: ${errores.join('; ')}`);
  return c;
}

export const todasLasLlaves = (c) => c.proveedores.flatMap((p) => p.llaves);
