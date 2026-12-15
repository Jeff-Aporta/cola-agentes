---
name: cola-agentes
description: "Qué garantiza la cola de agentes: qué trabajo entra, en qué orden sale, qué límites respeta (tope global, tope por nodo con préstamo, tope por llave, cotas por cuota, pausa global, franja y turnos pesados) y qué contrato cumplen la API y el panel. Úsala cuando hay que saber qué promete la cola, qué estados tiene un trabajo o qué reglas rigen el gasto."
disparadores:
  - "qué es la cola de agentes"
  - "qué garantiza la cola"
  - "el contrato de la cola"
  - "los estados de un trabajo"
  - "cómo se limita el gasto de una llave"
  - "qué reglas rigen la cola"
---

# Spec: la cola de agentes

**Qué es**: un planificador de trabajos (un agente de IA o cualquier comando) con **prioridades**, **dependencias**,
**límites de gasto** y **panel web**. El trabajo entra por la API, sale cuando hay sitio y su estado se puede ver y
corregir en vuelo.

Esta spec es del **QUÉ**: qué promete el sistema y qué se observa desde fuera. El **CÓMO** (el gestor, el almacén, el
lanzador, el servidor) vive en el código y aquí no se describe.

## 1. El trabajo que entra

Un trabajo se encola con un `brief` (la orden para el agente) y, si hace falta, con:

| Campo | Qué significa |
|---|---|
| `prioridad` | Orden de salida: **mayor primero** (0 por defecto). |
| `depende` | Trabajos que tienen que estar `hecho` para que este pueda salir. |
| `nodo` | Nodo donde se quiere que corra (si no, elige el que tenga sitio). |
| `proveedor` | Proveedor de la llave con la que se ejecuta. |
| `carpeta` | Carpeta de trabajo (si no, la del nodo). |

- **Verifica**: encolar sin `brief` (o con un `brief` vacío) **se rechaza**; encolar con `depende` a un trabajo que no
  está `hecho` deja el trabajo **esperando** (no sale).

## 2. Los estados de un trabajo

| Estado | Qué significa | Quién lo pone |
|---|---|---|
| `en-cola` | Espera sitio. | Al encolarlo, al reanudarlo o al levantarse una suspensión. |
| `pausado` | Apartado a mano: no sale hasta que lo reanuden. | `POST /cola/:id/pausar`. |
| `corriendo` | Tiene un proceso en el nodo. | La cola, al lanzarlo. |
| `suspendido` | Su llave no se puede usar: se aparta. | La cola (por cota) o `POST /llaves/:nombre/suspender`. |
| `hecho` | Terminó con código de salida 0. | La cola, al cerrarse el proceso. |
| `fallido` | Terminó con otro código de salida. | La cola, al cerrarse el proceso. |
| `retirado` | Fuera de la cola para siempre. | `POST /cola/:id/retirar`. |

Garantías de las transiciones:

- **Al arrancar la cola, lo que figuraba `corriendo` vuelve a `en-cola`**: no queda ningún proceso huérfano.
- **Al terminar**: `hecho` si el código es 0 y `fallido` si es otro; un trabajo aparcado a mano (pausado o retirado)
  conserva el estado que le puso el operador.
- **Pausar** funciona desde `en-cola`, `corriendo` (lo detiene) y `suspendido`.
- **Reanudar** funciona desde `pausado`, `suspendido` y `fallido` (y al volver a salir cuenta un intento más).
- **Retirar** se puede hacer en cualquier estado.
- **Nada se borra**: un trabajo retirado sigue en el estado con su historial.

## 3. El orden de salida

1. **Listo**: en cola y con **todas** sus dependencias en `hecho`.
2. **Orden**: primero el de **mayor prioridad**; a igual prioridad, el **más antiguo**.
3. **Dependencias**: una dependencia que no está `hecho` **bloquea** al trabajo que la espera (no se lanza antes de
   tiempo).

- **Verifica**: con dos trabajos en cola, el de prioridad mayor sale primero; con uno que depende de otro sin terminar,
  el que depende no sale hasta que el otro esté `hecho`.

## 4. Los límites

| Límite | Qué impide | Cómo se cambia |
|---|---|---|
| Tope global | Más de N agentes en paralelo en toda la cola. | `POST /tope {tope}` o `config.tope`. |
| Tope por nodo | Más de N agentes en paralelo en un nodo. | `config.nodos[].tope`. |
| Préstamo de cupos | Un nodo con `prestar: true` recibe trabajo de otro nodo que ya está lleno. | `config.nodos[].prestar`. |
| Tope por llave | Más de N agentes usando la misma llave a la vez. | `config.proveedores[].llaves[].maxAgentes`. |
| Pausa global | Detiene la cola y **devuelve a la cola** lo que corría. | `POST /pausa {pausa}`. |
| Franja horaria | La cola **sí** trabaja dentro de la franja, aunque esté en pausa global. | `config.franja` (`activa`, `visible`, `desde`, `hasta`, `zona`). |
| Cota por llave | Suspensionar una llave que pasó de su cota de uso. | `POST /llaves/:nombre/cota {cincoHoras?, semanal?}` (en % del cupo). |

