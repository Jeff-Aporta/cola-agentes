import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as tick } from 'node:timers/promises';
import { crearGestor } from '../src/gestor.mjs';
import { crearServidor } from '../src/servidor.mjs';
import { encolar } from '../src/cola.mjs';
import { configPrueba, spawnerFalso } from './ayuda.mjs';

const llaves = [{ id: 'p', llaves: [{ nombre: 'k1', env: 'K1', proveedor: 'p', maxAgentes: 1, cupo5h: 10, cupoSemanal: 100 }, { nombre: 'k2', env: 'K2', proveedor: 'p', maxAgentes: 1, cupo5h: 10, cupoSemanal: 100 }] }];

test('gestor: tope global, llave por agente y dependencias', async () => {
  const sp = spawnerFalso();
  const g = crearGestor(configPrueba({ tope: 2, proveedores: llaves, nodos: [{ id: 'local', tipo: 'local', carpeta: '.', tope: 5 }] }), { spawner: sp });
  const a = encolar(g.estado, { brief: 'a' });
  encolar(g.estado, { brief: 'b' });
  encolar(g.estado, { brief: 'c', depende: [a.id] });
  g.ciclo();
  assert.equal(sp.lanzados.length, 2);
  assert.match(sp.lanzados[0].cmd, /'a'/);
  sp.lanzados[0].terminar(0);
  assert.equal(a.estado, 'hecho');
  assert.equal(sp.lanzados.length, 3);
  assert.match(sp.lanzados[2].cmd, /'c'/);
  g.parar();
});

test('gestor: pausa global detiene y suspender llave aparca', async () => {
  const sp = spawnerFalso();
  const g = crearGestor(configPrueba({ proveedores: llaves }), { spawner: sp });
  const a = encolar(g.estado, { brief: 'a' });
  g.ciclo();
  assert.equal(a.estado, 'corriendo');
  g.estado.suspensiones[a.llave] = { estado: 'suspendida', manual: true };
  g.estado.suspensiones[a.llave === 'k1' ? 'k2' : 'k1'] = { estado: 'suspendida', manual: true };
  g.ciclo();
  assert.equal(a.estado, 'suspendido');
  await tick();
  g.estado.suspensiones = {};
  g.pausarGlobal(true);
  assert.equal(a.estado, 'en-cola');
  g.pausarGlobal(false);
  assert.equal(a.estado, 'corriendo');
  g.parar();
});

async function conServidor(extra, fn) {
  const g = crearGestor(configPrueba({ proveedores: llaves, ...extra }), { spawner: spawnerFalso() });
  const s = crearServidor(g);
  await new Promise((ok) => s.listen(0, '127.0.0.1', ok));
  const base = `http://127.0.0.1:${s.address().port}`;
  try {
    await fn(base, g);
  } finally {
    g.parar();
    s.closeAllConnections?.();
    s.close();
  }
}

test('servidor: /estado.json 200, API y SSE', () =>
  conServidor({}, async (base) => {
    const r = await fetch(base + '/estado.json');
    assert.equal(r.status, 200);
    const e = await r.json();
    assert.equal(e.llaves.length, 2);
    assert.equal(e.franja, null);
    const post = (ruta, b) => fetch(base + ruta, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
    assert.equal((await post('/tope', { tope: 0 })).status, 200);
    const t = await (await post('/cola', { brief: 'x', prioridad: 2 })).json();
    assert.equal(t.estado, 'en-cola');
    assert.equal((await post(`/cola/${t.id}/prioridad`, { prioridad: 7 })).status, 200);
    assert.equal((await post('/llaves/k1/cota', { cincoHoras: 40 })).status, 200);
    assert.equal((await post('/llaves/k1/suspender', {})).status, 200);
    assert.equal((await post('/llaves/zz/suspender', {})).status, 400);
    assert.equal((await post('/nodos', { id: 'r', tipo: 'ssh', destino: 'u@h.example' })).status, 200);
    assert.equal((await post('/nodos/r/baja', {})).status, 200);
    assert.equal((await post('/franja', { activa: true })).status, 400);
    const e2 = await (await fetch(base + '/estado.json')).json();
    assert.equal(e2.tope, 0);
    assert.equal(e2.llaves[0].cota.cincoHoras, 40);
    assert.equal(e2.trabajos[0].prioridad, 7);
    const sse = await fetch(base + '/eventos');
    assert.equal(sse.headers.get('content-type'), 'text/event-stream');
    const lector = sse.body.getReader();
    const { value } = await lector.read();
    assert.match(new TextDecoder().decode(value), /^data: /);
    await lector.cancel();
    assert.equal((await fetch(base + '/')).status, 200);
  }));

test('servidor: token admin exigido en POST', () =>
  conServidor({ tokenAdmin: 'secreto-de-prueba' }, async (base) => {
    assert.equal((await fetch(base + '/estado.json')).status, 200);
    const sin = await fetch(base + '/pausa', { method: 'POST', body: '{}' });
    assert.equal(sin.status, 401);
    const con = await fetch(base + '/pausa', { method: 'POST', headers: { authorization: `Bearer ${'secreto-de-prueba'}` }, body: '{"pausa":true}' });
    assert.equal(con.status, 200);
  }));
