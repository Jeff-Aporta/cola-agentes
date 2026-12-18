import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EMPTY_STATE } from '../src/queue/store.mjs';
import { recordUsage, computeSuspensions, setQuota, suspend, resumeKey, keyUsable, percentages, WINDOW_5H } from '../src/limits/quotas.mjs';

const config = { defaultQuotas: { fiveHours: 100, weekly: 100 } };
const key = { name: 'k', quota5h: 100, quotaWeekly: 1000 };

test('suspende al llegar a la cota y se levanta al salir de la ventana', () => {
  const state = EMPTY_STATE();
  setQuota(state, 'k', { fiveHours: 50 });
  recordUsage(state, 'k', 60, 1000);
  assert.deepEqual(computeSuspensions(state, config, [key], 1000), ['k']);
  assert.equal(keyUsable(state, 'k'), false);
  computeSuspensions(state, config, [key], 1000 + WINDOW_5H + 1);
  assert.equal(keyUsable(state, 'k'), true);
});

test('la suspensión manual no se levanta sola y forzar manda', () => {
  const state = EMPTY_STATE();
  suspend(state, 'k');
  computeSuspensions(state, config, [key]);
  assert.equal(keyUsable(state, 'k'), false);
  recordUsage(state, 'k', 500);
  resumeKey(state, 'k', { force: true });
  computeSuspensions(state, config, [key]);
  assert.equal(keyUsable(state, 'k'), true);
});

test('porcentajes por ventana y validación de cota', () => {
  const state = EMPTY_STATE();
  recordUsage(state, 'k', 25, 0);
  assert.deepEqual(percentages(state, key, 10), { fiveHours: 25, weekly: 3 });
  assert.throws(() => setQuota(state, 'k', { weekly: 150 }));
});
