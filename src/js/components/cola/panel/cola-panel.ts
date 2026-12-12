// @contexto INDICE.md · src/js/components/cola/panel/cola-panel.md
import { define } from '@jeff-aporta/iswc-base/core/iswc-element.min.mjs';
import { IswcReactive } from '@jeff-aporta/iswc-base/core/iswc-reactive.min.mjs';
import css from 'iswc:css';

/** Una llave del proveedor con su cuota y su uso. */
export type Llave = {
  nombre: string;
  proveedor: string;
  uso: { cincoHoras: number; semanal: number };
  cota: { cincoHoras: number; semanal: number };
  suspension: { estado: string; motivo: string } | null;
};

/** Un nodo de la cola (local o ssh) con su tope y su ocupación. */
export type Nodo = {
  id: string;
  tipo: string;
  tope: number;
  prestar: boolean;
  ocupados: number;
};

/** Un trabajo de la cola. */
export type Trabajo = {
  id: string;
  brief: string;
  estado: string;
  prioridad: number;
  depende: string[];
  nodo?: string | null;
  nodoAsignado?: string | null;
  llave?: string | null;
};

/** La franja horaria en la que la cola trabaja aunque la pausa global esté puesta. */
export type Franja = {
  activa: boolean;
  desde: string;
  hasta: string;
  dentro: boolean;
};

/** La instantánea que el servidor manda por el flujo de eventos. */
export type Instantanea = {
  t: number;
  tope: number | null;
  pausaGlobal: boolean;
  franja: Franja | null;
  nodos: Nodo[];
  llaves: Llave[];
  trabajos: Trabajo[];
};

/** Una ruta de la API del panel. */
export type Ruta = {
  metodo: string;
  ruta: string;
  descripcion: string;
};

/** Fila de la rejilla de la cola (solo lo que se muestra). */
type Fila = {
  id: string;
  estado: string;
  prioridad: number;
  depende: string;
  nodo: string;
  llave: string;
  brief: string;
};

