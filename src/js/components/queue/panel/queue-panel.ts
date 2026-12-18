// @contexto INDICE.md · src/js/components/queue/panel/queue-panel.md
import { define } from '@jeff-aporta/iswc-base/core/iswc-element.min.mjs';
import { IswcReactive } from '@jeff-aporta/iswc-base/core/iswc-reactive.min.mjs';
import css from 'iswc:css';
import type { ApiKey, Job, QueueNode, Route, Row, Snapshot, TimeWindow } from './schemas.ts';

const PLANTILLA = document.createElement('template');
PLANTILLA.innerHTML = /* html */ `
  <p id="notice" class="notice" hidden></p>
  <section class="block control">
    <h2>Control</h2>
    <div class="row">
      <label>Límite en paralelo <input id="limit" type="number" min="0" size="4"></label>
      <iswc-button id="pause">Pausa global</iswc-button>
      <span id="pause-state" class="value"></span>
      <label>Token admin <input id="token" type="password" placeholder="si el servidor lo exige"></label>
    </div>
  </section>
  <section class="block window" id="window-section" hidden>
    <h2>Franja automática</h2>
    <div class="row">
      <label><input id="window-active" type="checkbox"> activa</label>
      <label>desde <input id="window-from" size="5"></label>
      <label>hasta <input id="window-to" size="5"></label>
      <iswc-button id="window-save">Guardar</iswc-button>
    </div>
  </section>
  <section class="block enqueue">
    <h2>Encolar</h2>
    <textarea id="brief" placeholder="brief del agente"></textarea>
    <div class="row">
      <label>prioridad <input id="priority" type="number" value="0" size="4"></label>
      <label>depende de <input id="depends-on" placeholder="t1,t2"></label>
      <label>nodo <input id="node" size="8"></label>
      <iswc-button id="enqueue">Encolar</iswc-button>
    </div>
  </section>
  <section class="block keys">
    <h2>Llaves</h2>
    <div id="keys"></div>
  </section>
  <section class="block nodes">
    <h2>Nodos</h2>
    <div id="nodes"></div>
  </section>
  <section class="block queue">
    <h2>Cola</h2>
    <iswc-data-grid id="queue"></iswc-data-grid>
  </section>
  <section class="block api">
    <h2>API</h2>
    <div id="api"></div>
  </section>
`;

/**
 * <cola-panel> — el panel del 4399 como componente del plugin `cola-agentes`.
 *
 * La vista (`view/panel/index.html`) monta este componente dentro del armazón del kit
 * (`<iswc-app-shell>`); aquí vive TODO el panel: control, franja, encolado, llaves, nodos, cola y API.
 *
 * El tag `cola-panel` es SUPERFICIE PÚBLICA (lo publica el manifiesto del plugin y lo declara el registro
 * del kit): se queda tal cual en esta ola de la migración de idioma y pasa a `queue-panel` en la siguiente
 * (con `cola-panel` como alias). El resto del código va en inglés.
 *
 * Atributos
 *   api-base   string — raíz de la API del servidor (por defecto, el mismo origen de la página)
 *
 * El componente habla con el servidor de la cola: `GET /api` (las rutas), `GET /events` (el flujo de
 * eventos con la instantánea) y los `POST` de control.
 */
class QueuePanel extends IswcReactive {
  static override tag = 'cola-panel';
  static override css = css;
  static override template = PLANTILLA;
  static override deps = ['iswc-button', 'iswc-slider', 'iswc-tag', 'iswc-data-grid'];
  static override observed = ['api-base'];

  /** La última instantánea que llegó por el flujo de eventos. */
  #snapshot: Snapshot | null = null;
  /** Las rutas de la API que publica el servidor. */
  #routes: Route[] = [];
  /** El flujo de eventos con la instantánea. */
  #source: EventSource | null = null;

  override onConnected(): void {
    this.#paintSkeleton();
    this.#connect();
    this.#readRoutes();
  }

  override onDisconnected(): void {
    this.#source?.close();
    this.#source = null;
  }

