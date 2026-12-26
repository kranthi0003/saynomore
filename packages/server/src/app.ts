import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import cookie from '@fastify/cookie';
import helmet from '@fastify/helmet';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import { existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import pkg from '../../../package.json' with { type: 'json' };
import {
  alternativesPrompt,
  analyze,
  applyMapping,
  draftEmails,
  emailPrompt,
  extractJsonArray,
  getService,
  identifyPrompt,
  parseStatementCsv,
  parseStatementLines,
  type ColumnMapping,
  type Decision,
  type EmailKind,
  type IdentifyResult,
  type Alternative,
  type Prompt,
  type Report,
} from '@saynomore/core';
import type { Config } from './config';
import { Store } from './db';
import { Sessions, hashPassword, verifyPassword } from './auth';
import { complete, describeProvider, type AiSettings } from './ai';
import { pdfToLines } from './pdf';

const COOKIE = 'snm_session';
const MIN_CONFIDENCE = 0.6;

interface Pending {
  filename: string;
  rows: string[][];
  expires: number;
}

export interface Profile {
  name?: string;
  email?: string;
  region?: string;
  reminderLeadDays?: number;
}

export interface AppDeps {
  config: Config;
  store?: Store;
  fetchImpl?: typeof fetch;
  logger?: boolean;
}

export async function buildApp({ config, store = new Store(config.dataDir), fetchImpl = fetch, logger = true }: AppDeps): Promise<FastifyInstance> {
  const app = Fastify({
    logger: logger ? { level: 'info', redact: ['req.headers.cookie', 'req.headers.authorization'] } : false,
    trustProxy: config.trustProxy,
    bodyLimit: 1024 * 1024,
  });
  const sessions = new Sessions(store, config.sessionDays);
  const pending = new Map<string, Pending>();

  await app.register(helmet, {
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'blob:'],
        fontSrc: ["'self'", 'data:'],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
      },
    },
    hsts: config.cookieSecure,
    crossOriginEmbedderPolicy: false,
  });
  await app.register(cookie);
  await app.register(rateLimit, { global: false });
  await app.register(multipart, { limits: { fileSize: config.maxUploadMb * 1024 * 1024, files: 24, fields: 10 } });

  const authed = (req: FastifyRequest) => sessions.valid(req.cookies[COOKIE]);
  const setCookie = (reply: FastifyReply, token: string) =>
    reply.setCookie(COOKIE, token, {
      httpOnly: true,
      sameSite: 'strict',
      secure: config.cookieSecure,
      path: '/',
      maxAge: config.sessionDays * 86_400,
    });

  // Every API call except health and login needs a session. Writes also need the custom
  // header, which browsers refuse to send cross-site without a CORS preflight we never allow.
  app.addHook('onRequest', async (req, reply) => {
    if (!req.url.startsWith('/api/')) return;
    reply.header('cache-control', 'no-store');
    if (req.method !== 'GET' && req.method !== 'HEAD' && req.headers['x-snm-csrf'] !== '1') {
      return reply.code(403).send({ error: 'Missing CSRF header.' });
    }
    if (req.url.startsWith('/api/health') || req.url.startsWith('/api/auth')) return;
    if (!authed(req)) return reply.code(401).send({ error: 'Please sign in.' });
  });

  const health = async () => ({ ok: true, version: pkg.version });
  app.get('/health', health);
  app.get('/api/health', health);

  // ---- Auth -------------------------------------------------------------------------------
  const loginLimit = { rateLimit: { max: 10, timeWindow: '1 minute' } };
  app.get('/api/auth', async (req) => ({ needsSetup: !store.getSetting<string>('password'), authed: authed(req) }));

  app.post<{ Body: { password?: string } }>('/api/auth/setup', { config: loginLimit }, async (req, reply) => {
    if (store.getSetting('password')) return reply.code(409).send({ error: 'Already set up. Please sign in.' });
    const pw = req.body?.password ?? '';
    if (pw.length < 10) return reply.code(400).send({ error: 'Use at least 10 characters.' });
    store.setSetting('password', await hashPassword(pw));
    setCookie(reply, sessions.create());
    return { ok: true };
  });

  app.post<{ Body: { password?: string } }>('/api/auth/login', { config: loginLimit }, async (req, reply) => {
    const stored = store.getSetting<string>('password');
    if (!stored || !(await verifyPassword(req.body?.password ?? '', stored))) {
      return reply.code(401).send({ error: 'Wrong password.' });
    }
    setCookie(reply, sessions.create());
    return { ok: true };
  });

  app.post('/api/auth/logout', async (req, reply) => {
    sessions.revoke(req.cookies[COOKIE]);
    reply.clearCookie(COOKIE, { path: '/' });
    return { ok: true };
  });

  app.post<{ Body: { current?: string; next?: string } }>('/api/auth/password', { config: loginLimit }, async (req, reply) => {
    if (!authed(req)) return reply.code(401).send({ error: 'Please sign in.' });
    const stored = store.getSetting<string>('password');
    if (!stored || !(await verifyPassword(req.body?.current ?? '', stored))) return reply.code(401).send({ error: 'Current password is wrong.' });
    if ((req.body?.next ?? '').length < 10) return reply.code(400).send({ error: 'Use at least 10 characters.' });
    store.setSetting('password', await hashPassword(req.body!.next!));
    sessions.revokeAll();
    setCookie(reply, sessions.create());
    return { ok: true };
  });

  // ---- Imports ----------------------------------------------------------------------------
  app.post('/api/imports', async (req, reply) => {
    const results: unknown[] = [];
    let pdfPassword: string | undefined;
    for await (const part of req.parts()) {
      if (part.type === 'field') {
        if (part.fieldname === 'pdfPassword' && typeof part.value === 'string' && part.value) pdfPassword = part.value;
        continue;
      }
      const filename = part.filename || 'statement';
      let buf: Buffer;
      try {
        buf = await part.toBuffer();
      } catch {
        results.push({ filename, status: 'error', error: `File is larger than ${config.maxUploadMb} MB.` });
        continue;
      }
      const isPdf = buf.subarray(0, 5).toString('latin1') === '%PDF-';
      try {
        if (isPdf) {
          let lines: string[];
          try {
            lines = await pdfToLines(new Uint8Array(buf), pdfPassword);
          } catch (e) {
            const name = (e as Error)?.name ?? '';
            results.push({
              filename,
              status: 'error',
              needsPassword: name === 'PasswordException',
              error: name === 'PasswordException' ? 'This PDF is password-protected. Enter its password and upload it again.' : 'Could not read this PDF.',
            });
            continue;
          }
          const parsed = parseStatementLines(lines);
          if (!parsed.transactions.length) {
            results.push({ filename, status: 'error', error: 'No transactions found in this PDF. Try exporting a CSV from your bank instead.', warnings: parsed.warnings });
            continue;
          }
          const saved = store.saveImport(filename, 'pdf', undefined, parsed.transactions);
          results.push({ filename, status: 'imported', kind: 'pdf', ...saved, warnings: parsed.warnings });
          continue;
        }
        const text = new TextDecoder('utf-8').decode(buf);
        if (text.includes('\u0000')) {
          results.push({ filename, status: 'error', error: 'This looks like a binary file (Excel?). Please save it as CSV first.' });
          continue;
        }
        const parsed = parseStatementCsv(text, { filename });
        if (parsed.confidence < MIN_CONFIDENCE || !parsed.transactions.length) {
          const token = randomBytes(16).toString('hex');
          pending.set(token, { filename, rows: parsed.rows, expires: Date.now() + 30 * 60_000 });
          results.push({
            filename,
            status: 'needs-mapping',
            token,
            mapping: parsed.mapping,
            headers: parsed.headers,
            rows: parsed.rows.slice(0, 40),
            warnings: parsed.warnings,
          });
          continue;
        }
        const saved = store.saveImport(filename, 'csv', parsed.presetName, parsed.transactions);
        results.push({ filename, status: 'imported', kind: 'csv', preset: parsed.presetName, ...saved, mapping: parsed.mapping, warnings: parsed.warnings });
      } catch (e) {
        req.log.error(e);
        results.push({ filename, status: 'error', error: 'Something went wrong reading this file.' });
      }
    }
    for (const [k, v] of pending) if (v.expires < Date.now()) pending.delete(k);
    if (!results.length) return reply.code(400).send({ error: 'No files received.' });
    return { results };
  });

  app.post<{ Params: { token: string }; Body: { mapping: ColumnMapping } }>('/api/imports/pending/:token', async (req, reply) => {
    const p = pending.get(req.params.token);
    if (!p) return reply.code(404).send({ error: 'This upload expired. Please upload the file again.' });
    const m = req.body?.mapping;
    if (!m || typeof m.date !== 'number' || typeof m.description !== 'number') return reply.code(400).send({ error: 'Invalid mapping.' });
    const { transactions, warnings } = applyMapping(p.rows, m);
    if (!transactions.length) return reply.code(400).send({ error: 'No transactions could be read with this mapping.', warnings });
    pending.delete(req.params.token);
    const saved = store.saveImport(p.filename, 'csv', 'Custom mapping', transactions);
    return { filename: p.filename, status: 'imported', ...saved, warnings };
  });

  app.get('/api/imports', async () => ({ imports: store.listImports() }));
  app.delete<{ Params: { id: string } }>('/api/imports/:id', async (req, reply) => {
    if (!store.deleteImport(Number(req.params.id))) return reply.code(404).send({ error: 'Not found.' });
    return { ok: true };
  });

  // ---- Report -----------------------------------------------------------------------------
  const buildReport = (): Report => analyze(store.transactions(), { overrides: store.overrides(), merchantOverrides: store.merchantOverrides() });
  app.get('/api/report', async () => buildReport());

  app.put<{ Params: { id: string }; Body: { decision?: Decision; downgradeTo?: number | null; dismissed?: boolean; done?: boolean } }>(
    '/api/subscriptions/:id',
    async (req, reply) => {
      const b = req.body ?? {};
      if (b.decision && !['keep', 'cancel', 'downgrade', 'undecided'].includes(b.decision)) return reply.code(400).send({ error: 'Invalid decision.' });
      const patch: Record<string, unknown> = {};
      if (b.decision) patch.decision = b.decision;
      if (b.downgradeTo !== undefined) patch.downgradeTo = b.downgradeTo === null ? undefined : Math.max(0, Number(b.downgradeTo));
      if (typeof b.dismissed === 'boolean') patch.dismissed = b.dismissed;
      if (typeof b.done === 'boolean') patch.done = b.done;
      return store.setOverride(req.params.id, patch);
    },
  );

  app.put<{ Body: { merchantKey: string; name?: string; serviceId?: string | null } }>('/api/merchants', async (req, reply) => {
    const b = req.body;
    if (!b?.merchantKey) return reply.code(400).send({ error: 'merchantKey is required.' });
    if (b.serviceId && !getService(b.serviceId)) return reply.code(400).send({ error: 'Unknown service.' });
    store.setMerchantOverride(b.merchantKey, { name: b.name?.slice(0, 80) || undefined, serviceId: b.serviceId || undefined });
    return { ok: true };
  });

  app.delete('/api/data', async () => {
    store.wipeData();
    pending.clear();
    return { ok: true };
  });

  // ---- Settings ---------------------------------------------------------------------------
  const ai = (): AiSettings => store.getSetting<AiSettings>('ai') ?? { provider: 'none' };
  app.get('/api/settings', async () => {
    const a = ai();
    return {
      ai: { provider: a.provider, baseUrl: a.baseUrl ?? '', model: a.model ?? '', hasKey: !!a.apiKey },
      aiInfo: describeProvider(a, config.ollamaUrl),
      defaultOllamaUrl: config.ollamaUrl,
      profile: store.getSetting<Profile>('profile') ?? {},
    };
  });
  app.put<{ Body: { ai?: Partial<AiSettings> & { clearKey?: boolean }; profile?: Profile } }>('/api/settings', async (req, reply) => {
    const b = req.body ?? {};
    if (b.ai) {
      const cur = ai();
      if (b.ai.provider && !['none', 'ollama', 'openai', 'anthropic'].includes(b.ai.provider)) return reply.code(400).send({ error: 'Unknown provider.' });
      if (b.ai.baseUrl && !/^https?:\/\//.test(b.ai.baseUrl)) return reply.code(400).send({ error: 'Base URL must start with http:// or https://' });
      const next: AiSettings = {
        provider: b.ai.provider ?? cur.provider,
        baseUrl: b.ai.baseUrl ?? cur.baseUrl,
        model: b.ai.model ?? cur.model,
        apiKey: b.ai.clearKey ? undefined : b.ai.apiKey ? b.ai.apiKey : cur.apiKey,
      };
      store.setSetting('ai', next);
    }
    if (b.profile) {
      const p = b.profile;
      store.setSetting('profile', {
        name: p.name?.slice(0, 80),
        email: p.email?.slice(0, 120),
        region: p.region?.slice(0, 40),
        reminderLeadDays: Math.min(30, Math.max(0, Number(p.reminderLeadDays ?? 3))),
      });
    }
    return { ok: true };
  });

  // ---- Optional AI ------------------------------------------------------------------------
  // Each task builds a small prompt from the selected items only. With dryRun the UI can
  // show the person exactly what would be sent, and where, before anything leaves the box.
  app.post<{ Params: { task: string }; Body: { ids?: string[]; id?: string; kind?: EmailKind; extra?: string; dryRun?: boolean } }>(
    '/api/ai/:task',
    async (req, reply) => {
      const b = req.body ?? {};
      const report = buildReport();
      const all = [...report.subscriptions, ...report.bills];
      const profile = store.getSetting<Profile>('profile') ?? {};
      let prompt: Prompt;
      const task = req.params.task;
      if (task === 'identify') {
        const items = all.filter((s) => (b.ids ?? []).includes(s.id));
        if (!items.length) return reply.code(400).send({ error: 'Pick at least one item.' });
        prompt = identifyPrompt(items);
      } else if (task === 'email' || task === 'alternatives') {
        const s = all.find((x) => x.id === b.id);
        if (!s) return reply.code(404).send({ error: 'Subscription not found.' });
        if (task === 'email') {
          const kind = b.kind ?? 'cancel';
          const tpl = draftEmails(s, { yourName: profile.name, accountEmail: profile.email }).find((d) => d.kind === kind)!;
          prompt = emailPrompt(s, kind, `Subject: ${tpl.subject}\n\n${tpl.body}`, b.extra?.slice(0, 500));
        } else prompt = alternativesPrompt(s, profile.region || (s.currency === 'INR' ? 'India' : s.currency === 'USD' ? 'United States' : 'unknown'));
      } else return reply.code(404).send({ error: 'Unknown AI task.' });

      const info = describeProvider(ai(), config.ollamaUrl);
      if (b.dryRun) return { info, prompt };
      if (info.provider === 'none') return reply.code(400).send({ error: 'AI is turned off. Pick a provider in Settings.' });
      try {
        const text = await complete(ai(), config.ollamaUrl, prompt, fetchImpl);
        if (task === 'identify') return { info, results: extractJsonArray<IdentifyResult>(text), raw: text };
        if (task === 'alternatives') return { info, results: extractJsonArray<Alternative>(text), raw: text };
        return { info, text: text.trim() };
      } catch (e) {
        req.log.warn({ err: (e as Error).message }, 'AI call failed');
        return reply.code(502).send({ error: (e as Error).message });
      }
    },
  );

  // ---- Web UI -----------------------------------------------------------------------------
  if (existsSync(config.webDir)) {
    await app.register(fastifyStatic, { root: config.webDir, wildcard: false, index: ['index.html'] });
    app.setNotFoundHandler((req, reply) => {
      if (req.method === 'GET' && !req.url.startsWith('/api/')) return reply.sendFile('index.html');
      return reply.code(404).send({ error: 'Not found.' });
    });
  }
  return app;
}
