# cola-agentes

Cola de agentes de IA (o de cualquier comando) con panel web. Sin dependencias npm: Node >= 20.

- Cola con **prioridades** y **dependencias** entre trabajos (pausar, reanudar, retirar, repriorizar).
- **Tope** global de agentes en paralelo y tope por nodo.
- **Llaves por proveedor** con máximo de agentes por llave, uso en ventanas de **5 h** y **semanal**, **cotas** (% del cupo) y **suspensión** automática (se levanta sola) o manual; reanudar forzado.
- **Pausa global** (detiene y devuelve a la cola lo que corre).
- **Nodos** locales o remotos por **SSH**, alta/baja/prueba de conexión desde la API, y **préstamo de cupos** entre nodos (`prestar: true`).
- **Turnos pesados**: semáforo FIFO por nodo para pruebas y builds (`src/turno-pesado.mjs`).
- **Franja automática** (horas en que se trabaja aunque haya pausa): presente, desactivada y oculta por defecto.
- **Panel web** con SSE, construido con el kit iswc por CDN (pineado a SHA).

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

## Pruebas

```sh
node --test pruebas/
```

Sin red ni SSH reales: los procesos se simulan.

## Seguridad

Ver [SECURITY.md](SECURITY.md).

## Licencia

MIT.
