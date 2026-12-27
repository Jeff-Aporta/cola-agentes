var a=globalThis.iswcLoader;if(!a)throw new Error("arranque: falta iswcLoader");await a.cargarDeclarativos();await a.observar();await import("./components/queue/panel/queue-panel.min.mjs");
