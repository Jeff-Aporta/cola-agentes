import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadConfig, validate, DEFAULTS } from '../src/service/config.mjs';
import { withinTimeWindow, toMinutes } from '../src/limits/time-window.mjs';
import { sshArgs, pickNode, testConnection } from '../src/execution/nodes.mjs';
import { buildCommand } from '../src/execution/launcher.mjs';
import { createHeavyTurns } from '../src/execution/heavy-turn.mjs';
import { tempFolder, fakeSpawner } from './helpers.mjs';

test('config: valores por defecto, archivo y entorno', () => {
  const folder = tempFolder();
  const path = join(folder, 'queue.config.json');
  writeFileSync(path, JSON.stringify({ limit: 4, providers: [{ id: 'p', keys: [{ name: 'x', env: 'MI_VAR' }] }] }));
  const config = loadConfig({ path, env: { COLA_PORT: '5000', COLA_ADMIN_TOKEN: 't' } });
  assert.equal(config.limit, 4);
  assert.equal(config.port, 5000);
  assert.equal(config.adminToken, 't');
  assert.equal(config.providers[0].keys[0].maxAgents, 2);
  assert.equal(config.timeWindow.active, false);
});

test('config: el archivo con las claves viejas (español) se sigue leyendo', () => {
  const folder = tempFolder();
  const path = join(folder, 'cola.config.json');
  writeFileSync(path, JSON.stringify({ tope: 4, proveedores: [{ id: 'p', llaves: [{ nombre: 'x', env: 'MI_VAR', cupo5h: 10, cupoSemanal: 100 }] }] }));
  const config = loadConfig({ path, env: {} });
  assert.equal(config.limit, 4);
  assert.equal(config.providers[0].keys[0].name, 'x');
  assert.equal(config.providers[0].keys[0].quota5h, 10);
});

test('config: rechaza valores de llave en lugar de nombres de variable', () => {
  const config = { ...DEFAULTS, providers: [{ id: 'p', keys: [{ name: 'x', env: 'abc-123 valor' }] }] };
  assert.ok(validate(config).some((error) => error.includes('NOMBRE')));
});

test('ventana horaria: desactivada por defecto, cruza medianoche', () => {
  assert.equal(withinTimeWindow(DEFAULTS.timeWindow), false);
  const window = { active: true, from: '21:00', to: '06:00', zone: 'UTC' };
  assert.equal(withinTimeWindow(window, new Date('2026-01-01T23:00:00Z')), true);
  assert.equal(withinTimeWindow(window, new Date('2026-01-01T12:00:00Z')), false);
  assert.equal(toMinutes('25:00'), null);
});

test('nodos: argumentos ssh, préstamo de cupos y prueba con mock', async () => {
  const args = sshArgs({ target: 'u@h.example', sshKey: '/k' }, 'ls');
  assert.deepEqual(args.slice(-4), ['-i', '/k', 'u@h.example', 'ls']);
  const nodes = [{ id: 'a', limit: 1 }, { id: 'b', limit: 1, lend: true }];
  assert.deepEqual(pickNode(nodes, { a: 1 }, 'a'), { node: nodes[1], lend: true });
  assert.equal(pickNode(nodes, { a: 1, b: 1 }, 'a'), null);
  const spawner = fakeSpawner();
  const probe = testConnection({ type: 'ssh', target: 'u@h.example' }, { spawner });
  spawner.launched[0].stdout.emit('data', 'cola-ok\n');
  spawner.launched[0].finish(0);
  assert.equal((await probe).ok, true);
  assert.equal(spawner.launched[0].cmd, 'ssh');
});

test('lanzador: cita el brief y no expone valores de llave', () => {
  const command = buildCommand('a {brief} {folder} {key}', { brief: "it's", folder: '/w', key: 'MI_VAR' });
  assert.equal(command, `a 'it'\\''s' '/w' MI_VAR`);
});

test('lanzador: los marcadores viejos (deprecados) siguen valiendo', () => {
  const command = buildCommand('a {brief} {carpeta} {llave}', { brief: 'x', folder: '/w', key: 'MI_VAR' });
  assert.equal(command, `a 'x' '/w' MI_VAR`);
});

test('turnos pesados: FIFO con plazas', async () => {
  const turns = createHeavyTurns({ folder: tempFolder(), slots: 1, cooldownMs: 0 });
  await turns.request('a');
  await turns.request('b');
  assert.equal(await turns.tryAcquire('b'), false);
  assert.equal(await turns.tryAcquire('a'), true);
  assert.equal(await turns.tryAcquire('b'), false);
  await turns.release('a', 0, true);
  assert.equal(await turns.tryAcquire('b'), true);
});
