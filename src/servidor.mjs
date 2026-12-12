// servidor.mjs — API HTTP (JSON), flujo SSE y panel web. Si COLA_ADMIN_TOKEN está definido, todo POST lo exige
// en la cabecera Authorization: Bearer <token> (o X-Cola-Token).
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { extname } from 'node:path';
import { timingSafeEqual } from 'node:crypto';
import { encolar, retirar, pausar, reanudar, cambiarPrioridad } from './cola.mjs';
import { ponerCota, suspender, reanudarLlave, registrarUso } from './cotas.mjs';
import { probarConexion } from './nodos.mjs';

const PANEL = new URL('../view/panel/index.html', import.meta.url);
const PUBLICO = new URL('../dist/cdn/', import.meta.url);
const TIPOS = { '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8' };

export const RUTAS = [
  ['GET', '/', 'Panel web'],
  ['GET', '/estado.json', 'Estado completo (cola, nodos, llaves, tope, pausa)'],
  ['GET', '/eventos', 'Flujo SSE con el estado en cada cambio'],
  ['GET', '/api', 'Esta lista de rutas'],
  ['GET', '/dist/cdn/*', 'Los módulos publicados del plugin (los que carga la vista)'],
  ['POST', '/cola', '{brief, prioridad?, depende?[], nodo?, proveedor?, carpeta?} → encola'],
  ['POST', '/cola/:id/retirar', 'Retira un trabajo'],
  ['POST', '/cola/:id/pausar', 'Pausa un trabajo (detiene si corre)'],
  ['POST', '/cola/:id/reanudar', 'Devuelve el trabajo a la cola'],
  ['POST', '/cola/:id/prioridad', '{prioridad}'],
  ['POST', '/tope', '{tope} agentes en paralelo'],
  ['POST', '/pausa', '{pausa: true|false} pausa global'],
  ['POST', '/llaves/:nombre/cota', '{cincoHoras?, semanal?} en % del cupo'],
  ['POST', '/llaves/:nombre/suspender', '{motivo?}'],
  ['POST', '/llaves/:nombre/reanudar', '{forzar?}'],
  ['POST', '/llaves/:nombre/uso', '{unidades} registra uso externo'],
  ['POST', '/nodos', '{id, tipo: local|ssh, destino?, llaveSsh?, carpeta?, tope?, prestar?} alta'],
  ['POST', '/nodos/:id/baja', 'Baja de un nodo'],
  ['POST', '/nodos/:id/probar', 'Prueba de conexión'],
  ['POST', '/franja', '{activa?, desde?, hasta?, zona?} (solo si config.franja.visible)'],
];

