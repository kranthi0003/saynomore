import { describe, expect, it, beforeEach } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app';
import { loadConfig } from '../src/config';
import { Store } from '../src/db';
import { sampleStatementIndia } from '@saynomore/core';

const config = { ...loadConfig({}), webDir: '/nonexistent' };
const CSRF = { 'x-snm-csrf': '1' };

async function multipart(files: { name: string; text: string }[]) {
  const fd = new FormData();
  for (const f of files) fd.append('files', new Blob([f.text], { type: 'text/csv' }), f.name);
  const res = new Response(fd);
  return { payload: Buffer.from(await res.arrayBuffer()), headers: { 'content-type': res.headers.get('content-type')!, ...CSRF } };
}

let app: FastifyInstance;
let cookie: string;
let aiCalls: { url: string; body: unknown }[];

beforeEach(async () => {
  aiCalls = [];
  const fakeFetch = (async (url: string, init: RequestInit) => {
    aiCalls.push({ url, body: JSON.parse(String(init.body)) });
    return new Response(JSON.stringify({ message: { content: 'Here you go:\n[{"descriptor":"PAYU*KLARITY DIGITAL PVT 4512XXXXXXXX8812","merchant":"Klarity","serviceId":null,"category":"software","confidence":"medium","reason":"PayU merchant"}]' } }));
  }) as unknown as typeof fetch;
  app = await buildApp({ config, store: new Store(':memory:'), fetchImpl: fakeFetch, logger: false });
  const res = await app.inject({ method: 'POST', url: '/api/auth/setup', headers: CSRF, payload: { password: 'correct horse battery' } });
  expect(res.statusCode).toBe(200);
  cookie = String(res.headers['set-cookie']).split(';')[0];
});

describe('auth', () => {
  it('requires a session for data and the CSRF header for writes', async () => {
    expect((await app.inject({ url: '/api/report' })).statusCode).toBe(401);
    expect((await app.inject({ method: 'POST', url: '/api/auth/login', payload: { password: 'x' } })).statusCode).toBe(403);
    expect((await app.inject({ method: 'POST', url: '/api/auth/login', headers: CSRF, payload: { password: 'wrong password' } })).statusCode).toBe(401);
    expect((await app.inject({ method: 'POST', url: '/api/auth/setup', headers: CSRF, payload: { password: 'another long one' } })).statusCode).toBe(409);
    const ok = await app.inject({ method: 'POST', url: '/api/auth/login', headers: CSRF, payload: { password: 'correct horse battery' } });
    expect(ok.statusCode).toBe(200);
    expect(String(ok.headers['set-cookie'])).toMatch(/HttpOnly; SameSite=Strict/);
    expect((await app.inject({ url: '/api/report', headers: { cookie } })).statusCode).toBe(200);
    await app.inject({ method: 'POST', url: '/api/auth/logout', headers: { cookie, ...CSRF }, payload: {} });
    expect((await app.inject({ url: '/api/report', headers: { cookie } })).statusCode).toBe(401);
  });
});

