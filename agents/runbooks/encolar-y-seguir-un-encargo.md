---
name: encolar-y-seguir-un-encargo
description: "Encolar un trabajo en la cola de agentes y seguirlo hasta que termina: qué se mira, qué se toca cuando se queda esperando, cómo se recupera un trabajo fallido y cómo se retira. Úsalo cuando haya que mandar un encargo a la cola, comprobar si está corriendo, entender por qué un trabajo no sale o levantar uno que falló."
disparadores:
  - "encolar un encargo"
  - "mandar esto a la cola"
  - "seguir el trabajo"
  - "el trabajo no sale"
  - "el trabajo falló"
  - "levantar el trabajo"
  - "retirar el trabajo"
---

# Runbook: encolar un encargo y seguirlo hasta el final

**Qué resuelve**: mandar un trabajo a la cola de agentes y **saber en todo momento** en qué estado está, qué hacer
cuando se queda esperando y cómo cerrar el encargo sin dejar nada colgado.

**Cuándo se usa**: para todo trabajo que vaya a la cola (un agente de IA o cualquier comando largo). Para una
consulta rápida, mira la API directamente (§Rutas).

## Rutas

| Qué | PC | VPS |
|---|---|---|
| El repo | `D:/VPS/transversales/cola-agentes` | `/root/work/transversales/cola-agentes` |
| La cola (estado y datos) | `D:/VPS/dsh-agentes-trabajo` | `/root/dsh-agentes-trabajo` |
| La API del panel | `http://127.0.0.1:4390` | `http://127.0.0.1:4390` |
| El token de administración | `.env` del repo (`COLA_ADMIN_TOKEN`, no se versiona) | el `.env` del repo en el VPS (no se versiona) |
| El semáforo de pruebas pesadas | `node src/execution/heavy-turn.mjs` | el mismo |

## Pasos

1. **Comprobar que la cola está viva** (sin esto, encolar es tirar el trabajo):
   `curl -s http://127.0.0.1:4390/api`
   - **Verifica**: sale la lista de rutas (JSON) y el panel responde en `/`.
   - **Si falla**: la cola no está arrancada. Se comprueba el proceso (`pgrep -af "bin/queue.mjs"`) y se levanta con
     `node --env-file=.env bin/queue.mjs` (con la cwd en el repo). Si no hay proceso, **no se encola nada**: se avisa.

2. **Encolar el trabajo** (el `brief` es lo que el agente va a hacer; el `id` que devuelve es `t1`, `t2`, …):
   `curl -s -X POST http://127.0.0.1:4390/queue -H 'content-type: application/json' -d '{"brief":"<qué hay que hacer>","priority":10}'`
   - **Verifica**: la respuesta trae el `id` del trabajo y el estado `en-cola`.
   - **Si falla**: si la respuesta es `401` o `403`, falta el token: se añade `-H "authorization: Bearer $COLA_ADMIN_TOKEN"`.
     Si dice `brief requerido`, el `brief` va vacío: se escribe **qué hay que hacer y dónde** (es lo único que recibe el
     agente).

3. **Seguir el trabajo** (el estado completo, sin socks):
   `curl -s http://127.0.0.1:4390/state.json`
   - **Verifica**: el trabajo aparece en `jobs[]` con su `status` y su `assignedNode`.
   - **Si falla**: si el trabajo no está en la lista, se encoló en **otra** cola (otro nodo o otra instancia): se comprueba
     el `id` que devolvió el paso 2 y el `dataDir` de la configuración.

4. **Ver en vivo** (opcional; el flujo SSE emite el estado entero en cada cambio):
   `curl -sN http://127.0.0.1:4390/events`
   - **Verifica**: cada cambio de estado llega como una línea `data: {…}`.
   - **Si falla**: si no llega nada, no hay cambios que escuchar (o el panel ya no está conectado): se vuelve al paso 3.

5. **Si el trabajo no sale**, se mira **por qué**, en este orden (es la lista de bloqueos del gestor):
   1. **Pausa global**: `state.globalPause` a `true` → `POST /pause {"pause":false}` (salvo que la pausa sea
      deliberada: en ese caso se espera).
   2. **Límite**: `limit` (global) y `nodes[].busy` → si están al límite, el trabajo espera a que termine otro.
   3. **Llave suspendida**: `keys[].suspension` → si está `suspendida` por cota, se sube la cota con
      `POST /keys/<name>/quota` o se reanuda con `force` (`POST /keys/<name>/resume {"force":true}`).
   4. **Dependencias**: `job.dependsOn` → cada dependencia tiene que estar en `hecho`.
   5. **Nodo lleno**: el nodo pedido no tiene sitio y no hay otro que preste cupos (`lend: true`).
   - **Verifica**: tras quitar el bloqueo, el trabajo pasa a `corriendo` en el ciclo siguiente.
   - **Si falla**: si no hay ninguno de esos bloqueos y el trabajo sigue en `en-cola`, se mira el `tickMs` de la
     configuración (el ciclo que relanza): si es alto, se **espera**; si es 0 o negativo, se para y se reporta.

6. **Si el trabajo falló** (`status: "fallido"`):
   - **Verifica**: se mira `exitCode` y `output` (los **últimos 4000 caracteres**) del trabajo en `state.json`.
   - **Si se puede reintentar**: `POST /queue/<id>/resume` → vuelve a `en-cola` y cuenta un intento más.
   - **Si no se puede reintentar**: se **retira** (`POST /queue/<id>/withdraw`) y el encargo se reporta: un trabajo
     retirado **no** se borra, queda en el estado con su historial.

7. **Cerrar el encargo**: cuando el trabajo está en `hecho`, el encargo se da por cumplido **con la prueba**: el `id`
   del trabajo, su `exitCode` de salida y su `output`.
   - **Verifica**: el informe dice qué se encoló (`id`), en qué estado terminó y con qué código.
   - **Si falla**: si el trabajo terminó en `hecho` pero el resultado no sirve, se encola **otro** trabajo (no se
     reescribe el anterior).

## Apéndice: las pruebas pesadas de este repo

Las pruebas y los builds pesados **no** se lanzan sueltos: pasan por el semáforo (`FIFO` por nodo, con enfriamiento
entre corridas):

```sh
node src/execution/heavy-turn.mjs -- node --test tests/*.test.mjs
```

- **Verifica**: el comando sale con el código del propio comando y el semáforo queda libre (`node src/execution/heavy-turn.mjs ver`).
- **Si falla**: con el código **75** se agotó la espera o se pasó del techo: se espera y se reintenta (no se relaja el
  semáforo para saltarse la fila).

## Informe (formato fijo)

- **RESULTADO**: `verde` | `rojo` | `parcial` — y por qué, en una línea.
- **Encargo**: el `id` del trabajo (`tN`) y su `brief` (una línea).
- **Estado final**: el estado del trabajo y su `exitCode` de salida.
- **Qué se tocó**: las rutas de la API que se usaron (encolar, pausar, reanudar, retirar, cota).
- **Prueba**: el `id`, el `exitCode` y el trozo de `output` que demuestra el resultado.
- **Si quedó algo pendiente**: el trabajo y su estado (nunca se retira en silencio).
