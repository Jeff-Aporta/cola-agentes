// build.mjs — el build del plugin `cola-agentes` con el conversor del kit (`construirApp`).
// Una sola implementación del build: la del kit, al mismo SHA que el pin. La app solo declara sus entradas,
// sus páginas y su manifiesto de plugin (vistas, layouts y rutas).
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const RAIZ = join(import.meta.dirname, '..', '..');

/** Las rutas que se escriben en ficheros de texto van con barras de POSIX. */
const barras = (ruta) => ruta.replace(/\\/g, '/');

/** El SHA del kit que usa la app (el pin): 40 hex, nunca `main`. */
const PIN_KIT = '05eda8e3f00f94c94798c449da2f6b82c59a2c6b';
/** La raíz de CDN del kit con el pin dentro. */
const CDN_KIT = `https://cdn.jsdelivr.net/gh/Jeff-Aporta/is-webcomponents@${PIN_KIT}/dist/cdn/`;

/**
 * Dónde vive el conversor del kit: por defecto, el CDN del pin.
 * `ISWC_KIT_LOCAL` apunta a un espejo local del kit (`<repo>/dist/cdn/`) para los nodos sin salida a jsDelivr.
 */
const espejo = (process.env.ISWC_KIT_LOCAL ?? '').replace(/\/+$/, '');
const ORIGEN_KIT = espejo ? `${espejo}/` : CDN_KIT;
const { construirApp } = await import(`${ORIGEN_KIT}build/construir-app.ts`);

const cfg = JSON.parse(readFileSync(join(RAIZ, 'deno.json'), 'utf8'));
const version = cfg.version ?? '0.1.0';

/** Los tags que la vista del panel necesita: los que publica la app (el resto los pide la propia vista). */
const TAGS_VIEW = ['cola-panel'];

/** Lo que el plugin declara de sí mismo: el manifiesto publicado lo lleva entero (`iswc-plugin/v1`). */
const PLUGIN = {
  app: 'cola-agentes',
  repo: 'Jeff-Aporta/cola-agentes',
  titulo: 'Cola de agentes (el panel del 4399)',
  version,
  vistas: {
    panel: {
      titulo: 'Panel de la cola de agentes',
      ruta: 'view/panel/index.html',
      tags: TAGS_VIEW,
      layout: 'panel',
    },
  },
  layouts: {
    panel: {
      titulo: 'Armazón del panel (el del plugin de interfaz del kit)',
      tags: ['iswc-app-shell'],
    },
  },
  rutas: { '/cola': 'panel' },
  datos: {
    api: 'GET /api',
    events: 'GET /events',
    state: 'GET /state.json',
    control: 'POST /limit, POST /pause, POST /time-window, POST /queue, POST /keys/:name/*, POST /nodes/:id/test',
  },
};

const informe = await construirApp({
  raiz: RAIZ,
  prefijo: 'cola',
  pin: PIN_KIT,
  cdn: CDN_KIT,
  tags: { 'cola-panel': 'src/js/components/queue/panel/queue-panel.ts' },
  html: [
    { archivo: 'view/panel/index.html', kit: [], app: ['cola-panel', 'src/js/arranque.ts'] },
    { archivo: 'view/demo/panel/index.html', kit: [], app: ['cola-panel', 'src/js/arranque.ts'] },
  ],
  plugin: PLUGIN,
});

/**
 * La RUTA PUBLICADA del módulo no cambia en esta ola de la migración de idioma (la ruta vieja la consume el
 * registro del kit y las vistas ya publicadas): el módulo que sale de la fuente en inglés se publica también
 * en la ruta vieja, como alias temporal. Se retira en la ola siguiente, con el tag `queue-panel`.
 */
function publishLegacyRouteAlias() {
  const current = join(RAIZ, 'dist', 'cdn', 'js', 'components', 'queue', 'panel');
  const legacy = join(RAIZ, 'dist', 'cdn', 'js', 'components', 'cola', 'panel');
  if (!existsSync(current)) return 0;
  mkdirSync(legacy, { recursive: true });
  const pares = [['queue-panel.min.mjs', 'cola-panel.min.mjs'], ['queue-panel.css', 'cola-panel.css'], ['queue-panel.json', 'cola-panel.json']];
  let n = 0;
  for (const [de, a] of pares) {
    const source = join(current, de);
    if (!existsSync(source)) continue;
    copyFileSync(source, join(legacy, a));
    n++;
  }
  return n;
}

/**
 * El conversor del kit publica el manifiesto del plugin (`iswc-plugin/v1`); las vistas, los layouts,
 * las rutas y los datos los declara la app, así que se le ponen al manifiesto si el conversor no los trae
 * (el pin actual del kit solo publica el tag, el cargador y las dependencias).
 */
function completarManifiesto() {
  const pluginPath = join(RAIZ, 'dist', 'cdn', 'plugin.json');
  if (!existsSync(pluginPath)) return;
  const manifest = JSON.parse(readFileSync(pluginPath, 'utf8'));
  for (const key of ['vistas', 'layouts', 'rutas', 'datos']) {
    if (manifest[key] === undefined && PLUGIN[key] !== undefined) manifest[key] = PLUGIN[key];
  }
  writeFileSync(pluginPath, `${JSON.stringify(manifest)}\n`);
}

/** La ficha del componente (iswc-preview/v1) va junto a su módulo, como en las LIB del kit. */
function copyCards() {
  const base = join(RAIZ, 'src', 'js', 'components');
  if (!existsSync(base)) return 0;
  let n = 0;
  const pila = [base];
  while (pila.length) {
    const dir = pila.pop();
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) {
        pila.push(p);
        continue;
      }
      if (!name.endsWith('.json')) continue;
      const destino = join(RAIZ, 'dist', 'cdn', relative(join(RAIZ, 'src'), p));
      mkdirSync(dirname(destino), { recursive: true });
      copyFileSync(p, destino);
      n++;
    }
  }
  return n;
}

/**
 * El manifiesto de la galería (tag → ficha) va también a `dist/cdn/demo/`.
 * La fuente vive en `view/demo/manifest.json` (la demo, dentro de `view/`); la copia publicada
 * apunta a las fichas de `dist/cdn/`, con las rutas relativas a `dist/cdn/demo/`.
 */
function copyManifest() {
  const DEMO_DIR = join(RAIZ, 'view', 'demo');
  const manifestPath = join(DEMO_DIR, 'manifest.json');
  if (!existsSync(manifestPath)) return;
  const OUT_DIR = join(RAIZ, 'dist', 'cdn', 'demo');
  mkdirSync(OUT_DIR, { recursive: true });
  const published = JSON.parse(readFileSync(manifestPath, 'utf8')).map((e) => {
    const enRaiz = relative(RAIZ, resolve(DEMO_DIR, e.file));
    const enCdn = enRaiz.startsWith('src/') ? enRaiz.slice('src/'.length) : enRaiz;
    return { ...e, file: barras(relative(OUT_DIR, join(RAIZ, 'dist', 'cdn', enCdn))) };
  });
  writeFileSync(join(OUT_DIR, 'manifest.json'), `${JSON.stringify(published, null, 2)}\n`);
}

const cards = copyCards();
const alias = publishLegacyRouteAlias();
copyManifest();
completarManifiesto();
console.log(`[build] ${informe.entradas} entradas · ${informe.chunks} chunks · ${cards} fichas · ${alias} alias de ruta · tags: ${informe.tags.join(', ')}`);