describe('imports and report', () => {
  it('imports a statement, de-duplicates a re-upload and builds the report', async () => {
    const csv = sampleStatementIndia(new Date('2026-06-15T00:00:00Z'));
    const up = await multipart([{ name: 'hdfc.csv', text: csv }]);
    const first = await app.inject({ method: 'POST', url: '/api/imports', payload: up.payload, headers: { ...up.headers, cookie } });
    const r1 = first.json().results[0];
    expect(r1).toMatchObject({ status: 'imported', preset: 'HDFC Bank (savings/current)' });
    expect(r1.added).toBeGreaterThan(200);
    const again = await multipart([{ name: 'hdfc-copy.csv', text: csv }]);
    const second = await app.inject({ method: 'POST', url: '/api/imports', payload: again.payload, headers: { ...again.headers, cookie } });
    expect(second.json().results[0]).toMatchObject({ added: 0, duplicates: r1.added });

    const report = (await app.inject({ url: '/api/report', headers: { cookie } })).json();
    const netflix = report.subscriptions.find((s: { serviceId: string }) => s.serviceId === 'netflix');
    expect(netflix.flags.map((f: { type: string }) => f.type)).toContain('price-increase');

    const put = await app.inject({ method: 'PUT', url: `/api/subscriptions/${netflix.id}`, headers: { cookie, ...CSRF }, payload: { decision: 'cancel' } });
    expect(put.statusCode).toBe(200);
    const after = (await app.inject({ url: '/api/report', headers: { cookie } })).json();
    expect(after.totals[0].savingsYearly).toBe(649 * 12);
  });

  it('asks for a column mapping when a file cannot be read confidently', async () => {
    const odd = 'when;what;how much\n3/1/2025;GOOGLE *Google One;2.99\n4/1/2025;GOOGLE *Google One;2.99\n';
    const mp = await multipart([{ name: 'odd.csv', text: odd }]);
    const res = (await app.inject({ method: 'POST', url: '/api/imports', payload: mp.payload, headers: { ...mp.headers, cookie } })).json().results[0];
    expect(res.status).toBe('needs-mapping');
    const mapping = { date: 0, description: 1, amount: 2, headerRow: 0, dateFormat: 'MDY', sign: 'positive-is-debit', decimal: 'dot', defaultCurrency: 'USD' };
    const done = await app.inject({ method: 'POST', url: `/api/imports/pending/${res.token}`, headers: { cookie, ...CSRF }, payload: { mapping } });
    expect(done.json()).toMatchObject({ status: 'imported', added: 2 });
  });
});

describe('AI', () => {
  it('shows a dry run, then sends only the selected descriptors to Ollama', async () => {
    const csv = sampleStatementIndia(new Date('2026-06-15T00:00:00Z'));
    const mp = await multipart([{ name: 'hdfc.csv', text: csv }]);
    await app.inject({ method: 'POST', url: '/api/imports', payload: mp.payload, headers: { ...mp.headers, cookie } });
    const report = (await app.inject({ url: '/api/report', headers: { cookie } })).json();
    const unknown = report.subscriptions.find((s: { flags: { type: string }[] }) => s.flags.some((f) => f.type === 'unknown-merchant'));

    const off = await app.inject({ method: 'POST', url: '/api/ai/identify', headers: { cookie, ...CSRF }, payload: { ids: [unknown.id] } });
    expect(off.statusCode).toBe(400);

    await app.inject({ method: 'PUT', url: '/api/settings', headers: { cookie, ...CSRF }, payload: { ai: { provider: 'ollama', model: 'llama3.1:8b' } } });
    const dry = (await app.inject({ method: 'POST', url: '/api/ai/identify', headers: { cookie, ...CSRF }, payload: { ids: [unknown.id], dryRun: true } })).json();
    expect(dry.info).toMatchObject({ provider: 'ollama', leavesServer: false });
    expect(dry.prompt.user).toContain('PAYU*KLARITY');
    expect(aiCalls).toHaveLength(0);

    const real = (await app.inject({ method: 'POST', url: '/api/ai/identify', headers: { cookie, ...CSRF }, payload: { ids: [unknown.id] } })).json();
    expect(real.results[0].merchant).toBe('Klarity');
    expect(aiCalls[0].url).toBe('http://localhost:11434/api/chat');
    const sent = JSON.stringify(aiCalls[0].body);
    expect(sent).not.toContain('SALARY');
    expect(sent).not.toContain('NETFLIX');
  });

  it('never returns a saved API key to the browser', async () => {
    await app.inject({ method: 'PUT', url: '/api/settings', headers: { cookie, ...CSRF }, payload: { ai: { provider: 'openai', apiKey: 'sk-secret-123' } } });
    const s = await app.inject({ url: '/api/settings', headers: { cookie } });
    expect(s.body).not.toContain('sk-secret-123');
    expect(s.json().ai.hasKey).toBe(true);
  });
});
