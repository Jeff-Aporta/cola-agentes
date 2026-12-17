// build.mjs — el build del plugin `cola-agentes` con el conversor del kit (`construirApp`).
// Una sola implementación del build: la del kit, al mismo SHA que el pin. La app solo declara sus entradas,
// sus páginas y su manifiesto de plugin (vistas, layouts y rutas).
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const RAIZ = join(import.meta.dirname, '..', '..');

/** Las rutas que se escriben en ficheros de texto van con barras de POSIX. */
const barras = (ruta) => ruta.replace(/\\/g, '/');

/** El SHA del kit que usa la app (el pin): 40 hex, nunca `main`. */
const PIN_KIT = 'cdada0caa90addd486967538e29685e0fb2ac17f';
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
const TAGS_VISTA = ['cola-panel'];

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
      tags: TAGS_VISTA,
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
    eventos: 'GET /eventos',
    estado: 'GET /estado.json',
    control: 'POST /tope, POST /pausa, POST /franja, POST /cola, POST /llaves/:nombre/*, POST /nodos/:id/probar',
  },
};

const informe = await construirApp({
  raiz: RAIZ,
  prefijo: 'cola',
  pin: PIN_KIT,
  cdn: CDN_KIT,
  tags: { 'cola-panel': 'src/js/components/cola/panel/cola-panel.ts' },
  html: [
    { archivo: 'view/panel/index.html', kit: [], app: ['cola-panel'] },
    { archivo: 'view/demo/panel/index.html', kit: [], app: ['cola-panel'] },
  ],
  plugin: PLUGIN,
});

/**
 * El conversor del kit publica el manifiesto del plugin (`iswc-plugin/v1`); las vistas, los layouts,
 * las rutas y los datos los declara la app, así que se le ponen al manifiesto si el conversor no los trae
 * (el pin actual del kit solo publica el tag, el cargador y las dependencias).
 */
function completarManifiesto() {
  const ruta = join(RAIZ, 'dist', 'cdn', 'plugin.json');
  if (!existsSync(ruta)) return;
  const manifiesto = JSON.parse(readFileSync(ruta, 'utf8'));
  for (const clave of ['vistas', 'layouts', 'rutas', 'datos']) {
    if (manifiesto[clave] === undefined && PLUGIN[clave] !== undefined) manifiesto[clave] = PLUGIN[clave];
  }
  writeFileSync(ruta, `${JSON.stringify(manifiesto)}\n`);
}

/** La ficha del componente (iswc-preview/v1) va junto a su módulo, como en las LIB del kit. */
function copiarFichas() {
  const base = join(RAIZ, 'src', 'js', 'components');
  if (!existsSync(base)) return 0;
  let n = 0;
  const pila = [base];
  while (pila.length) {
    const dir = pila.pop();
    for (const nombre of readdirSync(dir)) {
      const p = join(dir, nombre);
      if (statSync(p).isDirectory()) {
        pila.push(p);
        continue;
      }
      if (!nombre.endsWith('.json')) continue;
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
function copiarManifiesto() {
  const CARPETA_DEMO = join(RAIZ, 'view', 'demo');
  const manifiesto = join(CARPETA_DEMO, 'manifest.json');
  if (!existsSync(manifiesto)) return;
  const SALIDA = join(RAIZ, 'dist', 'cdn', 'demo');
  mkdirSync(SALIDA, { recursive: true });
  const publicado = JSON.parse(readFileSync(manifiesto, 'utf8')).map((e) => {
    const enRaiz = relative(RAIZ, resolve(CARPETA_DEMO, e.file));
    const enCdn = enRaiz.startsWith('src/') ? enRaiz.slice('src/'.length) : enRaiz;
    return { ...e, file: barras(relative(SALIDA, join(RAIZ, 'dist', 'cdn', enCdn))) };
  });
  writeFileSync(join(SALIDA, 'manifest.json'), `${JSON.stringify(publicado, null, 2)}\n`);
}

const fichas = copiarFichas();
copiarManifiesto();
completarManifiesto();
console.log(`[build] ${informe.entradas} entradas · ${informe.chunks} chunks · ${fichas} fichas · tags: ${informe.tags.join(', ')}`);
