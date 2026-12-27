// server.mjs — la API HTTP (JSON), el flujo SSE y el panel web. Si COLA_ADMIN_TOKEN está definido, todo POST
// lo exige en la cabecera Authorization: Bearer <token> (o X-Queue-Token).
import { createServer as createHttpServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { extname } from 'node:path';
import { timingSafeEqual } from 'node:crypto';
import { enqueue, withdraw, pause, resume, changePriority } from '../queue/queue.mjs';
import { setQuota, suspend, resumeKey, recordUsage } from '../limits/quotas.mjs';
import { testConnection } from '../execution/nodes.mjs';
import { migrateLegacy } from '../legacy-compat.mjs';

const PANEL = new URL('../../view/panel/index.html', import.meta.url);
const PUBLISHED = new URL('../../dist/cdn/', import.meta.url);
const TYPES = { '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8' };

/** Las rutas de la API (las nuevas, en inglés). */
export const ROUTES = [
  ['GET', '/', 'Panel web'],
  ['GET', '/state.json', 'Estado completo (cola, nodos, llaves, límite, pausa)'],
  ['GET', '/events', 'Flujo SSE con el estado en cada cambio'],
  ['GET', '/api', 'Esta lista de rutas'],
  ['GET', '/dist/cdn/*', 'Los módulos publicados del plugin (los que carga la vista)'],
  ['POST', '/queue', '{brief, priority?, dependsOn?[], node?, provider?, folder?} → encola'],
  ['POST', '/queue/:id/withdraw', 'Retira un trabajo'],
  ['POST', '/queue/:id/pause', 'Pausa un trabajo (detiene si corre)'],
  ['POST', '/queue/:id/resume', 'Devuelve el trabajo a la cola'],
  ['POST', '/queue/:id/priority', '{priority}'],
  ['POST', '/limit', '{limit} agentes en paralelo'],
  ['POST', '/pause', '{pause: true|false} pausa global'],
  ['POST', '/keys/:name/quota', '{fiveHours?, weekly?} en % del cupo'],
  ['POST', '/keys/:name/suspend', '{reason?}'],
  ['POST', '/keys/:name/resume', '{force?}'],
  ['POST', '/keys/:name/usage', '{units} registra uso externo'],
  ['POST', '/nodes', '{id, type: local|ssh, target?, sshKey?, folder?, limit?, lend?} alta'],
  ['POST', '/nodes/:id/remove', 'Baja de un nodo'],
  ['POST', '/nodes/:id/test', 'Prueba de conexión'],
  ['POST', '/time-window', '{active?, from?, to?, zone?} (solo si config.timeWindow.visible)'],
];

/**
 * Las rutas viejas (en español): siguen funcionando durante el periodo de gracia (se retiran en la Ola 6).
 * Cada una apunta a su ruta nueva.
 */
export const DEPRECATED_ROUTES = [
  ['GET', '/estado.json', '/state.json'],
  ['GET', '/eventos', '/events'],
  ['POST', '/cola', '/queue'],
  ['POST', '/cola/:id/retirar', '/queue/:id/withdraw'],
  ['POST', '/cola/:id/pausar', '/queue/:id/pause'],
  ['POST', '/cola/:id/reanudar', '/queue/:id/resume'],
  ['POST', '/cola/:id/prioridad', '/queue/:id/priority'],
  ['POST', '/tope', '/limit'],
  ['POST', '/pausa', '/pause'],
  ['POST', '/llaves/:name/cota', '/keys/:name/quota'],
  ['POST', '/llaves/:name/suspender', '/keys/:name/suspend'],
  ['POST', '/llaves/:name/reanudar', '/keys/:name/resume'],
  ['POST', '/llaves/:name/uso', '/keys/:name/usage'],
  ['POST', '/nodos', '/nodes'],
  ['POST', '/nodos/:id/baja', '/nodes/:id/remove'],
  ['POST', '/nodos/:id/probar', '/nodes/:id/test'],
  ['POST', '/franja', '/time-window'],
];

/** Las rutas GET viejas: cada una es alias de su ruta nueva. */
const GET_ALIASES = Object.fromEntries(DEPRECATED_ROUTES.filter(([method]) => method === 'GET').map(([, old, current]) => [old, current]));

/**
 * Si la petición lleva el token de administración.
 * @param {any} req
 * @param {string | null | undefined} token
 * @returns {boolean}
 */
function authorized(req, token) {
  if (!token) return true;
  const header = req.headers.authorization?.replace(/^Bearer\s+/i, '') ?? req.headers['x-queue-token'] ?? req.headers['x-cola-token'] ?? '';
  const given = Buffer.from(String(header));
  const expected = Buffer.from(token);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * Lee el cuerpo JSON de la petición (las claves viejas se migran a las nuevas).
 * @param {any} req
 * @returns {Promise<any>}
 */
async function readBody(req) {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 1e6) throw new Error('cuerpo demasiado grande');
  }
  return migrateLegacy(raw ? JSON.parse(raw) : {});
}

/**
 * Crea el servidor de la cola (la API, el flujo de eventos y el panel).
 * @param {any} manager - El gestor de la cola.
 * @returns {any} El servidor HTTP.
 */
