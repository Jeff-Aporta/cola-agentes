// plugin-panel.test.mjs — el panel del 4399 como plugin del kit: manifiesto, vista, armazón y pines.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createManager } from '../src/queue/manager.mjs';
import { createServer } from '../src/service/server.mjs';
import { testConfig, fakeSpawner } from './helpers.mjs';

const RAIZ = join(import.meta.dirname, '..');
const leer = (path) => readFileSync(join(RAIZ, path), 'utf8');
const manifiesto = () => JSON.parse(leer('dist/cdn/plugin.json'));

test('plugin: el manifiesto publica el tag, la vista, el layout y la ruta', () => {
  const manifest = manifiesto();
  assert.equal(manifest.schema, 'iswc-plugin/v1');
  assert.equal(manifest.app, 'cola-agentes');
  assert.equal(manifest.repo, 'Jeff-Aporta/cola-agentes');
  assert.equal(manifest.prefijo, 'cola-');
  assert.ok(manifest.tags['cola-panel'], 'el manifiesto publica el tag cola-panel');
  assert.equal(manifest.loader, 'colaLoader.min.mjs');
  assert.equal(manifest.vistas.panel.ruta, 'view/panel/index.html');
  assert.deepEqual(manifest.vistas.panel.tags, ['cola-panel']);
  assert.equal(manifest.vistas.panel.layout, 'panel');
  assert.deepEqual(manifest.layouts.panel.tags, ['iswc-app-shell']);
  assert.equal(manifest.rutas['/cola'], 'panel');
  assert.match(manifest.kit.sha, /^[0-9a-f]{40}$/);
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

test('plugin: el módulo publicado y el registrador están (y el alias de la ruta vieja también)', () => {
  assert.ok(existsSync(join(RAIZ, 'dist/cdn/js/components/queue/panel/queue-panel.min.mjs')));
  assert.ok(existsSync(join(RAIZ, 'dist/cdn/js/components/queue/panel/queue-panel.css')));
  assert.ok(existsSync(join(RAIZ, 'dist/cdn/js/components/queue/panel/queue-panel.json')));
  assert.ok(existsSync(join(RAIZ, 'dist/cdn/js/components/cola/panel/cola-panel.min.mjs')), 'el alias de la ruta vieja está (periodo de gracia)');
  assert.ok(existsSync(join(RAIZ, 'dist/cdn/js/components/cola/panel/cola-panel.css')), 'el alias de la hoja vieja está (periodo de gracia)');
  const registrador = leer('dist/cdn/colaLoader.min.mjs');
  assert.match(registrador, /cola-panel/, 'el registrador registra el tag del plugin');
  assert.match(leer('dist/cdn/js/components/queue/panel/queue-panel.min.mjs'), /is-webcomponents@[0-9a-f]{40}\//, 'el módulo pide el kit por CDN con pin');
});

test('servidor: la vista del plugin se sirve en / y sus módulos en /dist/cdn', async () => {
  const manager = createManager(testConfig(), { spawner: fakeSpawner() });
  const server = createServer(manager);
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const vista = await (await fetch(base + '/')).text();
    assert.match(vista, /<cola-panel/, 'la raíz sirve la vista del plugin');
    const publicado = await (await fetch(base + '/dist/cdn/plugin.json')).json();
    assert.equal(publicado.app, 'cola-agentes');
    const modulo = await fetch(base + '/dist/cdn/js/components/queue/panel/queue-panel.min.mjs');
    assert.equal(modulo.status, 200);
    assert.match(modulo.headers.get('content-type') ?? '', /javascript/);
  } finally {
    manager.shutdown();
    server.closeAllConnections?.();
    server.close();
  }
});
