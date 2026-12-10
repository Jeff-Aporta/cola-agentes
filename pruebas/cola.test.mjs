import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ESTADO_VACIO } from '../src/almacen.mjs';
import { encolar, listos, pausar, reanudar, retirar, cambiarPrioridad } from '../src/cola.mjs';

test('ordena por prioridad y luego por antigüedad', () => {
  const e = ESTADO_VACIO();
  encolar(e, { brief: 'a' }, 1);
  encolar(e, { brief: 'b', prioridad: 5 }, 2);
  encolar(e, { brief: 'c' }, 3);
  assert.deepEqual(listos(e).map((t) => t.brief), ['b', 'a', 'c']);
});

test('respeta dependencias', () => {
  const e = ESTADO_VACIO();
  const a = encolar(e, { brief: 'a' });
  encolar(e, { brief: 'b', depende: [a.id], prioridad: 9 });
  assert.deepEqual(listos(e).map((t) => t.brief), ['a']);
  a.estado = 'hecho';
  assert.deepEqual(listos(e).map((t) => t.brief), ['b']);
});

test('pausar, reanudar, retirar y prioridad', () => {
  const e = ESTADO_VACIO();
  const a = encolar(e, { brief: 'a' });
  pausar(e, a.id);
  assert.equal(listos(e).length, 0);
  reanudar(e, a.id);
  cambiarPrioridad(e, a.id, 3);
  assert.equal(listos(e)[0].prioridad, 3);
  retirar(e, a.id);
  assert.equal(listos(e).length, 0);
  assert.throws(() => encolar(e, { brief: '' }));
});