function autorizado(req, token) {
  if (!token) return true;
  const h = req.headers.authorization?.replace(/^Bearer\s+/i, '') ?? req.headers['x-cola-token'] ?? '';
  const a = Buffer.from(String(h));
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function cuerpo(req) {
  let s = '';
  for await (const c of req) {
    s += c;
    if (s.length > 1e6) throw new Error('cuerpo demasiado grande');
  }
  return s ? JSON.parse(s) : {};
}

export function crearServidor(gestor) {
  const { config, estado } = gestor;
  const clientes = new Set();
  gestor.eventos.on('cambio', (e) => {
    for (const r of clientes) r.write(`data: ${JSON.stringify(e)}\n\n`);
  });

  const acciones = {
    'POST /cola': (b) => encolar(estado, b),
    'POST /cola/:id/retirar': (b, p) => {
      const t = gestor.buscar(p.id);
      if (t?.estado === 'corriendo') gestor.detener(t, 'retirado');
      return retirar(estado, p.id);
    },
    'POST /cola/:id/pausar': (b, p) => {
      const t = gestor.buscar(p.id);
      if (t?.estado === 'corriendo') gestor.detener(t, 'pausado');
      return pausar(estado, p.id);
    },
    'POST /cola/:id/reanudar': (b, p) => reanudar(estado, p.id),
    'POST /cola/:id/prioridad': (b, p) => cambiarPrioridad(estado, p.id, b.prioridad),
    'POST /tope': (b) => {
      const n = Number(b.tope);
      if (!Number.isInteger(n) || n < 0) throw new Error('tope inválido');
      estado.tope = n;
      return { tope: n };
    },
    'POST /pausa': (b) => {
      gestor.pausarGlobal(!!b.pausa);
      return { pausa: estado.pausaGlobal };
    },
    'POST /llaves/:nombre/cota': (b, p) => ponerCota(estado, existeLlave(p.nombre), b),
    'POST /llaves/:nombre/suspender': (b, p) => suspender(estado, existeLlave(p.nombre), b.motivo),
    'POST /llaves/:nombre/reanudar': (b, p) => reanudarLlave(estado, existeLlave(p.nombre), { forzar: !!b.forzar }),
    'POST /llaves/:nombre/uso': (b, p) => registrarUso(estado, existeLlave(p.nombre), b.unidades),
    'POST /nodos': (b) => {
      const n = { tipo: 'local', carpeta: '.', tope: config.tope, prestar: false, ...b };
      if (!n.id || !['local', 'ssh'].includes(n.tipo) || (n.tipo === 'ssh' && !n.destino)) throw new Error('nodo inválido');
      if (gestor.nodos().some((x) => x.id === n.id)) throw new Error('nodo ya existe');
      estado.nodosBaja = estado.nodosBaja.filter((x) => x !== n.id);
      if (!config.nodos.some((x) => x.id === n.id)) estado.nodosExtra.push(n);
      return n;
    },
    'POST /nodos/:id/baja': (b, p) => {
      estado.nodosExtra = estado.nodosExtra.filter((x) => x.id !== p.id);
      if (config.nodos.some((x) => x.id === p.id)) estado.nodosBaja.push(p.id);
      return { baja: p.id };
    },
    'POST /nodos/:id/probar': async (b, p) => {
      const n = gestor.nodos().find((x) => x.id === p.id);
      if (!n) throw new Error('nodo inexistente');
      return probarConexion(n);
    },
    'POST /franja': (b) => {
      if (!config.franja.visible) throw new Error('franja deshabilitada en la configuración');
      estado.franja = { ...(estado.franja ?? {}), ...b };
      return estado.franja;
    },
  };

  function existeLlave(nombre) {
    if (!gestor.llaves().some((l) => l.nombre === nombre)) throw new Error('llave inexistente');
    return nombre;
  }

  function casar(metodo, ruta) {
    for (const clave of Object.keys(acciones)) {
      const [m, patron] = clave.split(' ');
      if (m !== metodo) continue;
      const a = patron.split('/');
      const r = ruta.split('/');
      if (a.length !== r.length) continue;
      const params = {};
      if (a.every((s, i) => (s.startsWith(':') ? ((params[s.slice(1)] = decodeURIComponent(r[i])), true) : s === r[i]))) return [acciones[clave], params];
    }
    return null;
  }

  const json = (res, codigo, dato) => {
    res.writeHead(codigo, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    res.end(JSON.stringify(dato ?? { ok: true }));
  };

  return createServer(async (req, res) => {
    const ruta = new URL(req.url, 'http://x').pathname;
    try {
      if (req.method === 'GET' && ruta === '/') {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        return res.end(readFileSync(PANEL));
      }
      if (req.method === 'GET' && ruta.startsWith('/dist/cdn/')) {
        const relativo = decodeURIComponent(ruta.slice('/dist/cdn/'.length));
        const destino = new URL(relativo, PUBLICO);
        if (!destino.href.startsWith(PUBLICO.href)) throw new Error('ruta fuera del publicado');
        const tipo = TIPOS[extname(destino.pathname)] ?? 'application/octet-stream';
        res.writeHead(200, { 'content-type': tipo, 'cache-control': 'no-store' });
        return res.end(readFileSync(destino));
      }
      if (req.method === 'GET' && ruta === '/estado.json') return json(res, 200, { ...gestor.instantanea(), seguro: !!config.tokenAdmin });
      if (req.method === 'GET' && ruta === '/api') return json(res, 200, RUTAS.map(([metodo, r, descripcion]) => ({ metodo, ruta: r, descripcion })));
      if (req.method === 'GET' && ruta === '/eventos') {
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
        res.write(`data: ${JSON.stringify(gestor.instantanea())}\n\n`);
        clientes.add(res);
        req.on('close', () => clientes.delete(res));
        return;
      }
      const casado = casar(req.method, ruta);
      if (!casado) return json(res, 404, { error: 'ruta no encontrada' });
      if (!autorizado(req, config.tokenAdmin)) return json(res, 401, { error: 'token requerido' });
      const r = await casado[0](await cuerpo(req), casado[1]);
      gestor.ciclo();
      return json(res, 200, r);
    } catch (e) {
      return json(res, 400, { error: e.message });
    }
  });
}
