#!/usr/bin/env node
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import pkg from './package.json' with { type: 'json' };

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    port: { type: 'string', short: 'p' },
    version: { type: 'boolean', short: 'v' },
    help: { type: 'boolean', short: 'h' },
  },
});
if (values.version) {
  console.log(pkg.version);
  process.exit(0);
}
if (values.help || positionals.length > 1 || (positionals.length && positionals[0] !== 'start')) {
  console.log('Usage: saynomore start [--port 8080]\nSet DATA_DIR to choose a directory instead of ~/.saynomore.');
  process.exit(values.help ? 0 : 1);
}
const port = values.port ?? process.env.PORT ?? '8080';
if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
  console.error('Port must be an integer between 1 and 65535.');
  process.exit(1);
}
process.umask(0o077);
process.env.HOST = '127.0.0.1';
process.env.PORT = port;
process.env.DATA_DIR ||= join(homedir(), '.saynomore');
process.env.WEB_DIR = fileURLToPath(new URL('./web/', import.meta.url));
try {
  await import('./server.mjs');
} catch (err) {
  if (err.code !== 'EADDRINUSE') throw err;
  console.error(`Port ${port} is busy. Try saynomore start --port ${port === '8081' ? '8082' : '8081'}.`);
  process.exit(1);
}