const PLANTILLA = document.createElement('template');
PLANTILLA.innerHTML = /* html */ `
  <p id="aviso" class="aviso" hidden></p>
  <section class="bloque control">
    <h2>Control</h2>
    <div class="fila">
      <label>Tope en paralelo <input id="tope" type="number" min="0" size="4"></label>
      <iswc-button id="pausa">Pausa global</iswc-button>
      <span id="estado-pausa" class="dato"></span>
      <label>Token admin <input id="token" type="password" placeholder="si el servidor lo exige"></label>
    </div>
  </section>
  <section class="bloque franja" id="franja-sec" hidden>
    <h2>Franja automática</h2>
    <div class="fila">
      <label><input id="franja-activa" type="checkbox"> activa</label>
      <label>desde <input id="franja-desde" size="5"></label>
      <label>hasta <input id="franja-hasta" size="5"></label>
      <iswc-button id="franja-guardar">Guardar</iswc-button>
    </div>
  </section>
  <section class="bloque encolar">
    <h2>Encolar</h2>
    <textarea id="brief" placeholder="brief del agente"></textarea>
    <div class="fila">
      <label>prioridad <input id="prioridad" type="number" value="0" size="4"></label>
      <label>depende de <input id="depende" placeholder="t1,t2"></label>
      <label>nodo <input id="nodo" size="8"></label>
      <iswc-button id="encolar">Encolar</iswc-button>
    </div>
  </section>
  <section class="bloque llaves">
    <h2>Llaves</h2>
    <div id="llaves"></div>
  </section>
  <section class="bloque nodos">
    <h2>Nodos</h2>
    <div id="nodos"></div>
  </section>
  <section class="bloque cola">
    <h2>Cola</h2>
    <iswc-data-grid id="cola"></iswc-data-grid>
  </section>
  <section class="bloque api">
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
 * Atributos
 *   api-base   string — raíz de la API del servidor (por defecto, el mismo origen de la página)
 *
 * El componente habla con el servidor de la cola: `GET /api` (las rutas), `GET /eventos` (el flujo de
 * eventos con la instantánea) y los `POST` de control.
 */
class ColaPanel extends IswcReactive {
  static override tag = 'cola-panel';
  static override css = css;
  static override template = PLANTILLA;
  static override deps = ['iswc-button', 'iswc-slider', 'iswc-tag', 'iswc-data-grid'];
  static override observed = ['api-base'];

  /** La última instantánea que llegó por el flujo de eventos. */
  #estado: Instantanea | null = null;
  /** Las rutas de la API que publica el servidor. */
  #rutas: Ruta[] = [];
  /** El flujo de eventos con la instantánea. */
  #fuente: EventSource | null = null;

  override onConnected(): void {
    this.#pintarEsqueleto();
    this.#conectar();
    this.#leerRutas();
  }

  override onDisconnected(): void {
    this.#fuente?.close();
    this.#fuente = null;
  }

  /** La raíz de la API: el mismo origen de la página salvo que se diga otra cosa. */
  get #base(): string {
    return (this.getAttribute('api-base') ?? '').replace(/\/+$/, '');
  }

  /** Una URL de la API a partir de su camino. */
  #url(camino: string): string {
    return `${this.#base}${camino}`;
  }

  /** El POST de control: lleva el token de admin si el servidor lo pide. */
  async #post(camino: string, cuerpo: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
    const cabeceras: Record<string, string> = { 'content-type': 'application/json' };
    const token = this.#valor('#token');
    if (token) cabeceras.authorization = `Bearer ${token}`;
    const respuesta = await fetch(this.#url(camino), { method: 'POST', headers: cabeceras, body: JSON.stringify(cuerpo) });
    const datos = (await respuesta.json()) as Record<string, unknown>;
    if (!respuesta.ok) throw new Error(String(datos.error ?? respuesta.status));
    return datos;
  }

  /** Abre el flujo de eventos y pinta la instantánea en cuanto llega. */
  #conectar(): void {
    this.#fuente?.close();
    this.#fuente = new EventSource(this.#url('/eventos'));
    this.#fuente.onmessage = (mensaje) => {
      this.#estado = JSON.parse(mensaje.data) as Instantanea;
      this.#pintarEstado();
    };
    this.#fuente.onerror = () => {
      this.#aviso('Se perdió el flujo de eventos con el servidor de la cola.');
    };
  }

  /** Lee las rutas de la API que publica el servidor. */
  async #leerRutas(): Promise<void> {
    try {
      const respuesta = await fetch(this.#url('/api'));
      this.#rutas = (await respuesta.json()) as Ruta[];
      this.#pintarRutas();
    } catch (e) {
      this.#aviso(`No se pudo leer la API del servidor: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  /** El valor de un control del panel. */
  #valor(selector: string): string {
    const el = this.shadowRoot?.querySelector<HTMLInputElement>(selector);
    return el?.value ?? '';
  }

  /** Avisa de un fallo sin tumbar el panel. */
  #aviso(texto: string): void {
    const bloque = this.shadowRoot?.querySelector<HTMLElement>('#aviso');
    if (!bloque) return;
    bloque.textContent = texto;
    bloque.hidden = false;
  }

  /** Prepara los controles y engancha los eventos (una sola vez). */
  #pintarEsqueleto(): void {
    const sombra = this.shadowRoot;
    if (!sombra) return;
    sombra.addEventListener('click', (e) => {
      const boton = (e.target as HTMLElement).closest?.<HTMLElement>('[data-accion]');
      if (!boton) return;
      void this.#accion(boton.dataset.accion ?? '', boton.dataset.valor ?? '');
    });
    sombra.addEventListener('change', (e) => {
      const slider = (e.target as HTMLElement).closest?.<HTMLElement & { value: number }>('iswc-slider[data-llave]');
      if (!slider) return;
      void this.#cota(slider.dataset.llave ?? '', slider.dataset.k ?? '', Number(slider.value));
    });
    sombra.querySelector('#tope')?.addEventListener('change', () => {
      void this.#post('/tope', { tope: Number(this.#valor('#tope')) });
    });
    sombra.querySelector('#pausa')?.addEventListener('click', () => {
      const pausada = this.shadowRoot?.querySelector('#estado-pausa')?.textContent === 'pausada';
      void this.#post('/pausa', { pausa: !pausada });
    });
    sombra.querySelector('#franja-guardar')?.addEventListener('click', () => {
      const activa = this.shadowRoot?.querySelector<HTMLInputElement>('#franja-activa')?.checked ?? false;
      void this.#post('/franja', { activa, desde: this.#valor('#franja-desde'), hasta: this.#valor('#franja-hasta') });
    });
    sombra.querySelector('#encolar')?.addEventListener('click', () => {
      const depende = this.#valor('#depende').split(',').map((s) => s.trim()).filter(Boolean);
      const nodo = this.#valor('#nodo');
      void this.#post('/cola', { brief: this.#valor('#brief'), prioridad: Number(this.#valor('#prioridad')), depende, nodo: nodo || null });
    });
  }

  /** Ejecuta la acción de un botón de la lista (suspender, reanudar o probar). */
  async #accion(accion: string, valor: string): Promise<void> {
    try {
      if (accion === 'suspender') await this.#post(`/llaves/${encodeURIComponent(valor)}/suspender`);
      if (accion === 'reanudar') await this.#post(`/llaves/${encodeURIComponent(valor)}/reanudar`, { forzar: true });
      if (accion === 'probar') {
        const r = await this.#post(`/nodos/${encodeURIComponent(valor)}/probar`);
        const ok = r.ok === true;
        this.#aviso(ok ? `Conexión correcta con el nodo ${valor}.` : `Sin conexión con el nodo ${valor}: ${String(r.error ?? r.codigo ?? '')}`);
      }
    } catch (e) {
      this.#aviso(e instanceof Error ? e.message : String(e));
    }
  }

  /** Cambia la cota de una llave (cinco horas o semanal). */
  async #cota(llave: string, cuota: string, valor: number): Promise<void> {
    try {
      await this.#post(`/llaves/${encodeURIComponent(llave)}/cota`, { [cuota]: valor });
    } catch (e) {
      this.#aviso(e instanceof Error ? e.message : String(e));
    }
  }

  /** Pinta la instantánea: control, franja, llaves, nodos y cola. */
  #pintarEstado(): void {
    const estado = this.#estado;
    const sombra = this.shadowRoot;
    if (!estado || !sombra) return;
    const tope = sombra.querySelector<HTMLInputElement>('#tope');
    if (tope && sombra.activeElement !== tope) tope.value = String(estado.tope ?? '');
    const pausa = sombra.querySelector('#estado-pausa');
    if (pausa) pausa.textContent = estado.pausaGlobal ? 'pausada' : 'activa';
    this.#pintarFranja(estado.franja);
    this.#pintarLlaves(estado.llaves);
    this.#pintarNodos(estado.nodos);
    this.#pintarCola(estado.trabajos);
  }

  /** Pinta la franja horaria (solo si el servidor la muestra). */
  #pintarFranja(franja: Franja | null): void {
    const sombra = this.shadowRoot;
    if (!sombra) return;
    const seccion = sombra.querySelector<HTMLElement>('#franja-sec');
    if (!seccion) return;
    seccion.hidden = !franja;
    if (!franja) return;
    if (!sombra.querySelector('#franja-sec')?.contains(sombra.activeElement)) {
      const activa = sombra.querySelector<HTMLInputElement>('#franja-activa');
      if (activa) activa.checked = !!franja.activa;
      const desde = sombra.querySelector<HTMLInputElement>('#franja-desde');
      if (desde) desde.value = franja.desde;
      const hasta = sombra.querySelector<HTMLInputElement>('#franja-hasta');
      if (hasta) hasta.value = franja.hasta;
    }
  }

  /** Pinta las llaves con sus dos quotas y el botón de suspender o reanudar. */
  #pintarLlaves(llaves: Llave[]): void {
    const contenedor = this.shadowRoot?.querySelector('#llaves');
    if (!contenedor) return;
    contenedor.innerHTML = llaves.map((llave) => `
      <div class="llave">
        <span class="dato"><b>${this.#escapar(llave.nombre)}</b> <small>${this.#escapar(llave.proveedor)}</small></span>
        <div class="cuotas">
          5 h <iswc-slider data-llave="${this.#escapar(llave.nombre)}" data-k="cincoHoras" level="${llave.uso.cincoHoras}" value="${llave.cota.cincoHoras}" track="none" step="5" min="0" max="100"></iswc-slider>
          semana <iswc-slider data-llave="${this.#escapar(llave.nombre)}" data-k="semanal" level="${llave.uso.semanal}" value="${llave.cota.semanal}" track="none" step="5" min="0" max="100"></iswc-slider>
        </div>
        <span>${llave.suspension
          ? `<iswc-tag>${this.#escapar(llave.suspension.estado)}: ${this.#escapar(llave.suspension.motivo)}</iswc-tag> <iswc-button data-accion="reanudar" data-valor="${this.#escapar(llave.nombre)}">Reanudar</iswc-button>`
          : `<iswc-button data-accion="suspender" data-valor="${this.#escapar(llave.nombre)}">Suspender</iswc-button>`}</span>
      </div>`).join('') || '<p class="dato">Sin llaves configuradas.</p>';
  }

  /** Pinta los nodos con su ocupación. */
  #pintarNodos(nodos: Nodo[]): void {
    const contenedor = this.shadowRoot?.querySelector('#nodos');
    if (!contenedor) return;
    contenedor.innerHTML = nodos.map((nodo) => `
      <div class="fila dato">
        <b>${this.#escapar(nodo.id)}</b> ${this.#escapar(nodo.tipo)} ${nodo.ocupados}/${nodo.tope} ${nodo.prestar ? '(presta)' : ''}
        <iswc-button data-accion="probar" data-valor="${this.#escapar(nodo.id)}">Probar</iswc-button>
      </div>`).join('') || '<p class="dato">Sin nodos dados de alta.</p>';
  }

  /** Pinta la cola en la rejilla de datos del kit. */
  #pintarCola(trabajos: Trabajo[]): void {
    const rejilla = this.shadowRoot?.querySelector('iswc-data-grid') as (HTMLElement & { columns?: unknown; rows?: unknown; data?: unknown }) | null;
    if (!rejilla) return;
    const filas: Fila[] = trabajos.filter((t) => t.estado !== 'retirado').map((t) => ({
      id: t.id,
      estado: t.estado,
      prioridad: t.prioridad,
      depende: t.depende.join(','),
      nodo: t.nodoAsignado ?? t.nodo ?? '',
      llave: t.llave ?? '',
      brief: t.brief.slice(0, 80),
    }));
    rejilla.columns = ['id', 'estado', 'prioridad', 'depende', 'nodo', 'llave', 'brief'].map((k) => ({ field: k, header: k }));
    rejilla.rows = filas;
    rejilla.data = filas;
  }

  /** Pinta las rutas de la API. */
  #pintarRutas(): void {
    const contenedor = this.shadowRoot?.querySelector('#api');
    if (!contenedor) return;
    contenedor.innerHTML = this.#rutas.map((ruta) => `
      <div class="dato"><code>${this.#escapar(ruta.metodo)} ${this.#escapar(ruta.ruta)}</code> — ${this.#escapar(ruta.descripcion)}</div>`).join('');
  }

  /** Escapa el texto que va al HTML del panel. */
  #escapar(texto: unknown): string {
    return String(texto ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  }
}

define(ColaPanel, 'ColaPanel');