  /** La raíz de la API: el mismo origen de la página salvo que se diga otra cosa. */
  get #base(): string {
    return (this.getAttribute('api-base') ?? '').replace(/\/+$/, '');
  }

  /** Una URL de la API a partir de su camino. */
  #url(path: string): string {
    return `${this.#base}${path}`;
  }

  /** El POST de control: lleva el token de admin si el servidor lo pide. */
  async #post(path: string, body: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    const token = this.#value('#token');
    if (token) headers.authorization = `Bearer ${token}`;
    const response = await fetch(this.#url(path), { method: 'POST', headers, body: JSON.stringify(body) });
    const data = (await response.json()) as Record<string, unknown>;
    if (!response.ok) throw new Error(String(data.error ?? response.status));
    return data;
  }

  /** Abre el flujo de eventos y pinta la instantánea en cuanto llega. */
  #connect(): void {
    this.#source?.close();
    this.#source = new EventSource(this.#url('/events'));
    this.#source.onmessage = (message) => {
      this.#snapshot = JSON.parse(message.data) as Snapshot;
      this.#paintSnapshot();
    };
    this.#source.onerror = () => {
      this.#notice('Se perdió el flujo de eventos con el servidor de la cola.');
    };
  }

  /** Lee las rutas de la API que publica el servidor. */
  async #readRoutes(): Promise<void> {
    try {
      const response = await fetch(this.#url('/api'));
      this.#routes = (await response.json()) as Route[];
      this.#paintRoutes();
    } catch (error) {
      this.#notice(`No se pudo leer la API del servidor: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /** El valor de un control del panel. */
  #value(selector: string): string {
    const element = this.shadowRoot?.querySelector<HTMLInputElement>(selector);
    return element?.value ?? '';
  }

  /** Avisa de un fallo sin tumbar el panel. */
  #notice(text: string): void {
    const block = this.shadowRoot?.querySelector<HTMLElement>('#notice');
    if (!block) return;
    block.textContent = text;
    block.hidden = false;
  }

  /** Prepara los controles y engancha los eventos (una sola vez). */
  #paintSkeleton(): void {
    const shadow = this.shadowRoot;
    if (!shadow) return;
    shadow.addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest?.<HTMLElement>('[data-action]');
      if (!button) return;
      void this.#action(button.dataset.action ?? '', button.dataset.value ?? '');
    });
    shadow.addEventListener('change', (event) => {
      const slider = (event.target as HTMLElement).closest?.<HTMLElement & { value: number }>('iswc-slider[data-key]');
      if (!slider) return;
      void this.#quota(slider.dataset.key ?? '', slider.dataset.k ?? '', Number(slider.value));
    });
    shadow.querySelector('#limit')?.addEventListener('change', () => {
      void this.#post('/limit', { limit: Number(this.#value('#limit')) });
    });
    shadow.querySelector('#pause')?.addEventListener('click', () => {
      const paused = this.shadowRoot?.querySelector('#pause-state')?.textContent === 'pausada';
      void this.#post('/pause', { pause: !paused });
    });
    shadow.querySelector('#window-save')?.addEventListener('click', () => {
      const active = this.shadowRoot?.querySelector<HTMLInputElement>('#window-active')?.checked ?? false;
      void this.#post('/time-window', { active, from: this.#value('#window-from'), to: this.#value('#window-to') });
    });
    shadow.querySelector('#enqueue')?.addEventListener('click', () => {
      const dependsOn = this.#value('#depends-on').split(',').map((item) => item.trim()).filter(Boolean);
      const node = this.#value('#node');
      void this.#post('/queue', { brief: this.#value('#brief'), priority: Number(this.#value('#priority')), dependsOn, node: node || null });
    });
  }

  /** Ejecuta la acción de un botón de la lista (suspender, reanudar o probar). */
  async #action(action: string, value: string): Promise<void> {
    try {
      if (action === 'suspend') await this.#post(`/keys/${encodeURIComponent(value)}/suspend`);
      if (action === 'resume') await this.#post(`/keys/${encodeURIComponent(value)}/resume`, { force: true });
      if (action === 'test') {
        const result = await this.#post(`/nodes/${encodeURIComponent(value)}/test`);
        const ok = result.ok === true;
        this.#notice(ok ? `Conexión correcta con el nodo ${value}.` : `Sin conexión con el nodo ${value}: ${String(result.error ?? result.code ?? '')}`);
      }
    } catch (error) {
      this.#notice(error instanceof Error ? error.message : String(error));
    }
  }

  /** Cambia la cuota de una llave (cinco horas o semanal). */
  async #quota(key: string, quota: string, value: number): Promise<void> {
    try {
      await this.#post(`/keys/${encodeURIComponent(key)}/quota`, { [quota]: value });
    } catch (error) {
      this.#notice(error instanceof Error ? error.message : String(error));
    }
  }

  /** Pinta la instantánea: control, franja, llaves, nodos y cola. */
  #paintSnapshot(): void {
    const snapshot = this.#snapshot;
    const shadow = this.shadowRoot;
    if (!snapshot || !shadow) return;
    const limit = shadow.querySelector<HTMLInputElement>('#limit');
    if (limit && shadow.activeElement !== limit) limit.value = String(snapshot.limit ?? '');
    const pause = shadow.querySelector('#pause-state');
    if (pause) pause.textContent = snapshot.globalPause ? 'pausada' : 'activa';
    this.#paintTimeWindow(snapshot.timeWindow);
    this.#paintKeys(snapshot.keys);
    this.#paintNodes(snapshot.nodes);
    this.#paintQueue(snapshot.jobs);
  }

  /** Pinta la franja horaria (solo si el servidor la muestra). */
  #paintTimeWindow(timeWindow: TimeWindow | null): void {
    const shadow = this.shadowRoot;
    if (!shadow) return;
    const section = shadow.querySelector<HTMLElement>('#window-section');
    if (!section) return;
    section.hidden = !timeWindow;
    if (!timeWindow) return;
    if (!shadow.querySelector('#window-section')?.contains(shadow.activeElement)) {
      const active = shadow.querySelector<HTMLInputElement>('#window-active');
      if (active) active.checked = !!timeWindow.active;
      const from = shadow.querySelector<HTMLInputElement>('#window-from');
      if (from) from.value = timeWindow.from;
      const to = shadow.querySelector<HTMLInputElement>('#window-to');
      if (to) to.value = timeWindow.to;
    }
  }

  /** Pinta las llaves con sus dos cuotas y el botón de suspender o reanudar. */
  #paintKeys(keys: ApiKey[]): void {
    const container = this.shadowRoot?.querySelector('#keys');
    if (!container) return;
    container.innerHTML = keys.map((key) => `
      <div class="key">
        <span class="value"><b>${this.#escape(key.name)}</b> <small>${this.#escape(key.provider)}</small></span>
        <div class="quotas">
          5 h <iswc-slider data-key="${this.#escape(key.name)}" data-k="fiveHours" level="${key.usage.fiveHours}" value="${key.quota.fiveHours}" track="none" step="5" min="0" max="100"></iswc-slider>
          semana <iswc-slider data-key="${this.#escape(key.name)}" data-k="weekly" level="${key.usage.weekly}" value="${key.quota.weekly}" track="none" step="5" min="0" max="100"></iswc-slider>
        </div>
        <span>${key.suspension
          ? `<iswc-tag>${this.#escape(key.suspension.status)}: ${this.#escape(key.suspension.reason)}</iswc-tag> <iswc-button data-action="resume" data-value="${this.#escape(key.name)}">Reanudar</iswc-button>`
          : `<iswc-button data-action="suspend" data-value="${this.#escape(key.name)}">Suspender</iswc-button>`}</span>
      </div>`).join('') || '<p class="value">Sin llaves configuradas.</p>';
  }

  /** Pinta los nodos con su ocupación. */
  #paintNodes(nodes: QueueNode[]): void {
    const container = this.shadowRoot?.querySelector('#nodes');
    if (!container) return;
    container.innerHTML = nodes.map((node) => `
      <div class="row value">
        <b>${this.#escape(node.id)}</b> ${this.#escape(node.type)} ${node.busy}/${node.limit} ${node.lend ? '(presta)' : ''}
        <iswc-button data-action="test" data-value="${this.#escape(node.id)}">Probar</iswc-button>
      </div>`).join('') || '<p class="value">Sin nodos dados de alta.</p>';
  }

  /** Pinta la cola en la rejilla de datos del kit. */
  #paintQueue(jobs: Job[]): void {
    const grid = this.shadowRoot?.querySelector('iswc-data-grid') as (HTMLElement & { columns?: unknown; rows?: unknown; data?: unknown }) | null;
    if (!grid) return;
    const rows: Row[] = jobs.filter((job) => job.status !== 'retirado').map((job) => ({
      id: job.id,
      status: job.status,
      priority: job.priority,
      dependsOn: job.dependsOn.join(','),
      node: job.assignedNode ?? job.node ?? '',
      key: job.key ?? '',
      brief: job.brief.slice(0, 80),
    }));
    grid.columns = ['id', 'status', 'priority', 'dependsOn', 'node', 'key', 'brief'].map((field) => ({ field, header: field }));
    grid.rows = rows;
    grid.data = rows;
  }

  /** Pinta las rutas de la API. */
  #paintRoutes(): void {
    const container = this.shadowRoot?.querySelector('#api');
    if (!container) return;
    container.innerHTML = this.#routes.map((route) => `
      <div class="value"><code>${this.#escape(route.method)} ${this.#escape(route.path)}</code> — ${this.#escape(route.description)}</div>`).join('');
  }

  /** Escapa el texto que va al HTML del panel. */
  #escape(text: unknown): string {
    return String(text ?? '').replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);
  }
}

define(QueuePanel, 'QueuePanel');
