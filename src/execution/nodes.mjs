// nodes.mjs — la ejecución de comandos en nodos locales o remotos por SSH, la prueba de conexión y el
// préstamo de cupos.
import { spawn } from 'node:child_process';

/**
 * Los argumentos de ssh para un nodo; la llave SSH se pasa por ruta, nunca por contenido.
 * @param {any} node
 * @param {string} command
 * @returns {string[]}
 */
export function sshArgs(node, command) {
  const args = ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=10'];
  if (node.sshKey) args.push('-i', node.sshKey);
  if (node.sshPort) args.push('-p', String(node.sshPort));
  args.push(node.target, command);
  return args;
}

/**
 * Lanza un comando en el nodo. `spawner` se inyecta en las pruebas.
 * @param {any} node
 * @param {string} command
 * @param {{env?: Record<string, string>, spawner?: typeof spawn}} options
 * @returns {any} El proceso.
 */
export function exec(node, command, { env = {}, spawner = spawn } = {}) {
  if (node.type === 'ssh') return spawner('ssh', sshArgs(node, command), { stdio: ['ignore', 'pipe', 'pipe'] });
  return spawner(command, { shell: true, cwd: node.folder, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
}

/**
 * Prueba la conexión con un nodo.
 * @param {any} node
 * @param {{spawner?: typeof spawn, timeoutMs?: number}} options
 * @returns {Promise<{ok: boolean, error?: string, code?: number}>}
 */
export function testConnection(node, { spawner = spawn, timeoutMs = 15000 } = {}) {
  return new Promise((ok) => {
    const child = exec(node, 'echo cola-ok', { spawner });
    let output = '';
    const clock = setTimeout(() => {
      child.kill?.();
      ok({ ok: false, error: 'tiempo agotado' });
    }, timeoutMs);
    child.stdout?.on('data', (data) => (output += data));
    child.on('error', (error) => {
      clearTimeout(clock);
      ok({ ok: false, error: error.message });
    });
    child.on('close', (code) => {
      clearTimeout(clock);
      ok({ ok: code === 0 && output.includes('cola-ok'), code });
    });
  });
}

/**
 * Elige nodo: el pedido si tiene cupo; si no, uno que preste cupos; si no hay preferido, el más libre.
 * @param {any[]} nodes
 * @param {Record<string, number>} occupancy - Los agentes que lleva cada nodo.
 * @param {string | null} preferred - El nodo pedido.
 * @returns {{node: any, lend: boolean} | null}
 */
export function pickNode(nodes, occupancy, preferred) {
  const hasRoom = (node) => (occupancy[node.id] ?? 0) < node.limit;
  if (preferred) {
    const node = nodes.find((candidate) => candidate.id === preferred);
    if (node && hasRoom(node)) return { node, lend: false };
    const lender = nodes.find((candidate) => candidate.id !== preferred && candidate.lend && hasRoom(candidate));
    return lender ? { node: lender, lend: true } : null;
  }
  const freeNodes = nodes.filter(hasRoom).sort((a, b) => (occupancy[a.id] ?? 0) / a.limit - (occupancy[b.id] ?? 0) / b.limit);
  return freeNodes[0] ? { node: freeNodes[0], lend: false } : null;
}
