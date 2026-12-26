import type { Subscription } from './types';
import { formatMoney } from './money';
import { cadenceUnit } from './detect';
import { SERVICES } from './normalize';
import type { EmailKind } from './cancel/emails';

export interface Prompt {
  system: string;
  user: string;
}

const BASE =
  'You help people find and cut unwanted recurring charges. Be concrete and brief. Never invent facts you are unsure about: say "unsure" instead. ';

/** Only statement descriptors, amounts and cadence are sent. Never the whole statement. */
export function identifyPrompt(items: Pick<Subscription, 'sampleDescriptor' | 'amount' | 'currency' | 'cadence'>[]): Prompt {
  const known = SERVICES.map((s) => `${s.id} (${s.name})`).join(', ');
  return {
    system:
      BASE +
      'Identify merchants from cryptic bank or card statement descriptors. Reply with JSON only: an array of objects ' +
      '{"descriptor": string, "merchant": string, "serviceId": string|null, "category": string, "confidence": "high"|"medium"|"low", "reason": string}. ' +
      `Use serviceId only if it matches one of these known ids: ${known}.`,
    user: items
      .map((i) => `- "${i.sampleDescriptor}" ${formatMoney(i.amount, i.currency)} per ${cadenceUnit(i.cadence)}`)
      .join('\n'),
  };
}

export interface IdentifyResult {
  descriptor: string;
  merchant: string;
  serviceId: string | null;
  category: string;
  confidence: 'high' | 'medium' | 'low';
  reason: string;
}

/** Pulls the first JSON array out of a model reply (models love wrapping JSON in prose or code fences). */
export function extractJsonArray<T>(text: string): T[] {
  const start = text.indexOf('[');
  const end = text.lastIndexOf(']');
  if (start < 0 || end <= start) return [];
  try {
    const v = JSON.parse(text.slice(start, end + 1));
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export function emailPrompt(s: Subscription, kind: EmailKind, template: string, extra?: string): Prompt {
  const facts = [
    `Service: ${s.name}`,
    `Charge: ${formatMoney(s.amount, s.currency)} per ${cadenceUnit(s.cadence)} since ${s.firstSeen}`,
    `Recent charges: ${s.charges.slice(-4).map((c) => `${c.date} ${formatMoney(c.amount, s.currency)}`).join(', ')}`,
    `Statement descriptor: ${s.sampleDescriptor}`,
    ...s.flags.map((f) => `${f.title}: ${f.detail}`),
  ].join('\n');
  return {
    system:
      BASE +
      `Rewrite the user's ${kind === 'dispute' ? 'bank dispute note' : kind === 'refund' ? 'refund request' : 'cancellation request'} email so it is polite, firm, specific and short. ` +
      'Keep every fact and every request in the template. Do not add legal threats or invent policies. Reply with plain text: first line "Subject: ...", a blank line, then the body.',
    user: `Facts:\n${facts}\n\n${extra ? `Extra context from me: ${extra}\n\n` : ''}Template:\n${template}`,
  };
}

export interface Alternative {
  name: string;
  approxPrice: string;
  why: string;
  caveat: string;
}

export function alternativesPrompt(s: Subscription, region: string): Prompt {
  return {
    system:
      BASE +
      'Suggest up to 4 cheaper ways to get the same value: free tiers, cheaper plans of the same service, bundles the person may already have, family plans, or alternatives. ' +
      'Prices change often, so give approximate prices and tell the person to verify. Reply with JSON only: an array of {"name": string, "approxPrice": string, "why": string, "caveat": string}.',
    user: `I pay ${formatMoney(s.amount, s.currency)} per ${cadenceUnit(s.cadence)} for ${s.name} (category: ${s.category}). Region: ${region}.`,
  };
}
