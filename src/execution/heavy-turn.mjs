// heavy-turn.mjs — el semáforo por nodo para los procesos pesados (pruebas, builds) con la fila FIFO, el
// enfriamiento entre corridas, la purga de esperadores muertos, el techo de duración y la escritura atómica
// de la fila.
//   node src/execution/heavy-turn.mjs -- <comando...>    corre el comando cuando le toca
//   node src/execution/heavy-turn.mjs ver                muestra la fila
import { mkdirSync, rmdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
import { migrateLegacy, readEnv } from '../legacy-compat.mjs';

/** El fichero de la fila; el viejo (`turnos-pesados.json`) se sigue leyendo (migración de idioma, 11-dic-2026). */
const QUEUE_FILE = 'heavy-turns.json';
const LEGACY_QUEUE_FILE = 'turnos-pesados.json';

/**
 * Crea el semáforo de los turnos pesados.
 * @param {{folder: string, slots?: number, cooldownMs?: number, heartbeatMs?: number}} options
 * @returns {{path: string, read: () => any, request: (id: string, pid?: number) => Promise<void>, tryAcquire: (id: string) => Promise<boolean>, release: (id: string, durationMs?: number, killed?: boolean) => Promise<void>}}
 */
export function createHeavyTurns({ folder, slots = 1, cooldownMs = 15000, heartbeatMs = 120000 }) {
  mkdirSync(folder, { recursive: true });
  const path = join(folder, QUEUE_FILE);
  const legacyPath = join(folder, LEGACY_QUEUE_FILE);
  const lock = path + '.lock';
  const read = () => {
    for (const file of [path, legacyPath]) {
      try {
        return migrateLegacy(JSON.parse(readFileSync(file, 'utf8')));
      } catch {
        continue;
      }
    }
    return { queue: [], lastEnd: 0, cooldown: 0 };
  };
  const write = (queue) => {
    writeFileSync(path + '.tmp', JSON.stringify(queue));
    renameSync(path + '.tmp', path);
  };
  const alive = (pid) => {
    try {
      process.kill(pid, 0);
      return true;
    } catch {
      return false;
    }
  };
  async function withLock(fn) {
    for (let i = 0; i < 200; i++) {
      try {
        mkdirSync(lock);
        try {
          return fn();
        } finally {
          rmdirSync(lock);
        }
      } catch (error) {
        if (error.code !== 'EEXIST') throw error;
        await wait(25);
      }
    }
    throw new Error('cerrojo ocupado');
  }
  const purge = (queue, now) => (queue.queue = queue.queue.filter((entry) => alive(entry.pid) && now - entry.heartbeat < heartbeatMs));

  /**
   * Pide turno.
   * @param {string} id
   * @param {number} pid
   */
  async function request(id, pid = process.pid) {
    await withLock(() => {
      const queue = read();
      purge(queue, Date.now());
      queue.queue.push({ id, pid, heartbeat: Date.now(), active: false });
      write(queue);
    });
  }
  /** true si ya tiene plaza (y la marca activa). */
  async function tryAcquire(id) {
    return withLock(() => {
      const queue = read();
      const now = Date.now();
      purge(queue, now);
      const me = queue.queue.find((entry) => entry.id === id);
      if (!me) return false;
      me.heartbeat = now;
      const active = queue.queue.filter((entry) => entry.active).length;
      const ahead = queue.queue.filter((entry) => !entry.active).indexOf(me);
      const cooled = now - queue.lastEnd >= queue.cooldown;
      if (me.active || (active < slots && ahead === 0 && cooled)) me.active = true;
      write(queue);
      return me.active;
    });
  }
  /**
   * Devuelve el turno.
   * @param {string} id
   * @param {number} durationMs - Lo que duró la corrida (define el enfriamiento).
   * @param {boolean} killed - Si la corrida murió (el enfriamiento se salta).
   */
  async function release(id, durationMs = 0, killed = false) {
    await withLock(() => {
      const queue = read();
      queue.queue = queue.queue.filter((entry) => entry.id !== id);
      queue.lastEnd = Date.now();
      queue.cooldown = killed ? 0 : Math.min(180000, Math.max(cooldownMs, durationMs * 0.25));
      write(queue);
    });
  }
  return { path, read, request, tryAcquire, release };
}

/**
 * Corre el comando cuando le toca.
 * @param {string[]} argv
 */
async function main(argv) {
  const folder = readEnv(process.env, 'COLA_DATA_DIR', 'COLA_DATOS') ?? './datos';
  const slots = Number(readEnv(process.env, 'COLA_HEAVY_TURN_SLOTS', 'COLA_TURNOS_PLAZAS') ?? 1);
  const turns = createHeavyTurns({ folder, slots });
  if (argv[0] === 'ver') return console.log(JSON.stringify(turns.read(), null, 2));
  const separator = argv.indexOf('--');
  const command = argv.slice(separator + 1);
  if (!command.length) return console.error('uso: heavy-turn.mjs -- <comando...>');
  if (process.env.COLA_HEAVY_TURN_TAKEN === '1') return run(command, {});
  const id = `${process.pid}-${Date.now()}`;
  const maxWait = Number(readEnv(process.env, 'COLA_HEAVY_TURN_MAX_WAIT_MS', 'COLA_TURNO_ESPERA_MAX_MS') ?? 3600000);
  const ceiling = Number(readEnv(process.env, 'COLA_HEAVY_TURN_MAX_MS', 'COLA_TURNO_MAX_MS') ?? 1200000);
  await turns.request(id);
  const started = Date.now();
  while (!(await turns.tryAcquire(id))) {
    if (Date.now() - started > maxWait) {
      await turns.release(id, 0, true);
      console.error('espera de turno agotada');
      process.exit(75);
    }
    await wait(1000);
  }
  const begin = Date.now();
  const { code, killed } = await run(command, { COLA_HEAVY_TURN_TAKEN: '1' }, ceiling);
  await turns.release(id, Date.now() - begin, killed);
  process.exit(killed ? 75 : code);
}

/**
 * Corre el comando.
 * @param {string[]} command
 * @param {Record<string, string>} env - El entorno extra.
 * @param {number} ceiling - El techo de duración (0 = sin techo).
 * @returns {Promise<{code: number, killed: boolean}>}
 */
function run(command, env, ceiling = 0) {
  return new Promise((ok) => {
    const child = spawn(command[0], command.slice(1), { stdio: 'inherit', shell: process.platform === 'win32', env: { ...process.env, ...env } });
    let killed = false;
    const timer = ceiling ? setTimeout(() => ((killed = true), child.kill()), ceiling) : null;
    child.on('close', (code) => {
      clearTimeout(timer);
      ok({ code: code ?? 1, killed });
    });
  });
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) main(process.argv.slice(2));
