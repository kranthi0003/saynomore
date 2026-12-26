import {
  analyze,
  draftEmails,
  emailPrompt,
  identifyPrompt,
  alternativesPrompt,
  parseStatementCsv,
  sampleStatementIndia,
  sampleStatementUS,
  type ColumnMapping,
  type Decision,
  type EmailKind,
  type MerchantOverride,
  type Override,
  type Prompt,
  type Report,
  type Transaction,
} from '@saynomore/core';

export interface ImportResult {
  filename: string;
  status: 'imported' | 'needs-mapping' | 'error';
  added?: number;
  duplicates?: number;
  preset?: string;
  kind?: string;
  error?: string;
  needsPassword?: boolean;
  warnings?: string[];
  token?: string;
  mapping?: ColumnMapping;
  headers?: string[];
  rows?: string[][];
}

export interface ImportRow {
  id: number;
  filename: string;
  kind: string;
  preset: string | null;
  added: number;
  duplicates: number;
  periodFrom: string | null;
  periodTo: string | null;
  created: string;
}

export interface Profile {
  name?: string;
  email?: string;
  region?: string;
  reminderLeadDays?: number;
}

export interface AiInfo {
  provider: 'none' | 'ollama' | 'openai' | 'anthropic';
  endpoint: string;
  model: string;
  leavesServer: boolean;
}

export interface Settings {
  ai: { provider: AiInfo['provider']; baseUrl: string; model: string; hasKey: boolean };
  aiInfo: AiInfo;
  defaultOllamaUrl: string;
  profile: Profile;
}

export interface SubPatch {
  decision?: Decision;
  downgradeTo?: number | null;
  dismissed?: boolean;
  done?: boolean;
}

export interface AiRequest {
  ids?: string[];
  id?: string;
  kind?: EmailKind;
  extra?: string;
  dryRun?: boolean;
}

export interface AiResponse {
  info: AiInfo;
  prompt?: Prompt;
  text?: string;
  results?: unknown[];
}

export class AuthError extends Error {}

export interface Api {
  demo: boolean;
  auth(): Promise<{ needsSetup: boolean; authed: boolean }>;
  setup(password: string): Promise<void>;
  login(password: string): Promise<void>;
  logout(): Promise<void>;
  changePassword(current: string, next: string): Promise<void>;
  upload(files: File[], pdfPassword?: string): Promise<{ results: ImportResult[] }>;
  applyPending(token: string, mapping: ColumnMapping): Promise<ImportResult>;
  imports(): Promise<{ imports: ImportRow[] }>;
  deleteImport(id: number): Promise<void>;
  report(): Promise<Report>;
  updateSub(id: string, patch: SubPatch): Promise<void>;
  renameMerchant(merchantKey: string, name?: string, serviceId?: string | null): Promise<void>;
  settings(): Promise<Settings>;
  saveSettings(body: { ai?: Record<string, unknown>; profile?: Profile }): Promise<void>;
  ai(task: 'identify' | 'email' | 'alternatives', body: AiRequest): Promise<AiResponse>;
  wipe(): Promise<void>;
}

export class HttpApi implements Api {
  demo = false;

  private async req<T>(method: string, url: string, body?: unknown): Promise<T> {
    const isForm = body instanceof FormData;
    const res = await fetch(url, {
      method,
      credentials: 'same-origin',
      headers: { 'x-snm-csrf': '1', ...(body && !isForm ? { 'content-type': 'application/json' } : {}) },
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && !url.startsWith('/api/auth')) throw new AuthError(data.error ?? 'Please sign in.');
    if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
    return data as T;
  }

  auth() { return this.req<{ needsSetup: boolean; authed: boolean }>('GET', '/api/auth'); }
  async setup(password: string) { await this.req('POST', '/api/auth/setup', { password }); }
  async login(password: string) { await this.req('POST', '/api/auth/login', { password }); }
  async logout() { await this.req('POST', '/api/auth/logout', {}); }
  async changePassword(current: string, next: string) { await this.req('POST', '/api/auth/password', { current, next }); }
  upload(files: File[], pdfPassword?: string) {
    const fd = new FormData();
    if (pdfPassword) fd.append('pdfPassword', pdfPassword);
    files.forEach((f) => fd.append('files', f, f.name));
    return this.req<{ results: ImportResult[] }>('POST', '/api/imports', fd);
  }
  applyPending(token: string, mapping: ColumnMapping) { return this.req<ImportResult>('POST', `/api/imports/pending/${token}`, { mapping }); }
  imports() { return this.req<{ imports: ImportRow[] }>('GET', '/api/imports'); }
  async deleteImport(id: number) { await this.req('DELETE', `/api/imports/${id}`); }
  report() { return this.req<Report>('GET', '/api/report'); }
  async updateSub(id: string, patch: SubPatch) { await this.req('PUT', `/api/subscriptions/${encodeURIComponent(id)}`, patch); }
  async renameMerchant(merchantKey: string, name?: string, serviceId?: string | null) { await this.req('PUT', '/api/merchants', { merchantKey, name, serviceId }); }
  settings() { return this.req<Settings>('GET', '/api/settings'); }
  async saveSettings(body: { ai?: Record<string, unknown>; profile?: Profile }) { await this.req('PUT', '/api/settings', body); }
  ai(task: string, body: AiRequest) { return this.req<AiResponse>('POST', `/api/ai/${task}`, body); }
  async wipe() { await this.req('DELETE', '/api/data'); }
}

const DEMO_INFO: AiInfo = { provider: 'ollama', endpoint: 'http://ollama:11434', model: 'llama3.1:8b', leavesServer: false };

/** In-memory, read-only demo: fake sample data, nothing stored, nothing sent anywhere. */
export class DemoApi implements Api {
  demo = true;
  sample: 'IN' | 'US' = 'IN';
  private txns: Transaction[] = [];
  private overrides: Record<string, Override> = {};
  private merchants: Record<string, MerchantOverride> = {};
  private profile: Profile = { name: 'Demo User', region: 'India', reminderLeadDays: 3 };

