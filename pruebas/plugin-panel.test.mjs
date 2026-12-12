// plugin-panel.test.mjs — el panel del 4399 como plugin del kit: manifiesto, vista, armazón y pines.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { crearGestor } from '../src/gestor.mjs';
import { crearServidor } from '../src/servidor.mjs';
import { configPrueba, spawnerFalso } from './ayuda.mjs';

const RAIZ = join(import.meta.dirname, '..');
const leer = (ruta) => readFileSync(join(RAIZ, ruta), 'utf8');
const manifiesto = () => JSON.parse(leer('dist/cdn/plugin.json'));

test('plugin: el manifiesto publica el tag, la vista, el layout y la ruta', () => {
  const m = manifiesto();
  assert.equal(m.schema, 'iswc-plugin/v1');
  assert.equal(m.app, 'cola-agentes');
  assert.equal(m.repo, 'Jeff-Aporta/cola-agentes');
  assert.equal(m.prefijo, 'cola-');
  assert.ok(m.tags['cola-panel'], 'el manifiesto publica el tag cola-panel');
  assert.equal(m.loader, 'colaLoader.min.mjs');
  assert.equal(m.vistas.panel.ruta, 'view/panel/index.html');
  assert.deepEqual(m.vistas.panel.tags, ['cola-panel']);
  assert.equal(m.vistas.panel.layout, 'panel');
  assert.deepEqual(m.layouts.panel.tags, ['iswc-app-shell']);
  assert.equal(m.rutas['/panel'], 'panel');
  assert.match(m.kit.sha, /^[0-9a-f]{40}$/);
});

test('plugin: el armazón del panel lo sirve el plugin de interfaz del kit', () => {
  const vista = leer('view/panel/index.html');
  assert.match(vista, /<iswc-app-shell/, 'la vista usa el armazón del kit');
  assert.match(vista, /<cola-panel/, 'la vista monta el componente del plugin');
  assert.equal(existsSync(join(RAIZ, 'panel/index.html')), false, 'no queda copia local del panel');
});

test('plugin: la vista consume el kit por CDN con pines de 40 hex', () => {
  const vista = leer('view/panel/index.html');
  const urls = vista.match(/https:\/\/cdn\.jsdelivr\.net\/gh\/[^"']+/g) ?? [];
  assert.ok(urls.length > 0, 'la vista consume el kit por CDN');
  for (const url of urls) {
    assert.match(url, /@[0-9a-f]{40}\//, `pine de 40 hex: ${url}`);
    assert.doesNotMatch(url, /@main|@latest/, `nunca una rama: ${url}`);
  }
});

test('plugin: el módulo publicado y el registrador están', () => {
  assert.ok(existsSync(join(RAIZ, 'dist/cdn/js/components/cola/panel/cola-panel.min.mjs')));
  assert.ok(existsSync(join(RAIZ, 'dist/cdn/js/components/cola/panel/cola-panel.css')));
  assert.ok(existsSync(join(RAIZ, 'dist/cdn/js/components/cola/panel/cola-panel.json')));
  const registrador = leer('dist/cdn/colaLoader.min.mjs');
  assert.match(registrador, /cola-panel/, 'el registrador registra el tag del plugin');
  assert.match(leer('dist/cdn/js/components/cola/panel/cola-panel.min.mjs'), /is-webcomponents@[0-9a-f]{40}\//, 'el módulo pide el kit por CDN con pin');
});

test('servidor: la vista del plugin se sirve en / y sus módulos en /dist/cdn', async () => {
  const g = crearGestor(configPrueba(), { spawner: spawnerFalso() });
  const s = crearServidor(g);
  await new Promise((ok) => s.listen(0, '127.0.0.1', ok));
  const base = `http://127.0.0.1:${s.address().port}`;
  try {
    const vista = await (await fetch(base + '/')).text();
    assert.match(vista, /<cola-panel/, 'la raíz sirve la vista del plugin');
    const publicado = await (await fetch(base + '/dist/cdn/plugin.json')).json();
    assert.equal(publicado.app, 'cola-agentes');
    const modulo = await fetch(base + '/dist/cdn/js/components/cola/panel/cola-panel.min.mjs');
    assert.equal(modulo.status, 200);
    assert.match(modulo.headers.get('content-type') ?? '', /javascript/);
  } finally {
    g.parar();
    s.closeAllConnections?.();
    s.close();
  }
});
