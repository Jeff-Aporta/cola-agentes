import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EMPTY_STATE } from '../src/queue/store.mjs';
import { enqueue, ready, pause, resume, withdraw, changePriority } from '../src/queue/queue.mjs';

test('ordena por prioridad y luego por antigüedad', () => {
  const state = EMPTY_STATE();
  enqueue(state, { brief: 'a' }, 1);
  enqueue(state, { brief: 'b', priority: 5 }, 2);
  enqueue(state, { brief: 'c' }, 3);
  assert.deepEqual(ready(state).map((job) => job.brief), ['b', 'a', 'c']);
});

test('respeta dependencias', () => {
  const state = EMPTY_STATE();
  const a = enqueue(state, { brief: 'a' });
  enqueue(state, { brief: 'b', dependsOn: [a.id], priority: 9 });
  assert.deepEqual(ready(state).map((job) => job.brief), ['a']);
  a.status = 'hecho';
  assert.deepEqual(ready(state).map((job) => job.brief), ['b']);
});

test('pausar, reanudar, retirar y prioridad', () => {
  const state = EMPTY_STATE();
  const a = enqueue(state, { brief: 'a' });
  pause(state, a.id);
  assert.equal(ready(state).length, 0);
  resume(state, a.id);
  changePriority(state, a.id, 3);
  assert.equal(ready(state)[0].priority, 3);
  withdraw(state, a.id);
  assert.equal(ready(state).length, 0);
  assert.throws(() => enqueue(state, { brief: '' }));
});
