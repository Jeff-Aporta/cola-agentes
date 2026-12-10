import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ESTADO_VACIO } from '../src/almacen.mjs';
import { registrarUso, calcularSuspensiones, ponerCota, suspender, reanudarLlave, llaveUsable, porcentajes, VENTANA_5H } from '../src/cotas.mjs';

const config = { cotasPorDefecto: { cincoHoras: 100, semanal: 100 } };
const llave = { nombre: 'k', cupo5h: 100, cupoSemanal: 1000 };

test('suspende al llegar a la cota y se levanta al salir de la ventana', () => {
  const e = ESTADO_VACIO();
  ponerCota(e, 'k', { cincoHoras: 50 });
  registrarUso(e, 'k', 60, 1000);
  assert.deepEqual(calcularSuspensiones(e, config, [llave], 1000), ['k']);
  assert.equal(llaveUsable(e, 'k'), false);
  calcularSuspensiones(e, config, [llave], 1000 + VENTANA_5H + 1);
  assert.equal(llaveUsable(e, 'k'), true);
});

test('la suspensión manual no se levanta sola y forzar manda', () => {
  const e = ESTADO_VACIO();
  suspender(e, 'k');
  calcularSuspensiones(e, config, [llave]);
  assert.equal(llaveUsable(e, 'k'), false);
  registrarUso(e, 'k', 500);
  reanudarLlave(e, 'k', { forzar: true });
  calcularSuspensiones(e, config, [llave]);
  assert.equal(llaveUsable(e, 'k'), true);
});

test('porcentajes por ventana y validación de cota', () => {
  const e = ESTADO_VACIO();
  registrarUso(e, 'k', 25, 0);
  assert.deepEqual(porcentajes(e, llave, 10), { cincoHoras: 25, semanal: 3 });
  assert.throws(() => ponerCota(e, 'k', { semanal: 150 }));
});
