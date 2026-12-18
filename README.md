# cola-agentes

Cola de agentes de IA (o de cualquier comando) con panel web. Sin dependencias npm: Node >= 20.

- Cola con **prioridades** y **dependencias** entre trabajos (pausar, reanudar, retirar, repriorizar).
- **Límite** global de agentes en paralelo y límite por nodo.
- **Llaves por proveedor** con máximo de agentes por llave, uso en ventanas de **5 h** y **semanal**, **cotas** (% del cupo) y **suspensión** automática (se levanta sola) o manual; reanudar forzado.
- **Pausa global** (detiene y devuelve a la cola lo que corre).
- **Nodos** locales o remotos por **SSH**, alta/baja/prueba de conexión desde la API, y **préstamo de cupos** entre nodos (`lend: true`).
- **Turnos pesados**: semáforo FIFO por nodo para pruebas y builds (`src/execution/heavy-turn.mjs`).
- **Franja automática** (horas en que se trabaja aunque haya pausa): presente, desactivada y oculta por defecto.
- **Panel web** con SSE: es un **plugin del kit** (`cola-agentes`), con su vista, su layout y su ruta; el armazón lo pone el plugin de interfaz del kit, no una copia local.

## El idioma del código (autor, 11-dic-2026)

- Los **ficheros, las carpetas y los identificadores** van en **inglés** (`src/queue/queue.mjs`, `createManager`,
  `limit`, `keys`, `jobs`…).
- Los **comentarios y los documentos** van en **español** (este README, las specs, los runbooks y las skills).
- Los **textos de la interfaz** (los que ve el operador) van en **español**, y los **valores** del estado de un
  trabajo (`en-cola`, `hecho`, `fallido`…) también: los muestra el panel tal cual.
- Lo **público** que no se puede romper (el nombre del repo y del plugin, el tag `cola-panel`, el prefijo `cola-` y la
  ruta publicada del módulo) **se queda**: en esta ola se publica el SHA nuevo con los nombres viejos y el nombre
  nuevo llega en la ola siguiente.
- Las **claves viejas** (en español) de la configuración, del estado y de los cuerpos de la API se siguen leyendo
  (`src/legacy-compat.mjs`), y las **rutas viejas** siguen funcionando: el periodo de gracia termina en la Ola 6.

## El panel como plugin del kit

El panel **no es una página suelta**: es el plugin `cola-agentes` del ecosistema ISWC.

| Pieza | Dónde | Qué es |
|---|---|---|
| El componente | `src/js/components/queue/panel/queue-panel.{ts,scss,md,json}` | Todo el panel (control, franja, encolado, llaves, nodos, cola y API) como componente del plugin. |
| La vista | `view/panel/index.html` | La página del panel: monta `<iswc-app-shell>` (el armazón del kit) y `<cola-panel>`. |
| La demo | `view/demo/manifest.json` y `view/demo/panel/index.html` | El playground del plugin: el catálogo de la galería y la página de la demo del panel. |
| El layout | el manifiesto, `layouts.panel` | El armazón del panel: `iswc-app-shell`, del **plugin de interfaz del kit** (`iswc-ui-kit`). |
| La ruta | el manifiesto, `rutas["/cola"]` | La ruta que enruta el gateway del kit. |
| El manifiesto | `dist/cdn/plugin.json` | `iswc-plugin/v1`: el tag `cola-panel`, la vista, el layout, la ruta y de dónde saca los datos. |

Reglas que se respetan:

- **Consumo solo por CDN** con **pin SHA de 40 hex** (nunca `main`, nunca un SHA corto): el kit, el plugin de interfaz y el de datos entran por jsDelivr con su pin.
- **Nada de copia local del armazón**: la plantilla del panel la sirve el plugin de interfaz del kit (`<iswc-app-shell>`); lo único local es el componente del panel.
- **Una sola implementación**: el build es el conversor del kit (`construirApp`), no una copia.
- El servidor sirve la vista en `/` y los módulos publicados en `/dist/cdn/*`.
- La **ruta publicada** del módulo no cambia en esta ola: el build publica el módulo en inglés también en la ruta
  vieja (`dist/cdn/js/components/cola/panel/cola-panel.min.mjs`) como **alias temporal**.

El build (el conversor del kit, al mismo SHA que el pin):

```sh
deno task build      # SCSS + módulos + manifiesto + registrador
```

En un nodo sin salida a jsDelivr, el conversor se toma de un espejo local del kit:

