// formato.test.mjs — las TRES reglas de formato del autor (11-dic-2026): una sentencia por línea,
// un type por línea y `type` en vez de `interface`. La regla falla sola: si alguien la rompe, esta prueba sale en rojo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { analizarRepo } from '../agents/scripts/check-formato.mjs';

const RAIZ = join(import.meta.dirname, '..');

test('formato: el repo cumple las tres reglas de formato del autor', () => {
  const informe = analizarRepo(RAIZ);
  const detalle = informe.violaciones.map((v) => `  ${v.archivo.replace(RAIZ, '.')}:${v.linea} [${v.regla}] ${v.detalle}`).join('\n');
  assert.equal(informe.violaciones.length, 0, `violaciones de formato:\n${detalle}`);
});
