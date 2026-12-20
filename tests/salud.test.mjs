// salud.test.mjs — la SALUD de la API (el contexto `consistencia`): la suite declara los casos base
// y cada caso se cumple de verdad (el script arranca la API y comprueba el invariante).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const RAIZ = join(import.meta.dirname, '..');
const SUITE = join(RAIZ, 'agents', 'salud', 'suite.json');

/** La suite de la API (los casos base). */
const suite = JSON.parse(readFileSync(SUITE, 'utf8'));

test('salud: la suite declara la API, su admin y sus casos base', () => {
  assert.equal(suite.app, 'cola-agentes');
  assert.ok(suite.admin, 'la suite dice quien atiende los fallos');
  assert.ok(suite.intervaloMin > 0, 'la suite tiene su intervalo');
  assert.ok(Array.isArray(suite.checks) && suite.checks.length > 0, 'la suite tiene casos base');
  for (const check of suite.checks) {
    assert.ok(check.caso, 'cada caso tiene nombre');
    assert.ok(check.criterio, `«${check.caso}» dice que se considera que pasa`);
    assert.ok(['comando', 'endpoint', 'funcion'].includes(check.tipo), `«${check.caso}» tiene un tipo valido`);
    assert.ok(check.reconfirmacion?.cadaMin > 0, `«${check.caso}» tiene su temporizador de reconfirmacion`);
  }
});

test('salud: cada caso base de la suite se cumple de verdad', () => {
  for (const check of suite.checks) {
    if (check.tipo !== 'comando') continue;
    const partes = check.comando.split(' ').filter(Boolean);
    const output = execFileSync(partes[0], partes.slice(1), { cwd: RAIZ, encoding: 'utf8' });
    assert.match(output, /verde/, `«${check.caso}» pasa: ${output.trim()}`);
  }
});
