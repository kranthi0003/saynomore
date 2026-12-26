import type { Prompt } from '@saynomore/core';

export type ProviderId = 'none' | 'ollama' | 'openai' | 'anthropic';

export interface AiSettings {
  provider: ProviderId;
  baseUrl?: string;
  model?: string;
  apiKey?: string;
}

export const DEFAULT_MODELS: Record<Exclude<ProviderId, 'none'>, string> = {
  ollama: 'llama3.1:8b',
  openai: 'gpt-4o-mini',
  anthropic: 'claude-3-5-haiku-latest',
};

export function describeProvider(s: AiSettings, ollamaUrl: string): { provider: ProviderId; endpoint: string; model: string; leavesServer: boolean } {
  if (s.provider === 'none') return { provider: 'none', endpoint: '', model: '', leavesServer: false };
  const model = s.model || DEFAULT_MODELS[s.provider];
  if (s.provider === 'ollama') {
    const endpoint = (s.baseUrl || ollamaUrl).replace(/\/+$/, '');
    return { provider: 'ollama', endpoint, model, leavesServer: !/^https?:\/\/(localhost|127\.|ollama\b|host\.docker\.internal|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(endpoint) };
  }
  if (s.provider === 'openai') return { provider: 'openai', endpoint: (s.baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, ''), model, leavesServer: true };
  return { provider: 'anthropic', endpoint: (s.baseUrl || 'https://api.anthropic.com').replace(/\/+$/, ''), model, leavesServer: true };
}

/** Calls the configured model and returns its text reply. Only the given prompt is sent. */
export async function complete(s: AiSettings, ollamaUrl: string, prompt: Prompt, fetchImpl: typeof fetch = fetch): Promise<string> {
  const p = describeProvider(s, ollamaUrl);
  const signal = AbortSignal.timeout(180_000);
  if (p.provider === 'none') throw new Error('AI is turned off. Pick a provider in Settings.');
  if (p.provider === 'ollama') {
    const res = await fetchImpl(`${p.endpoint}/api/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: p.model, stream: false, options: { temperature: 0.2 }, messages: [{ role: 'system', content: prompt.system }, { role: 'user', content: prompt.user }] }),
      signal,
    });
    if (!res.ok) throw new Error(`Ollama returned ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const j = (await res.json()) as { message?: { content?: string } };
    return j.message?.content ?? '';
  }
  if (!s.apiKey) throw new Error('No API key saved. Add one in Settings.');
  if (p.provider === 'openai') {
    const res = await fetchImpl(`${p.endpoint}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${s.apiKey}` },
      body: JSON.stringify({ model: p.model, temperature: 0.2, messages: [{ role: 'system', content: prompt.system }, { role: 'user', content: prompt.user }] }),
      signal,
    });
    if (!res.ok) throw new Error(`Provider returned ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const j = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    return j.choices?.[0]?.message?.content ?? '';
  }
  const res = await fetchImpl(`${p.endpoint}/v1/messages`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': s.apiKey, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: p.model, max_tokens: 1500, temperature: 0.2, system: prompt.system, messages: [{ role: 'user', content: prompt.user }] }),
    signal,
  });
  if (!res.ok) throw new Error(`Anthropic returned ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const j = (await res.json()) as { content?: { type: string; text?: string }[] };
  return (j.content ?? []).filter((c) => c.type === 'text').map((c) => c.text).join('');
}
