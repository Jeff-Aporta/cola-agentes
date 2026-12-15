# cola-agentes

Cola de agentes de IA (o de cualquier comando) con panel web. Sin dependencias npm: Node >= 20.

- Cola con **prioridades** y **dependencias** entre trabajos (pausar, reanudar, retirar, repriorizar).
- **Tope** global de agentes en paralelo y tope por nodo.
- **Llaves por proveedor** con máximo de agentes por llave, uso en ventanas de **5 h** y **semanal**, **cotas** (% del cupo) y **suspensión** automática (se levanta sola) o manual; reanudar forzado.
- **Pausa global** (detiene y devuelve a la cola lo que corre).
- **Nodos** locales o remotos por **SSH**, alta/baja/prueba de conexión desde la API, y **préstamo de cupos** entre nodos (`prestar: true`).
- **Turnos pesados**: semáforo FIFO por nodo para pruebas y builds (`src/turno-pesado.mjs`).
- **Franja automática** (horas en que se trabaja aunque haya pausa): presente, desactivada y oculta por defecto.
- **Panel web** con SSE: es un **plugin del kit** (`cola-agentes`), con su vista, su layout y su ruta; el armazón lo pone el plugin de interfaz del kit, no una copia local.

## El panel como plugin del kit

El panel **no es una página suelta**: es el plugin `cola-agentes` del ecosistema ISWC.

| Pieza | Dónde | Qué es |
|---|---|---|
| El componente | `src/js/components/cola/panel/cola-panel.{ts,scss,md,json}` | Todo el panel (control, franja, encolado, llaves, nodos, cola y API) como componente del plugin. |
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
cp cola.config.example.json cola.config.json
cp .env.example .env        # pon tus llaves y, si quieres, COLA_ADMIN_TOKEN
node --env-file=.env bin/cola.mjs
```

Abre `http://127.0.0.1:4390`.

## Configuración

Un único cargador (`src/config.mjs`) mezcla valores por defecto, `cola.config.json` (o `COLA_CONFIG` / `--config`) y variables de entorno, y valida el resultado.

| Campo | Qué es |
|---|---|
| `puerto`, `host` | Dónde escucha el panel (`COLA_PUERTO`, `COLA_HOST`). |
| `carpetaDatos` | Estado de ejecución (`COLA_DATOS`). |
| `tope` | Agentes en paralelo (`COLA_TOPE`). |
| `cotasPorDefecto` | `{ cincoHoras, semanal }` en % del cupo. |
| `lanzador.comando` | Plantilla del comando: `{brief}` (citado), `{carpeta}`, `{llave}` (NOMBRE de la variable de entorno). |
| `lanzador.unidadesPorMinuto` | Uso que suma cada minuto de agente a su llave. |
| `proveedores[].llaves[]` | `{ nombre, env, cupo5h, cupoSemanal, maxAgentes }`. `env` es el nombre de la variable, nunca el valor. |
| `nodos[]` | `{ id, tipo: local|ssh, destino, llaveSsh, puertoSsh, carpeta, tope, prestar }`. |
| `franja` | `{ activa, visible, desde, hasta, zona }`. Con `visible: false` no aparece en panel ni API. |

Sin VPS: deja solo el nodo `local`. Con VPS: añade un nodo `ssh` con tu destino y la ruta a tu llave SSH; el comando del agente debe existir allí y las variables de las llaves deben estar en el entorno remoto.

El uso de una llave también puede reportarse desde fuera: `POST /llaves/:nombre/uso {unidades}`.

## API

Todas las respuestas son JSON. Con `COLA_ADMIN_TOKEN` definido, los `POST` exigen `Authorization: Bearer <token>`. La lista viva está en `GET /api` y en el panel.

| Método | Ruta | Cuerpo |
|---|---|---|
| GET | `/estado.json` | — |
| GET | `/eventos` | SSE con el estado en cada cambio |
| POST | `/cola` | `{ brief, prioridad?, depende?, nodo?, proveedor?, carpeta? }` |
| POST | `/cola/:id/retirar` · `/pausar` · `/reanudar` | — |
| POST | `/cola/:id/prioridad` | `{ prioridad }` |
| POST | `/tope` | `{ tope }` |
| POST | `/pausa` | `{ pausa }` |
| POST | `/llaves/:nombre/cota` | `{ cincoHoras?, semanal? }` |
| POST | `/llaves/:nombre/suspender` | `{ motivo? }` |
| POST | `/llaves/:nombre/reanudar` | `{ forzar? }` |
| POST | `/llaves/:nombre/uso` | `{ unidades }` |
| POST | `/nodos` | `{ id, tipo, destino?, llaveSsh?, carpeta?, tope?, prestar? }` |
| POST | `/nodos/:id/baja` · `/nodos/:id/probar` | — |
| POST | `/franja` | `{ activa?, desde?, hasta?, zona? }` (solo con `franja.visible`) |

Ejemplo:

```sh
curl -X POST localhost:4390/cola -H 'content-type: application/json' -d '{"brief":"revisa las pruebas","prioridad":5}'
```

## Turnos pesados

```sh
node src/turno-pesado.mjs -- npm test
```

`COLA_TURNOS_PLAZAS`, `COLA_TURNO_ESPERA_MAX_MS` y `COLA_TURNO_MAX_MS` ajustan plazas, espera máxima y techo de duración (sale con código 75 si se agota).

## Lo de los agentes

| Dónde | Qué es |
|---|---|
| [`agents/specs/cola-agentes.md`](agents/specs/cola-agentes.md) | Qué garantiza la cola: qué trabajo entra, en qué orden sale, qué límites respeta y qué contrato cumplen la API y el panel. |
| [`agents/runbooks/encolar-y-seguir-un-encargo.md`](agents/runbooks/encolar-y-seguir-un-encargo.md) | El procedimiento repetible: encolar un trabajo y seguirlo hasta que termina (qué se toca cuando se queda esperando, cómo se levanta uno que falló). |
| [`agents/skills/cola-agentes/SKILL.md`](agents/skills/cola-agentes/SKILL.md) | La skill que se carga antes de usar la cola. |
| [`AGENTS.md`](AGENTS.md) | El índice maestro: todos los `.md` del repo (cero huérfanos). |

## El aviso al VPS (CI)

Cada push a `main` dispara `.github/workflows/avisar-vps.yml`: el VPS hace pull al momento, sin esperar al temporizador.

## Pruebas

```sh
deno task check            # el typecheck del componente (el kit se resuelve por CDN con su pin)
node --test pruebas/*.test.mjs   # las pruebas del gate
```

Sin red ni SSH reales: los procesos se simulan.

## Seguridad

Ver [SECURITY.md](SECURITY.md).

## Licencia

MIT.