  constructor() {
    this.load('IN');
  }

  load(which: 'IN' | 'US') {
    this.sample = which;
    this.txns = parseStatementCsv(which === 'IN' ? sampleStatementIndia() : sampleStatementUS()).transactions;
    this.overrides = {};
    this.merchants = {};
    this.profile.region = which === 'IN' ? 'India' : 'United States';
  }

  private readonly blocked = () => Promise.reject(new Error('This is a read-only demo. Self-host Say No More to use your own statements.'));
  async auth() { return { needsSetup: false, authed: true }; }
  setup() { return this.blocked(); }
  login() { return this.blocked(); }
  async logout() {}
  changePassword() { return this.blocked(); }
  upload() { return this.blocked(); }
  applyPending() { return this.blocked(); }
  async imports() {
    const dates = this.txns.map((t) => t.date).sort();
    return {
      imports: [{
        id: 1,
        filename: this.sample === 'IN' ? 'sample-hdfc-statement.csv' : 'sample-chase-card.csv',
        kind: 'csv',
        preset: this.sample === 'IN' ? 'HDFC Bank (savings/current)' : 'Chase credit card',
        added: this.txns.length,
        duplicates: 0,
        periodFrom: dates[0],
        periodTo: dates[dates.length - 1],
        created: new Date().toISOString(),
      }],
    };
  }
  deleteImport() { return this.blocked(); }
  async report() { return analyze(this.txns, { overrides: this.overrides, merchantOverrides: this.merchants }); }
  async updateSub(id: string, patch: SubPatch) {
    const cur = this.overrides[id] ?? {};
    this.overrides[id] = { ...cur, ...patch, downgradeTo: patch.downgradeTo === null ? undefined : (patch.downgradeTo ?? cur.downgradeTo) };
  }
  async renameMerchant(key: string, name?: string, serviceId?: string | null) {
    this.merchants[key] = { name, serviceId: serviceId ?? undefined };
  }
  async settings(): Promise<Settings> {
    return { ai: { provider: 'ollama', baseUrl: '', model: DEMO_INFO.model, hasKey: false }, aiInfo: DEMO_INFO, defaultOllamaUrl: DEMO_INFO.endpoint, profile: this.profile };
  }
  async saveSettings(body: { profile?: Profile }) {
    if (body.profile) this.profile = { ...this.profile, ...body.profile };
  }
  async ai(task: string, body: AiRequest): Promise<AiResponse> {
    const r = await this.report();
    const all = [...r.subscriptions, ...r.bills];
    let prompt: Prompt;
    if (task === 'identify') prompt = identifyPrompt(all.filter((s) => body.ids?.includes(s.id)));
    else {
      const s = all.find((x) => x.id === body.id)!;
      if (task === 'email') {
        const tpl = draftEmails(s, { yourName: this.profile.name }).find((d) => d.kind === (body.kind ?? 'cancel'))!;
        prompt = emailPrompt(s, body.kind ?? 'cancel', `Subject: ${tpl.subject}\n\n${tpl.body}`, body.extra);
      } else prompt = alternativesPrompt(s, this.profile.region ?? 'India');
    }
    if (body.dryRun) return { info: DEMO_INFO, prompt };
    throw new Error('AI is off in the public demo. On your own server it runs on local Ollama, so nothing leaves your machine.');
  }
  wipe() { return this.blocked(); }
}