Garantías:

- **Nunca se supera el tope global**, ni el de un nodo, ni el de una llave.
- **La pausa global no mata el trabajo**: lo que corría vuelve a `en-cola` y conserva sus intentos.
- **Un nodo preferido que está lleno cede a otro que preste cupos**; si no hay ninguno con sitio, el trabajo espera.
- **La franja manda sobre la pausa global** (dentro de la franja se trabaja).

## 5. Las cotas por llave

- El uso se mide en **dos ventanas**: **5 horas** y **7 días**, y se expresa en **% del cupo**.
- **Regla única**: una llave con uso **igual o superior** a su cota en alguna ventana queda **suspendida**.
- **La suspensión automática se levanta sola** cuando el uso baja de la cota.
- **La suspensión manual no se levanta sola**: hay que reanudarla (y se puede **forzar** aunque el uso siga pasando la
  cota).
- El uso también se puede **reportar desde fuera** (`POST /llaves/:nombre/uso {unidades}`), para lo que se consume en
  otro sitio.

- **Verifica**: una llave con la cota al 100 % y uso registrado se suspende; un trabajo que corre con esa llave se aparta
  a `suspendido` y vuelve a `en-cola` cuando la llave se levanta.

## 6. Los nodos

- Un nodo es **local** o **remoto por SSH** (con su llave por ruta, su puerto y su carpeta).
- Se dan de **alta**, se prueban (`POST /nodos/:id/probar`) y se dan de **baja** desde la API.
- La llave SSH se pasa **por ruta**, nunca por contenido; el comando remoto se lanza por SSH con `BatchMode`.
- El comando del agente se arma desde una **plantilla** (`{brief}`, `{carpeta}`, `{llave}`): el `{llave}` es el **nombre**
  de la variable de entorno, nunca su valor (el valor no viaja en la línea de comandos).

## 7. Los turnos pesados

Los procesos pesados (pruebas, builds) no se lanzan sueltos: pasan por un **semáforo por nodo** con fila FIFO.

- **Plazas**: cuántas corridas pesadas caben a la vez (1 por defecto).
- **Enfriamiento**: entre corridas hay una pausa (15 s por defecto, hasta 3 min si la corrida fue larga).
- **Techo de duración**: una corrida que se pasa del techo se mata (20 min por defecto).
- **Espera máxima**: si no llega turno en una hora, se avisa y se sale con **código 75**.
- **La fila se purga**: los esperadores muertos no bloquean la cola.

## 8. El contrato de la API

- Todo es **JSON**; el estado completo vive en `GET /estado.json` y la lista de rutas en `GET /api`.
- `GET /eventos` es un **flujo SSE**: cada cambio de estado se emite entero (el panel se actualiza solo).
- Con `COLA_ADMIN_TOKEN` definido, **todo `POST` lo exige** (`Authorization: Bearer <token>` o `X-Cola-Token`); sin
  token configurado, la API es abierta (y el panel se sirve en `/`).
- La API encola, retira, pausa, reanuda, cambia prioridades, ajusta topes y cotas, da de alta nodos y mueve la franja.

## 9. Qué NO hace

- **No borra** trabajos ni historial: solo los retira (quedan con su estado).
- **No ejecuta** un trabajo cuyas dependencias no están hechas ni con una llave suspendida.
- **No conserva** toda la salida: se guardan los **últimos 4000 caracteres** del trabajo.
- **No es** un planificador de dependencias transitivas: mira el estado `hecho` de cada dependencia, no su grafo.
- **No decide** el contenido del brief: quien encola sabe qué quiere que se haga.
- **No** lleva la contabilidad de la cuota del proveedor: la cota es un **porcentaje declarado** por el operador.

## 10. Los resultados observables (criterio de aceptación)

| # | Qué se observa | Cómo se comprueba |
|---|---|---|
| R1 | Un trabajo sin `brief` se rechaza. | `POST /cola` responde con error. |
| R2 | El trabajo de mayor prioridad sale antes. | Con dos trabajos en cola, el primero en `corriendo` es el de mayor prioridad. |
| R3 | Un trabajo con dependencia pendiente no sale. | Sigue en `en-cola` mientras su dependencia no está `hecho`. |
| R4 | Nunca se supera el tope. | El número de trabajos en `corriendo` es ≤ al tope. |
| R5 | La pausa global devuelve el trabajo a la cola. | Tras pausar, lo que corría pasa a `en-cola` (y conserva sus intentos). |
| R6 | La cota suspende la llave y el trabajo se aparta. | La llave queda `suspendida` y su trabajo en `suspendido`. |
| R7 | Al reiniciar, nada queda `corriendo`. | Tras arrancar la cola, no hay trabajos en `corriendo` sin proceso. |
| R8 | Un trabajo terminado con código 0 está `hecho`; con otro código, `fallido`. | `codigo` y `estado` del trabajo. |
| R9 | La API rechaza un `POST` sin el token cuando hay token configurado. | `POST /cola` sin cabecera → error. |
