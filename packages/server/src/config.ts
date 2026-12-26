import { resolve } from 'node:path';

export interface Config {
  port: number;
  host: string;
  dataDir: string;
  webDir: string;
  cookieSecure: boolean;
  trustProxy: boolean;
  ollamaUrl: string;
  maxUploadMb: number;
  sessionDays: number;
}

const bool = (v: string | undefined, d: boolean) => (v === undefined ? d : ['1', 'true', 'yes', 'on'].includes(v.toLowerCase()));

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return {
    port: Number(env.PORT ?? 8080),
    host: env.HOST ?? '0.0.0.0',
    dataDir: resolve(env.DATA_DIR ?? './data'),
    webDir: resolve(env.WEB_DIR ?? resolve(import.meta.dirname ?? '.', '../../web/dist')),
    cookieSecure: bool(env.COOKIE_SECURE, false),
    trustProxy: bool(env.TRUST_PROXY, false),
    ollamaUrl: env.OLLAMA_URL ?? 'http://localhost:11434',
    maxUploadMb: Number(env.MAX_UPLOAD_MB ?? 15),
    sessionDays: Number(env.SESSION_DAYS ?? 30),
  };
}
