// nodos.mjs — ejecución de comandos en nodos locales o remotos por SSH, prueba de conexión y préstamo de cupos.
import { spawn } from 'node:child_process';

/** Argumentos de ssh para un nodo; la llave SSH se pasa por ruta, nunca por contenido. */
export function argsSsh(nodo, comando) {
  const a = ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=10'];
  if (nodo.llaveSsh) a.push('-i', nodo.llaveSsh);
  if (nodo.puertoSsh) a.push('-p', String(nodo.puertoSsh));
  a.push(nodo.destino, comando);
  return a;
}

/** Lanza un comando en el nodo. `spawner` se inyecta en pruebas. */
export function ejecutar(nodo, comando, { env = {}, spawner = spawn } = {}) {
  if (nodo.tipo === 'ssh') return spawner('ssh', argsSsh(nodo, comando), { stdio: ['ignore', 'pipe', 'pipe'] });
  return spawner(comando, { shell: true, cwd: nodo.carpeta, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
}

export function probarConexion(nodo, { spawner = spawn, timeoutMs = 15000 } = {}) {
  return new Promise((ok) => {
    const p = ejecutar(nodo, 'echo cola-ok', { spawner });
    let salida = '';
    const reloj = setTimeout(() => {
      p.kill?.();
      ok({ ok: false, error: 'tiempo agotado' });
    }, timeoutMs);
    p.stdout?.on('data', (d) => (salida += d));
    p.on('error', (e) => {
      clearTimeout(reloj);
      ok({ ok: false, error: e.message });
    });
    p.on('close', (codigo) => {
      clearTimeout(reloj);
      ok({ ok: codigo === 0 && salida.includes('cola-ok'), codigo });
    });
  });
}

/** Elige nodo: el pedido si tiene cupo; si no, uno que preste cupos; si no hay preferido, el más libre. */
export function elegirNodo(nodos, ocupacion, preferido) {
  const libre = (n) => (ocupacion[n.id] ?? 0) < n.tope;
  if (preferido) {
    const n = nodos.find((x) => x.id === preferido);
    if (n && libre(n)) return { nodo: n, prestado: false };
    const p = nodos.find((x) => x.id !== preferido && x.prestar && libre(x));
    return p ? { nodo: p, prestado: true } : null;
  }
  const libres = nodos.filter(libre).sort((a, b) => (ocupacion[a.id] ?? 0) / a.tope - (ocupacion[b.id] ?? 0) / b.tope);
  return libres[0] ? { nodo: libres[0], prestado: false } : null;
}
