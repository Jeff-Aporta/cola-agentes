// config.mjs — el cargador único de configuración: el archivo JSON + las variables de entorno, con validación
// y valores por defecto. Las claves viejas (español) se siguen leyendo: la migración de idioma (11-dic-2026).
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { migrateLegacy, readEnv } from '../legacy-compat.mjs';

/** Los valores por defecto de la cola. */
export const DEFAULTS = {
  port: 4390,
  host: '127.0.0.1',
  dataDir: './datos',
  limit: 2,
  tickMs: 5000,
  defaultQuotas: { fiveHours: 100, weekly: 100 },
  launcher: { command: 'echo {brief}', unitsPerMinute: 1 },
  providers: [],
  nodes: [{ id: 'local', type: 'local', folder: '.', limit: 2, lend: false }],
  timeWindow: { active: false, visible: false, from: '21:00', to: '06:00', zone: 'UTC' },
  heavyTurns: { slots: 1, cooldownMs: 15000, maxWaitMs: 3600000, maxDurationMs: 1200000 },
};

/** El archivo de configuración; el viejo (`cola.config.json`) se sigue leyendo. */
const CONFIG_FILE = './queue.config.json';
const LEGACY_CONFIG_FILE = './cola.config.json';

/**
 * Si el valor es un objeto (y no un array).
 * @param {unknown} value
 * @returns {boolean}
 */
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

/**
 * Mezcla dos objetos (el segundo gana), en profundidad.
 * @param {Record<string, any>} base
 * @param {Record<string, any>} extra
 * @returns {Record<string, any>}
 */
function merge(base, extra) {
  const result = { ...base };
  for (const [key, value] of Object.entries(extra ?? {})) result[key] = isObject(value) && isObject(base[key]) ? merge(base[key], value) : value;
  return result;
}

/**
 * Valida la configuración.
 * @param {any} config
 * @returns {string[]} Los errores (vacío si todo está bien).
 */
export function validate(config) {
  const errors = [];
  if (!Number.isInteger(config.port) || config.port < 0 || config.port > 65535) errors.push('port inválido');
  if (!Number.isInteger(config.limit) || config.limit < 0) errors.push('limit debe ser entero >= 0');
  if (typeof config.launcher?.command !== 'string' || !config.launcher.command.includes('{brief}')) errors.push('launcher.command debe incluir {brief}');
  const ids = new Set();
  for (const node of config.nodes) {
    if (!node.id) errors.push('nodo sin id');
    if (ids.has(node.id)) errors.push(`nodo duplicado: ${node.id}`);
    ids.add(node.id);
    if (!['local', 'ssh'].includes(node.type)) errors.push(`nodo ${node.id}: type debe ser local|ssh`);
    if (node.type === 'ssh' && !node.target) errors.push(`nodo ${node.id}: falta target ssh`);
  }
  const keys = new Set();
  for (const provider of config.providers) {
    for (const key of provider.keys ?? []) {
      if (!key.name) errors.push(`proveedor ${provider.id}: llave sin nombre`);
      if (!/^[A-Z_][A-Z0-9_]*$/.test(key.env ?? '')) errors.push(`llave ${key.name}: env debe ser NOMBRE de variable de entorno`);
      if (keys.has(key.name)) errors.push(`llave duplicada: ${key.name}`);
      keys.add(key.name);
    }
  }
  return errors;
}

/**
 * Normaliza los nodos y las llaves con sus valores por defecto.
 * @param {any} config
 * @returns {any} La configuración normalizada.
 */
function complete(config) {
  config.nodes = config.nodes.map((node) => ({ type: 'local', folder: '.', limit: config.limit, lend: false, ...node }));
  config.providers = config.providers.map((provider) => ({
    ...provider,
    keys: (provider.keys ?? []).map((key) => ({ maxAgents: 2, quota5h: 300, quotaWeekly: 3000, provider: provider.id, ...key })),
  }));
  return config;
}

/**
 * Carga la configuración: el archivo + el entorno, con validación.
 * @param {{path?: string, env?: Record<string, string | undefined>}} options
 * @returns {any} La configuración.
 */
export function loadConfig({ path, env = process.env } = {}) {
  const configured = path ?? readEnv(env, 'COLA_CONFIG') ?? CONFIG_FILE;
  const legacy = path ?? readEnv(env, 'COLA_CONFIG') ?? LEGACY_CONFIG_FILE;
  const file = existsSync(configured) ? configured : legacy;
  let read = {};
  if (existsSync(file)) read = migrateLegacy(JSON.parse(readFileSync(file, 'utf8')));
  const config = complete(merge(DEFAULTS, read));
  const port = readEnv(env, 'COLA_PORT', 'COLA_PUERTO');
  if (port) config.port = Number(port);
  const host = readEnv(env, 'COLA_HOST');
  if (host) config.host = host;
  const dataDir = readEnv(env, 'COLA_DATA_DIR', 'COLA_DATOS');
  if (dataDir) config.dataDir = dataDir;
  const limit = readEnv(env, 'COLA_LIMIT', 'COLA_TOPE');
  if (limit) config.limit = Number(limit);
  const base = existsSync(file) ? dirname(resolve(file)) : process.cwd();
  config.dataDir = resolve(base, config.dataDir);
  config.adminToken = readEnv(env, 'COLA_ADMIN_TOKEN') ?? null;
  const errors = validate(config);
  if (errors.length) throw new Error(`config inválida: ${errors.join('; ')}`);
  return config;
}

/**
 * Todas las llaves de todos los proveedores.
 * @param {any} config
 * @returns {any[]}
 */
export const allKeys = (config) => config.providers.flatMap((provider) => provider.keys);
