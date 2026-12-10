import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cargarConfig, validar, POR_DEFECTO } from '../src/config.mjs';
import { dentroDeFranja, aMinutos } from '../src/franja.mjs';
import { argsSsh, elegirNodo, probarConexion } from '../src/nodos.mjs';
import { armarComando } from '../src/lanzador.mjs';
import { crearTurnos } from '../src/turno-pesado.mjs';
import { carpetaTemporal, spawnerFalso } from './ayuda.mjs';

test('config: valores por defecto, archivo y entorno', () => {
  const dir = carpetaTemporal();
  const ruta = join(dir, 'c.json');
  writeFileSync(ruta, JSON.stringify({ tope: 4, proveedores: [{ id: 'p', llaves: [{ nombre: 'x', env: 'MI_VAR' }] }] }));
  const c = cargarConfig({ ruta, env: { COLA_PUERTO: '5000', COLA_ADMIN_TOKEN: 't' } });
  assert.equal(c.tope, 4);
  assert.equal(c.puerto, 5000);
  assert.equal(c.tokenAdmin, 't');
  assert.equal(c.proveedores[0].llaves[0].maxAgentes, 2);
  assert.equal(c.franja.activa, false);
});

test('config: rechaza valores de llave en lugar de nombres de variable', () => {
  const c = { ...POR_DEFECTO, proveedores: [{ id: 'p', llaves: [{ nombre: 'x', env: 'abc-123 valor' }] }] };
  assert.ok(validar(c).some((e) => e.includes('NOMBRE')));
});

test('franja: desactivada por defecto, cruza medianoche', () => {
  assert.equal(dentroDeFranja(POR_DEFECTO.franja), false);
  const f = { activa: true, desde: '21:00', hasta: '06:00', zona: 'UTC' };
  assert.equal(dentroDeFranja(f, new Date('2026-01-01T23:00:00Z')), true);
  assert.equal(dentroDeFranja(f, new Date('2026-01-01T12:00:00Z')), false);
  assert.equal(aMinutos('25:00'), null);
});

test('nodos: argumentos ssh, préstamo de cupos y prueba con mock', async () => {
  const a = argsSsh({ destino: 'u@h.example', llaveSsh: '/k' }, 'ls');
  assert.deepEqual(a.slice(-4), ['-i', '/k', 'u@h.example', 'ls']);
  const nodos = [{ id: 'a', tope: 1 }, { id: 'b', tope: 1, prestar: true }];
  assert.deepEqual(elegirNodo(nodos, { a: 1 }, 'a'), { nodo: nodos[1], prestado: true });
  assert.equal(elegirNodo(nodos, { a: 1, b: 1 }, 'a'), null);
  const sp = spawnerFalso();
  const pr = probarConexion({ tipo: 'ssh', destino: 'u@h.example' }, { spawner: sp });
  sp.lanzados[0].stdout.emit('data', 'cola-ok\n');
  sp.lanzados[0].terminar(0);
  assert.equal((await pr).ok, true);
  assert.equal(sp.lanzados[0].cmd, 'ssh');
});

test('lanzador: cita el brief y no expone valores de llave', () => {
  const c = armarComando('a {brief} {carpeta} {llave}', { brief: "it's", carpeta: '/w', llave: 'MI_VAR' });
  assert.equal(c, `a 'it'\\''s' '/w' MI_VAR`);
});

test('turnos pesados: FIFO con plazas', async () => {
  const t = crearTurnos({ carpeta: carpetaTemporal(), plazas: 1, enfriamientoMs: 0 });
  await t.pedir('a');
  await t.pedir('b');
  assert.equal(await t.intentar('b'), false);
  assert.equal(await t.intentar('a'), true);
  assert.equal(await t.intentar('b'), false);
  await t.soltar('a', 0, true);
  assert.equal(await t.intentar('b'), true);
});
