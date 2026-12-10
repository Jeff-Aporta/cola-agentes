#!/usr/bin/env node
// cola.mjs — arranca el gestor y el panel.
//   node bin/cola.mjs [--config ruta.json]
import { cargarConfig } from '../src/config.mjs';
import { crearGestor } from '../src/gestor.mjs';
import { crearServidor } from '../src/servidor.mjs';

const i = process.argv.indexOf('--config');
const config = cargarConfig({ ruta: i > 0 ? process.argv[i + 1] : undefined });
const gestor = crearGestor(config);
gestor.iniciar();
const servidor = crearServidor(gestor);
servidor.listen(config.puerto, config.host, () => {
  console.log(`cola-agentes en http://${config.host}:${servidor.address().port}${config.tokenAdmin ? ' (token admin activo)' : ''}`);
});
const salir = () => {
  gestor.parar();
  servidor.close();
  process.exit(0);
};
process.on('SIGINT', salir);
process.on('SIGTERM', salir);
