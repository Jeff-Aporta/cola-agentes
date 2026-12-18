#!/usr/bin/env node
// queue.mjs — arranca el gestor y el panel.
//   node bin/queue.mjs [--config ruta.json]
import { loadConfig } from '../src/service/config.mjs';
import { createManager } from '../src/queue/manager.mjs';
import { createServer } from '../src/service/server.mjs';

const index = process.argv.indexOf('--config');
const config = loadConfig({ path: index > 0 ? process.argv[index + 1] : undefined });
const manager = createManager(config);
manager.start();
const server = createServer(manager);
server.listen(config.port, config.host, () => {
  console.log(`cola-agentes en http://${config.host}:${server.address().port}${config.adminToken ? ' (token admin activo)' : ''}`);
});
const exit = () => {
  manager.shutdown();
  server.close();
  process.exit(0);
};
process.on('SIGINT', exit);
process.on('SIGTERM', exit);
