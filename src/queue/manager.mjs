// manager.mjs — el ciclo: recalcula las suspensiones, aparca los agentes de las llaves suspendidas y lanza los
// trabajos listos respetando la pausa global, la franja, el límite global, el límite por nodo (con préstamo) y
// el máximo de agentes por llave.
import { EventEmitter } from 'node:events';
import { allKeys } from '../service/config.mjs';
import { createStore } from './store.mjs';
import { ready, running, find } from './queue.mjs';
import { computeSuspensions, keyUsable, recordUsage, percentages, quotaOf } from '../limits/quotas.mjs';
import { withinTimeWindow } from '../limits/time-window.mjs';
import { exec, pickNode } from '../execution/nodes.mjs';
import { buildCommand } from '../execution/launcher.mjs';

/**
 * Crea el gestor de la cola.
 * @param {any} config - La configuración.
 * @param {{spawner?: any, clock?: () => number}} options - El spawner (las pruebas) y el reloj.
 * @returns {any} El gestor.
 */
export function createManager(config, { spawner, clock = () => Date.now() } = {}) {
  const store = createStore(config.dataDir);
  const state = store.load();
  const events = new EventEmitter();
  const processes = new Map();
  // Al arrancar, lo que figuraba corriendo ya no tiene proceso: vuelve a la cola.
  for (const job of running(state)) job.status = 'en-cola';

  const nodes = () => [...config.nodes, ...state.extraNodes].filter((node) => !state.removedNodes.includes(node.id));
  const keys = () => allKeys(config);
  const limit = () => state.limit ?? config.limit;
  const timeWindow = () => ({ ...config.timeWindow, ...(state.timeWindow ?? {}) });

  function save() {
    store.save(state);
    events.emit('change', snapshot());
  }

  /**
   * Detiene un trabajo (mata su proceso si lo tiene).
   * @param {any} job
   * @param {string} status - El estado nuevo.
   */
  function stop(job, status) {
    const child = processes.get(job.id);
    job.status = status;
    if (child) {
      child.parked = true;
      child.kill?.();
    }
  }

  /**
   * Elige la llave del trabajo (la primera utilizable con cupo).
   * @param {any} job
   * @param {Record<string, number>} usage - Los agentes por llave.
   * @returns {any} La llave, o `null`.
   */
  function pickKey(job, usage) {
    return keys().find((key) => (!job.provider || key.provider === job.provider) && keyUsable(state, key.name) && (usage[key.name] ?? 0) < key.maxAgents);
  }

  /**
   * Lanza un trabajo en un nodo.
   * @param {any} job
   * @param {any} node
   * @param {any} key
   * @param {boolean} lent - Si el cupo del nodo es prestado.
   */
  function launch(job, node, key, lent) {
    const command = buildCommand(config.launcher.command, { brief: job.brief, folder: job.folder ?? node.folder, key: key?.env ?? '' });
    const started = clock();
    Object.assign(job, { status: 'corriendo', assignedNode: node.id, key: key?.name ?? null, lent, startedAt: started, attempts: job.attempts + 1 });
    const child = exec(node, command, { spawner });
    processes.set(job.id, child);
    let output = '';
    const saveOutput = (data) => (output = (output + data).slice(-4000));
    child.stdout?.on('data', saveOutput);
    child.stderr?.on('data', saveOutput);
    const finish = (code) => {
      if (!processes.has(job.id)) return;
      processes.delete(job.id);
      const minutes = (clock() - started) / 60000;
      if (key) recordUsage(state, key.name, minutes * (config.launcher.unitsPerMinute ?? 1), clock());
      job.output = output;
      job.finishedAt = clock();
      if (!child.parked) job.status = code === 0 ? 'hecho' : 'fallido';
      job.exitCode = code;
      cycle();
    };
    child.on('close', finish);
    child.on('error', (error) => {
      output += String(error.message);
      finish(-1);
    });
  }

  /** El ciclo: lo que se puede lanzar, se lanza. */
  function cycle() {
    const now = clock();
    computeSuspensions(state, config, keys(), now);
    for (const job of running(state)) if (job.key && !keyUsable(state, job.key)) stop(job, 'suspendido');
    for (const job of state.jobs.filter((item) => item.status === 'suspendido')) if (!job.key || keyUsable(state, job.key)) job.status = 'en-cola';
    const paused = state.globalPause && !withinTimeWindow(timeWindow(), new Date(now));
    if (!paused) {
      for (const job of ready(state)) {
        const active = running(state);
        if (active.length >= limit()) break;
        const occupancy = {};
        const usage = {};
        for (const item of active) {
          occupancy[item.assignedNode] = (occupancy[item.assignedNode] ?? 0) + 1;
          if (item.key) usage[item.key] = (usage[item.key] ?? 0) + 1;
        }
        const key = keys().length ? pickKey(job, usage) : null;
        if (keys().length && !key) continue;
        const chosen = pickNode(nodes(), occupancy, job.node);
        if (!chosen) continue;
        launch(job, chosen.node, key, chosen.lend);
      }
    }
    save();
  }

  /**
   * Pausa (o reanuda) toda la cola.
   * @param {boolean} on
   */
  function pauseAll(on) {
    state.globalPause = !!on;
    if (on && !withinTimeWindow(timeWindow())) for (const job of running(state)) stop(job, 'en-cola');
    cycle();
  }

  /** La instantánea del estado (la que va por el flujo de eventos). */
  function snapshot() {
    const now = clock();
    return {
      t: now,
      limit: limit(),
      globalPause: state.globalPause,
      timeWindow: timeWindow().visible ? { ...timeWindow(), inside: withinTimeWindow(timeWindow(), new Date(now)) } : null,
      nodes: nodes().map(({ id, type, limit: nodeLimit, lend }) => ({ id, type, limit: nodeLimit, lend, busy: running(state).filter((job) => job.assignedNode === id).length })),
      keys: keys().map((key) => ({ name: key.name, provider: key.provider, maxAgents: key.maxAgents, usage: percentages(state, key, now), quota: quotaOf(state, config, key.name), suspension: state.suspensions[key.name] ?? null })),
      jobs: state.jobs.map(({ output, ...job }) => job),
    };
  }

  let timer = null;
  return {
    state,
    events,
    config,
    cycle,
    snapshot,
    pauseAll,
    nodes,
    keys,
    find: (id) => find(state, id),
    stop,
    start() {
      cycle();
      timer = setInterval(cycle, config.tickMs);
      timer.unref?.();
    },
    shutdown() {
      clearInterval(timer);
      for (const child of processes.values()) {
        child.parked = true;
        child.kill?.();
      }
    },
  };
}
