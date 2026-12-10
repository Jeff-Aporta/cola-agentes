// turno-pesado.mjs — semáforo por nodo para procesos pesados (pruebas, builds) con fila FIFO, enfriamiento entre
// corridas, purga de esperadores muertos, techo de duración y escritura atómica de la fila.
//   node src/turno-pesado.mjs -- <comando...>    corre el comando cuando le toca
//   node src/turno-pesado.mjs ver                muestra la fila
import { mkdirSync, rmdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { setTimeout as esperar } from 'node:timers/promises';

export function crearTurnos({ carpeta, plazas = 1, enfriamientoMs = 15000, latidoMs = 120000 }) {
  mkdirSync(carpeta, { recursive: true });
  const ruta = join(carpeta, 'turnos-pesados.json');
  const cerrojo = ruta + '.lock';
  const leer = () => {
    try {
      return JSON.parse(readFileSync(ruta, 'utf8'));
    } catch {
      return { fila: [], ultimoFin: 0, enfriar: 0 };
    }
  };
  const escribir = (f) => {
    writeFileSync(ruta + '.tmp', JSON.stringify(f));
    renameSync(ruta + '.tmp', ruta);
  };
  const vivo = (pid) => {
    try {
      process.kill(pid, 0);
      return true;
    } catch {
      return false;
    }
  };
  async function conCerrojo(fn) {
    for (let i = 0; i < 200; i++) {
      try {
        mkdirSync(cerrojo);
        try {
          return fn();
        } finally {
          rmdirSync(cerrojo);
        }
      } catch (e) {
        if (e.code !== 'EEXIST') throw e;
        await esperar(25);
      }
    }
    throw new Error('cerrojo ocupado');
  }
  const purgar = (f, ahora) => (f.fila = f.fila.filter((e) => vivo(e.pid) && ahora - e.latido < latidoMs));

  async function pedir(id, pid = process.pid) {
    await conCerrojo(() => {
      const f = leer();
      purgar(f, Date.now());
      f.fila.push({ id, pid, latido: Date.now(), activo: false });
      escribir(f);
    });
  }
  /** true si ya tiene plaza (y la marca activa). */
  async function intentar(id) {
    return conCerrojo(() => {
      const f = leer();
      const ahora = Date.now();
      purgar(f, ahora);
      const yo = f.fila.find((e) => e.id === id);
      if (!yo) return false;
      yo.latido = ahora;
      const activos = f.fila.filter((e) => e.activo).length;
      const delante = f.fila.filter((e) => !e.activo).indexOf(yo);
      const enfriado = ahora - f.ultimoFin >= f.enfriar;
      if (yo.activo || (activos < plazas && delante === 0 && enfriado)) yo.activo = true;
      escribir(f);
      return yo.activo;
    });
  }
  async function soltar(id, duracionMs = 0, matado = false) {
    await conCerrojo(() => {
      const f = leer();
      f.fila = f.fila.filter((e) => e.id !== id);
      f.ultimoFin = Date.now();
      f.enfriar = matado ? 0 : Math.min(180000, Math.max(enfriamientoMs, duracionMs * 0.25));
      escribir(f);
    });
  }
  return { ruta, leer, pedir, intentar, soltar };
}

async function principal(argv) {
  const carpeta = process.env.COLA_DATOS ?? './datos';
  const turnos = crearTurnos({ carpeta, plazas: Number(process.env.COLA_TURNOS_PLAZAS ?? 1) });
  if (argv[0] === 'ver') return console.log(JSON.stringify(turnos.leer(), null, 2));
  const i = argv.indexOf('--');
  const cmd = argv.slice(i + 1);
  if (!cmd.length) return console.error('uso: turno-pesado.mjs -- <comando...>');
  if (process.env.COLA_TURNO_TOMADO === '1') return correr(cmd, {});
  const id = `${process.pid}-${Date.now()}`;
  const esperaMax = Number(process.env.COLA_TURNO_ESPERA_MAX_MS ?? 3600000);
  const techo = Number(process.env.COLA_TURNO_MAX_MS ?? 1200000);
  await turnos.pedir(id);
  const t0 = Date.now();
  while (!(await turnos.intentar(id))) {
    if (Date.now() - t0 > esperaMax) {
      await turnos.soltar(id, 0, true);
      console.error('espera de turno agotada');
      process.exit(75);
    }
    await esperar(1000);
  }
  const inicio = Date.now();
  const { codigo, matado } = await correr(cmd, { COLA_TURNO_TOMADO: '1' }, techo);
  await turnos.soltar(id, Date.now() - inicio, matado);
  process.exit(matado ? 75 : codigo);
}

function correr(cmd, env, techo = 0) {
  return new Promise((ok) => {
    const p = spawn(cmd[0], cmd.slice(1), { stdio: 'inherit', shell: process.platform === 'win32', env: { ...process.env, ...env } });
    let matado = false;
    const r = techo ? setTimeout(() => ((matado = true), p.kill()), techo) : null;
    p.on('close', (codigo) => {
      clearTimeout(r);
      ok({ codigo: codigo ?? 1, matado });
    });
  });
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) principal(process.argv.slice(2));
