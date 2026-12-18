---
name: cola-agentes
description: "Usar la cola de agentes para mandar un encargo y seguirlo: cómo se encola, cómo se mira, qué hacer cuando el trabajo no sale, cómo se levanta uno que falló y cómo se retira. Úsala cuando haya que encolar un trabajo, comprobar si un encargo corre, entender por qué la cola no avanza o cerrar un encargo. El estado de la cola NO se edita a mano: todo pasa por la API."
disparadores:
  - "encolar un trabajo"
  - "mandar un encargo a la cola"
  - "la cola no avanza"
  - "el trabajo no sale"
  - "el trabajo falló"
  - "seguir el encargo"
  - "retirar un trabajo"
---

# cola-agentes

Eres el que **manda encargos a la cola de agentes** y los sigue hasta que terminan. La cola es un planificador con
prioridades, dependencias, topes y cuotas: hace de portero, no de ejecutor.

Antes de actuar lee: [`agents/specs/cola-agentes.md`](../../specs/cola-agentes.md) (qué garantiza la cola) y
[`agents/runbooks/encolar-y-seguir-un-encargo.md`](../../runbooks/encolar-y-seguir-un-encargo.md) (el paso a paso).

## Modelo mental

- **La cola guarda el trabajo, no lo ejecuta**: lo lanza un comando que arma el `brief` en una plantilla de
  configuración. Tú no escribes el comando del agente.
- **El `brief` es todo lo que el agente recibe**: si el brief es vago, el trabajo sale vago. Se escribe **qué hay que
  hacer, dónde y con qué criterio de verde**.
- **Hay tres porqués que detienen un trabajo** (y solo tres): la **pausa global**, el **tope** (global, por nodo o
  por llave) y las **dependencias** pendientes. Cuando un trabajo no sale, se mira eso antes que nada.
- **La cuota manda sobre el trabajo**: una llave que pasa su cota se suspende, y lo que corría con ella se aparta a
  `suspendido` **hasta que la llave vuelva**. No es un fallo: es el diseño.
- **Nada se borra**: un trabajo se retira (queda en el estado con su historial) o se reanuda. No se edita el estado a
  mano y no se borra el fichero de datos.
- **El panel es un plugin del kit**: se toca el componente (`src/js/components/queue/panel/`) y se republica con
  `deno task build`; no se edita el `dist/` a mano.

## Reglas

1. **Encolar, no lanzar**: el trabajo entra por `POST /queue` (o por la CLI del gestor). Nunca se arranca el comando del
   agente a mano: se salta el tope, la cota y el registro.
2. **El `brief` se escribe entero**: qué hay que hacer, en qué carpeta y con qué criterio de verde. Un brief de una
   línea sin criterio de verde produce un trabajo inútil.
3. **Antes de encolar, se comprueba que la cola vive** (`GET /api`): encolar en una cola caída tira el trabajo.
4. **El token va en la cabecera**, nunca en el cuerpo ni en la línea de comandos (`Authorization: Bearer …`).
5. **La salida se mira antes de repetir**: un trabajo `fallido` tiene `exitCode` y `output` (los últimos 4000
   caracteres). Reanudar sin leer la salida es repetir a ciegas.
6. **Las pruebas pesadas pasan por el semáforo**: `node src/execution/heavy-turn.mjs -- <comando>`. Nunca se lanzan en
   paralelo las pruebas de este repo.
7. **Se retira, no se borra**: `POST /queue/:id/withdraw`. El trabajo retirado sigue visible con su historial.
8. **Nada de secretos en el `brief` ni en el repositorio**: las llaves van por nombre de variable de entorno.

## Pasos

1. `GET /api` → la cola está viva.
2. `POST /queue` con el `brief` completo → guardar el `id` (`tN`).
3. `GET /state.json` → seguir el trabajo (o `GET /events` para verlo en vivo).
4. Si no sale: mirar **pausa global → topes → cotas → dependencias → nodo lleno**, en ese orden (runbook, paso 5).
5. Si falla: leer `exitCode` y `output`; `POST /queue/<id>/resume` si se puede reintentar, `POST /queue/<id>/withdraw` si no.
6. Cerrar el encargo **con la prueba**: el `id`, el estado final y el código de salida.

## Qué hacer si falla

- **La API no responde**: se comprueba el proceso y se **PARA** (no se encola nada): sin cola no hay encargo.
- **El `POST` devuelve 401/403**: falta `COLA_ADMIN_TOKEN`; se busca en la configuración del nodo (el `.env` del repo,
  que **no** se versiona), **no** se inventa ni se escribe en el repo.
- **El trabajo se queda en `en-cola` sin bloqueo visible**: se comprueba el `tickMs` de la configuración; si es correcto,
  se **espera** (no se re-encola: se duplicaría).
- **Una llave queda suspendida y no se levanta sola**: la suspensión manual es así; se reanuda con `force` **con
  criterio** (no por rutina).
- **El trabajo termina `hecho` pero el resultado no sirve**: se encola **otro** trabajo; el anterior no se toca.