export function createServer(manager) {
  const { config, state } = manager;
  const clients = new Set();
  manager.events.on('change', (event) => {
    for (const client of clients) client.write(`data: ${JSON.stringify(event)}\n\n`);
  });

  const actions = {
    'POST /queue': (body) => enqueue(state, body),
    'POST /queue/:id/withdraw': (body, params) => {
      const job = manager.find(params.id);
      if (job?.status === 'corriendo') manager.stop(job, 'retirado');
      return withdraw(state, params.id);
    },
    'POST /queue/:id/pause': (body, params) => {
      const job = manager.find(params.id);
      if (job?.status === 'corriendo') manager.stop(job, 'pausado');
      return pause(state, params.id);
    },
    'POST /queue/:id/resume': (body, params) => resume(state, params.id),
    'POST /queue/:id/priority': (body, params) => changePriority(state, params.id, body.priority),
    'POST /limit': (body) => {
      const limit = Number(body.limit);
      if (!Number.isInteger(limit) || limit < 0) throw new Error('límite inválido');
      state.limit = limit;
      return { limit };
    },
    'POST /pause': (body) => {
      manager.pauseAll(!!body.pause);
      return { pause: state.globalPause };
    },
    'POST /keys/:name/quota': (body, params) => setQuota(state, requireKey(params.name), body),
    'POST /keys/:name/suspend': (body, params) => suspend(state, requireKey(params.name), body.reason),
    'POST /keys/:name/resume': (body, params) => resumeKey(state, requireKey(params.name), { force: !!body.force }),
    'POST /keys/:name/usage': (body, params) => recordUsage(state, requireKey(params.name), body.units),
    'POST /nodes': (body) => {
      const node = { type: 'local', folder: '.', limit: config.limit, lend: false, ...body };
      if (!node.id || !['local', 'ssh'].includes(node.type) || (node.type === 'ssh' && !node.target)) throw new Error('nodo inválido');
      if (manager.nodes().some((candidate) => candidate.id === node.id)) throw new Error('nodo ya existe');
      state.removedNodes = state.removedNodes.filter((id) => id !== node.id);
      if (!config.nodes.some((candidate) => candidate.id === node.id)) state.extraNodes.push(node);
      return node;
    },
    'POST /nodes/:id/remove': (body, params) => {
      state.extraNodes = state.extraNodes.filter((id) => id !== params.id);
      if (config.nodes.some((candidate) => candidate.id === params.id)) state.removedNodes.push(params.id);
      return { removed: params.id };
    },
    'POST /nodes/:id/test': async (body, params) => {
      const node = manager.nodes().find((candidate) => candidate.id === params.id);
      if (!node) throw new Error('nodo inexistente');
      return testConnection(node);
    },
    'POST /time-window': (body) => {
      if (!config.timeWindow.visible) throw new Error('franja deshabilitada en la configuración');
      state.timeWindow = { ...(state.timeWindow ?? {}), ...body };
      return state.timeWindow;
    },
  };

  // Las rutas viejas (deprecadas) atienden a las mismas acciones que las nuevas.
  for (const [method, oldPath, currentPath] of DEPRECATED_ROUTES) {
    if (method !== 'POST') continue;
    actions[`${method} ${oldPath}`] = actions[`${method} ${currentPath}`];
  }

  /**
   * Exige que la llave exista.
   * @param {string} name
   * @returns {string} El nombre de la llave.
   */
  function requireKey(name) {
    if (!manager.keys().some((key) => key.name === name)) throw new Error('llave inexistente');
    return name;
  }

  /**
   * Busca la acción que atiende a una ruta.
   * @param {string} method
   * @param {string} path
   * @returns {[Function, Record<string, string>] | null}
   */
  function match(method, path) {
    for (const key of Object.keys(actions)) {
      const [verb, pattern] = key.split(' ');
      if (verb !== method) continue;
      const expected = pattern.split('/');
      const actual = path.split('/');
      if (expected.length !== actual.length) continue;
      const params = {};
      if (expected.every((part, index) => (part.startsWith(':') ? ((params[part.slice(1)] = decodeURIComponent(actual[index])), true) : part === actual[index]))) return [actions[key], params];
    }
    return null;
  }

  /**
   * Responde con JSON.
   * @param {any} res
   * @param {number} code
   * @param {any} data
   */
  const sendJson = (res, code, data) => {
    res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    res.end(JSON.stringify(data ?? { ok: true }));
  };

  return createHttpServer(async (req, res) => {
    const requested = new URL(req.url, 'http://x').pathname;
    const path = GET_ALIASES[requested] ?? requested;
    try {
      if (req.method === 'GET' && path === '/') {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        return res.end(readFileSync(PANEL));
      }
      if (req.method === 'GET' && path.startsWith('/dist/cdn/')) {
        const relative = decodeURIComponent(path.slice('/dist/cdn/'.length));
        const target = new URL(relative, PUBLISHED);
        if (!target.href.startsWith(PUBLISHED.href)) throw new Error('ruta fuera del publicado');
        const type = TYPES[extname(target.pathname)] ?? 'application/octet-stream';
        res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' });
        return res.end(readFileSync(target));
      }
      if (req.method === 'GET' && path === '/state.json') return sendJson(res, 200, { ...manager.snapshot(), secure: !!config.adminToken });
      if (req.method === 'GET' && path === '/api') return sendJson(res, 200, ROUTES.map(([method, route, description]) => ({ method, path: route, description })));
      if (req.method === 'GET' && path === '/events') {
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
        res.write(`data: ${JSON.stringify(manager.snapshot())}\n\n`);
        clients.add(res);
        req.on('close', () => clients.delete(res));
        return;
      }
      const matched = match(req.method, path);
      if (!matched) return sendJson(res, 404, { error: 'ruta no encontrada' });
      if (!authorized(req, config.adminToken)) return sendJson(res, 401, { error: 'token requerido' });
      const result = await matched[0](await readBody(req), matched[1]);
      manager.cycle();
      return sendJson(res, 200, result);
    } catch (error) {
      return sendJson(res, 400, { error: error.message });
    }
  });
}
