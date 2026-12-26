import { loadConfig } from './config';
import { buildApp } from './app';

const config = loadConfig();
const desktop = process.env.SNM_DESKTOP === '1';
const app = await buildApp({ config, logger: !desktop });
const shutdown = async () => {
  await app.close();
  process.exit(0);
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
const address = await app.listen({ port: config.port, host: config.host });
if (desktop) {
  // The native wrapper owns stdin. Don't leave the server running if its window process exits.
  process.stdin.on('end', shutdown).resume();
  console.log(address);
} else {
  console.log(`Say No More is running on ${address} (data: ${config.dataDir})`);
}
