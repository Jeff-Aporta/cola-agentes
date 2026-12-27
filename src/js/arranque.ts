// @contexto INDICE.md · agents/skills/README.md
/**
 * arranque.ts — el arranque mínimo de las páginas del panel (la vista y su demo).
 *
 * Los plugins que declara la página se cargan solos y el observador ve lo que aparezca después. Luego se monta el
 * componente del panel: el que publica este plugin (el mismo repo, servido por el servidor de la cola).
 */
type Cargador = { cargarDeclarativos(): Promise<unknown>; observar(): Promise<unknown> };

const cargador = (globalThis as { iswcLoader?: Cargador }).iswcLoader;
if (!cargador) throw new Error('arranque: falta iswcLoader');
await cargador.cargarDeclarativos();
await cargador.observar();
await import('./components/queue/panel/queue-panel.ts');
