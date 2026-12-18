import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as tick } from 'node:timers/promises';
import { createManager } from '../src/queue/manager.mjs';
import { createServer } from '../src/service/server.mjs';
import { enqueue } from '../src/queue/queue.mjs';
import { testConfig, fakeSpawner } from './helpers.mjs';

const keys = [{ id: 'p', keys: [{ name: 'k1', env: 'K1', provider: 'p', maxAgents: 1, quota5h: 10, quotaWeekly: 100 }, { name: 'k2', env: 'K2', provider: 'p', maxAgents: 1, quota5h: 10, quotaWeekly: 100 }] }];

test('gestor: tope global, llave por agente y dependencias', async () => {
  const spawner = fakeSpawner();
  const manager = createManager(testConfig({ limit: 2, providers: keys, nodes: [{ id: 'local', type: 'local', folder: '.', limit: 5 }] }), { spawner });
  const a = enqueue(manager.state, { brief: 'a' });
  enqueue(manager.state, { brief: 'b' });
  enqueue(manager.state, { brief: 'c', dependsOn: [a.id] });
  manager.cycle();
  assert.equal(spawner.launched.length, 2);
  assert.match(spawner.launched[0].cmd, /'a'/);
  spawner.launched[0].finish(0);
  assert.equal(a.status, 'hecho');
  assert.equal(spawner.launched.length, 3);
  assert.match(spawner.launched[2].cmd, /'c'/);
  manager.shutdown();
});

test('gestor: pausa global detiene y suspender llave aparca', async () => {
  const spawner = fakeSpawner();
  const manager = createManager(testConfig({ providers: keys }), { spawner });
  const a = enqueue(manager.state, { brief: 'a' });
  manager.cycle();
  assert.equal(a.status, 'corriendo');
  manager.state.suspensions[a.key] = { status: 'suspendida', manual: true };
  manager.state.suspensions[a.key === 'k1' ? 'k2' : 'k1'] = { status: 'suspendida', manual: true };
  manager.cycle();
  assert.equal(a.status, 'suspendido');
  await tick();
  manager.state.suspensions = {};
  manager.pauseAll(true);
  assert.equal(a.status, 'en-cola');
  manager.pauseAll(false);
  assert.equal(a.status, 'corriendo');
  manager.shutdown();
});

/**
 * Levanta un gestor y un servidor para la prueba.
 * @param {Record<string, unknown>} extra - Lo que se le añade a la configuración.
 * @param {(base: string, manager: any) => Promise<void>} fn - Lo que se prueba.
 */
async function withServer(extra, fn) {
  const manager = createManager(testConfig({ providers: keys, ...extra }), { spawner: fakeSpawner() });
  const server = createServer(manager);
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    await fn(base, manager);
  } finally {
    manager.shutdown();
    server.closeAllConnections?.();
    server.close();
  }
}

test('servidor: /state.json 200, API y SSE', () =>
  withServer({}, async (base) => {
    const response = await fetch(base + '/state.json');
    assert.equal(response.status, 200);
    const state = await response.json();
    assert.equal(state.keys.length, 2);
    assert.equal(state.timeWindow, null);
    const post = (path, body) => fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    assert.equal((await post('/limit', { limit: 0 })).status, 200);
    const job = await (await post('/queue', { brief: 'x', priority: 2 })).json();
    assert.equal(job.status, 'en-cola');
    assert.equal((await post(`/queue/${job.id}/priority`, { priority: 7 })).status, 200);
    assert.equal((await post('/keys/k1/quota', { fiveHours: 40 })).status, 200);
    assert.equal((await post('/keys/k1/suspend', {})).status, 200);
    assert.equal((await post('/keys/zz/suspend', {})).status, 400);
    assert.equal((await post('/nodes', { id: 'r', type: 'ssh', target: 'u@h.example' })).status, 200);
    assert.equal((await post('/nodes/r/remove', {})).status, 200);
    assert.equal((await post('/time-window', { active: true })).status, 400);
    const after = await (await fetch(base + '/state.json')).json();
    assert.equal(after.limit, 0);
    assert.equal(after.keys[0].quota.fiveHours, 40);
    assert.equal(after.jobs[0].priority, 7);
    const sse = await fetch(base + '/events');
    assert.equal(sse.headers.get('content-type'), 'text/event-stream');
    const reader = sse.body.getReader();
    const { value } = await reader.read();
    assert.match(new TextDecoder().decode(value), /^data: /);
    await reader.cancel();
    assert.equal((await fetch(base + '/')).status, 200);
  }));

test('servidor: las rutas viejas (deprecadas) siguen funcionando durante el periodo de gracia', () =>
  withServer({}, async (base) => {
    const post = (path, body) => fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    assert.equal((await fetch(base + '/estado.json')).status, 200);
    assert.equal((await fetch(base + '/eventos')).status, 200);
    assert.equal((await post('/tope', { tope: 0 })).status, 200);
    const job = await (await post('/cola', { brief: 'x', prioridad: 2 })).json();
    assert.equal(job.status, 'en-cola');
    assert.equal(job.priority, 2);
    assert.equal((await post('/llaves/k1/cota', { cincoHoras: 40 })).status, 200);
    assert.equal((await post('/tope', { tope: 3 })).status, 200);
    const state = await (await fetch(base + '/estado.json')).json();
    assert.equal(state.limit, 3);
    assert.equal(state.keys[0].quota.fiveHours, 40);
  }));

test('servidor: token admin exigido en POST', () =>
  withServer({ adminToken: 'secreto-de-prueba' }, async (base) => {
    assert.equal((await fetch(base + '/state.json')).status, 200);
    const without = await fetch(base + '/pause', { method: 'POST', body: '{}' });
    assert.equal(without.status, 401);
    const with_ = await fetch(base + '/pause', { method: 'POST', headers: { authorization: `Bearer ${'secreto-de-prueba'}` }, body: '{"pause":true}' });
    assert.equal(with_.status, 200);
  }));