```sh
ISWC_KIT_LOCAL=/ruta/al/is-webcomponents/dist/cdn deno task build
```

## Instalación

```sh
git clone https://github.com/Jeff-Aporta/cola-agentes.git
cd cola-agentes
cp queue.config.example.json queue.config.json
cp .env.example .env        # pon tus llaves y, si quieres, COLA_ADMIN_TOKEN
node --env-file=.env bin/queue.mjs
```

Abre `http://127.0.0.1:4390`.

## Configuración

Un único cargador (`src/service/config.mjs`) mezcla valores por defecto, `queue.config.json` (o `COLA_CONFIG` / `--config`) y variables de entorno, y valida el resultado.

| Campo | Qué es |
|---|---|
| `port`, `host` | Dónde escucha el panel (`COLA_PORT`, `COLA_HOST`). |
| `dataDir` | Estado de ejecución (`COLA_DATA_DIR`). |
| `limit` | Agentes en paralelo (`COLA_LIMIT`). |
| `defaultQuotas` | `{ fiveHours, weekly }` en % del cupo. |
| `launcher.command` | Plantilla del comando: `{brief}` (citado), `{folder}`, `{key}` (NOMBRE de la variable de entorno). |
| `launcher.unitsPerMinute` | Uso que suma cada minuto de agente a su llave. |
| `providers[].keys[]` | `{ name, env, quota5h, quotaWeekly, maxAgents }`. `env` es el nombre de la variable, nunca el valor. |
| `nodes[]` | `{ id, type: local|ssh, target, sshKey, sshPort, folder, limit, lend }`. |
| `timeWindow` | `{ active, visible, from, to, zone }`. Con `visible: false` no aparece en panel ni API. |
| `heavyTurns` | `{ slots, cooldownMs, maxWaitMs, maxDurationMs }`. |

Sin VPS: deja solo el nodo `local`. Con VPS: añade un nodo `ssh` con tu destino y la ruta a tu llave SSH; el comando del agente debe existir allí y las variables de las llaves deben estar en el entorno remoto.

El uso de una llave también puede reportarse desde fuera: `POST /keys/:name/usage {units}`.

## API

Todas las respuestas son JSON. Con `COLA_ADMIN_TOKEN` definido, los `POST` exigen `Authorization: Bearer <token>`. La lista viva está en `GET /api` y en el panel.

| Método | Ruta | Cuerpo |
|---|---|---|
| GET | `/state.json` | — |
| GET | `/events` | SSE con el estado en cada cambio |
| POST | `/queue` | `{ brief, priority?, dependsOn?[], node?, provider?, folder? }` |
| POST | `/queue/:id/withdraw` · `/pause` · `/resume` | — |
| POST | `/queue/:id/priority` | `{ priority }` |
| POST | `/limit` | `{ limit }` |
| POST | `/pause` | `{ pause }` |
| POST | `/keys/:name/quota` | `{ fiveHours?, weekly? }` |
| POST | `/keys/:name/suspend` | `{ reason? }` |
| POST | `/keys/:name/resume` | `{ force? }` |
| POST | `/keys/:name/usage` | `{ units }` |
| POST | `/nodes` | `{ id, type, target?, sshKey?, folder?, limit?, lend? }` |
| POST | `/nodes/:id/remove` · `/nodes/:id/test` | — |
| POST | `/time-window` | `{ active?, from?, to?, zone? }` (solo con `timeWindow.visible`) |

Las **rutas viejas** (`/estado.json`, `/eventos`, `/cola`, `/tope`, `/pausa`, `/franja`, `/llaves/:name/…`,
`/nodos/…`) siguen funcionando durante el periodo de gracia (se retiran en la Ola 6 de la migración de idioma).

Ejemplo:

```sh
curl -X POST localhost:4390/queue -H 'content-type: application/json' -d '{"brief":"revisa las pruebas","priority":5}'
```

## Turnos pesados

```sh
node src/execution/heavy-turn.mjs -- npm test
```

`COLA_HEAVY_TURN_SLOTS`, `COLA_HEAVY_TURN_MAX_WAIT_MS` y `COLA_HEAVY_TURN_MAX_MS` ajustan plazas, espera máxima y techo de duración (sale con código 75 si se agota).

## Pruebas

```sh
deno task check            # el typecheck del componente (el kit se resuelve por CDN con su pin)
node --test tests/         # las pruebas del gate
```

Sin red ni SSH reales: los procesos se simulan.

## Seguridad

Ver [SECURITY.md](SECURITY.md).

## Licencia

MIT.
