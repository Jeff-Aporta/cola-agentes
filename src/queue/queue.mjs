// queue.mjs — la cola: prioridades, dependencias y estados de cada trabajo (funciones puras sobre el estado).
/** Los estados de un trabajo. Los VALORES van en español porque los muestra el panel. */
export const STATES = ['en-cola', 'pausado', 'corriendo', 'suspendido', 'hecho', 'fallido', 'retirado'];

/**
 * Encola un trabajo.
 * @param {any} state - El estado de la cola.
 * @param {{brief: string, priority?: number, dependsOn?: string[], node?: string | null, provider?: string | null, folder?: string | null}} datos
 * @param {number} now - El instante (para las pruebas).
 * @returns {any} El trabajo encolado.
 */
export function enqueue(state, { brief, priority = 0, dependsOn = [], node = null, provider = null, folder = null }, now = Date.now()) {
  if (typeof brief !== 'string' || !brief.trim()) throw new Error('brief requerido');
  state.sequence += 1;
  const job = {
    id: `t${state.sequence}`,
    brief,
    priority: Number(priority) || 0,
    dependsOn: [].concat(dependsOn).filter(Boolean),
    node,
    provider,
    folder,
    status: 'en-cola',
    createdAt: now,
    attempts: 0,
  };
  state.jobs.push(job);
  return job;
}

/**
 * Busca un trabajo por su id.
 * @param {any} state
 * @param {string} id
 * @returns {any} El trabajo o `undefined`.
 */
export const find = (state, id) => state.jobs.find((job) => job.id === id);

/**
 * Busca un trabajo o falla.
 * @param {any} state
 * @param {string} id
 * @returns {any} El trabajo.
 */
function mustFind(state, id) {
  const job = find(state, id);
  if (!job) throw new Error(`no existe ${id}`);
  return job;
}

/**
 * Retira un trabajo de la cola.
 * @param {any} state
 * @param {string} id
 * @returns {any} El trabajo retirado.
 */
export function withdraw(state, id) {
  const job = mustFind(state, id);
  job.status = 'retirado';
  return job;
}

/**
 * Pausa un trabajo.
 * @param {any} state
 * @param {string} id
 * @returns {any} El trabajo pausado.
 */
export function pause(state, id) {
  const job = mustFind(state, id);
  if (['en-cola', 'corriendo', 'suspendido'].includes(job.status)) job.status = 'pausado';
  return job;
}

/**
 * Devuelve un trabajo a la cola.
 * @param {any} state
 * @param {string} id
 * @returns {any} El trabajo reanudado.
 */
export function resume(state, id) {
  const job = mustFind(state, id);
  if (['pausado', 'suspendido', 'fallido'].includes(job.status)) job.status = 'en-cola';
  return job;
}

/**
 * Cambia la prioridad de un trabajo.
 * @param {any} state
 * @param {string} id
 * @param {number} priority
 * @returns {any} El trabajo.
 */
export function changePriority(state, id, priority) {
  const job = mustFind(state, id);
  job.priority = Number(priority) || 0;
  return job;
}

/** Listo = en cola y con todas sus dependencias hechas. */
export function ready(state) {
  const done = (id) => find(state, id)?.status === 'hecho';
  return state.jobs
    .filter((job) => job.status === 'en-cola' && job.dependsOn.every(done))
    .sort((a, b) => b.priority - a.priority || a.createdAt - b.createdAt);
}

/**
 * Los trabajos que están corriendo.
 * @param {any} state
 * @returns {any[]}
 */
export const running = (state) => state.jobs.filter((job) => job.status === 'corriendo');
