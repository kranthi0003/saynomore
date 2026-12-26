import type {
  Cadence,
  Charge,
  CurrencyTotals,
  Flag,
  MerchantOverride,
  Override,
  Report,
  Subscription,
  Transaction,
} from './types';
import { billLabel, getService, identifyMerchant, looksLikeBill } from './normalize';
import { formatMoney } from './money';

const DAY = 86_400_000;
const toTime = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const toIso = (t: number) => new Date(t).toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => Math.round((toTime(b) - toTime(a)) / DAY);

export const CADENCE_DAYS: Record<Exclude<Cadence, 'unknown'>, number> = {
  weekly: 7,
  monthly: 30.44,
  quarterly: 91.31,
  'half-yearly': 182.62,
  yearly: 365.25,
};
export const CYCLES_PER_YEAR: Record<Cadence, number> = { weekly: 52, monthly: 12, quarterly: 4, 'half-yearly': 2, yearly: 1, unknown: 1 };
const CADENCE_RANGES: [Exclude<Cadence, 'unknown'>, number, number][] = [
  ['weekly', 5, 9],
  ['monthly', 25, 36],
  ['quarterly', 80, 100],
  ['half-yearly', 170, 195],
  ['yearly', 340, 390],
];

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function classifyInterval(days: number): Exclude<Cadence, 'unknown'> | null {
  for (const [c, lo, hi] of CADENCE_RANGES) if (days >= lo && days <= hi) return c;
  return null;
}

/** Infers cadence and how regular the series is (share of gaps that fit, allowing a skipped cycle). */
export function inferCadence(dates: string[]): { cadence: Cadence; regularity: number } {
  if (dates.length < 2) return { cadence: 'unknown', regularity: 0 };
  const gaps = dates.slice(1).map((d, i) => daysBetween(dates[i], d));
  const base = classifyInterval(median(gaps)) ?? classifyInterval(Math.min(...gaps.filter((g) => g > 3)));
  if (!base) return { cadence: 'unknown', regularity: 0 };
  const nominal = CADENCE_DAYS[base];
  const tol = Math.max(3, nominal * 0.18);
  const ok = gaps.filter((g) => {
    for (let k = 1; k <= 3; k++) if (Math.abs(g - nominal * k) <= tol * Math.sqrt(k)) return true;
    return false;
  }).length;
  return { cadence: base, regularity: ok / gaps.length };
}

interface Series {
  charges: Charge[];
  trialCharge?: Charge;
}

const amountClose = (a: number, b: number, rel = 0.12) => Math.abs(a - b) <= Math.max(0.5, rel * Math.max(a, b));

function clusterByAmount(charges: Charge[], rel = 0.12): Series[] {
  const clusters: { ref: number; charges: Charge[] }[] = [];
  for (const c of [...charges].sort((a, b) => a.amount - b.amount)) {
    // Compare against the smallest amount in the cluster so clusters can't drift upwards link by link.
    const hit = clusters.find((cl) => amountClose(cl.ref, c.amount, rel));
    if (hit) hit.charges.push(c);
    else clusters.push({ ref: c.amount, charges: [c] });
  }
  return clusters.map((cl) => ({ charges: cl.charges.sort((a, b) => a.date.localeCompare(b.date)) }));
}

const first = (s: Series) => s.charges[0].date;
const last = (s: Series) => s.charges[s.charges.length - 1].date;

/** Joins series that continue each other (price changes) and attaches tiny leading trial charges. */
function mergeSeries(series: Series[], known: boolean): Series[] {
  let list = [...series].sort((a, b) => first(a).localeCompare(first(b)));
  let changed = true;
  while (changed) {
    changed = false;
    outer: for (let i = 0; i < list.length; i++) {
      for (let j = 0; j < list.length; j++) {
        if (i === j) continue;
        const a = list[i];
        const b = list[j];
        if (last(a) >= first(b)) continue; // only join A -> B when A ends before B starts
        const gap = daysBetween(last(a), first(b));
        const aCad = inferCadence(a.charges.map((c) => c.date)).cadence;
        const bCad = inferCadence(b.charges.map((c) => c.date)).cadence;
        const cad = bCad !== 'unknown' ? bCad : aCad;
        const gapFits = cad !== 'unknown' ? classifyInterval(gap) === cad : gap <= 40;
        const sameCadence = aCad === 'unknown' || bCad === 'unknown' || aCad === bCad;
        const bAmount = median(b.charges.map((c) => c.amount));
        // A tiny first charge followed by a real series = free/cheap trial that converted.
        if (a.charges.length === 1 && a.charges[0].amount < bAmount * 0.5 && gap <= 45 && !a.trialCharge) {
          b.trialCharge = a.charges[0];
          b.charges = [a.charges[0], ...b.charges];
          list.splice(i, 1);
          changed = true;
          break outer;
        }
        const aAmount = median(a.charges.map((c) => c.amount));
        const plausibleChange = known || Math.abs(bAmount - aAmount) <= 0.6 * aAmount;
        if (gapFits && sameCadence && plausibleChange && (a.charges.length + b.charges.length >= 3 || known)) {
          b.charges = [...a.charges, ...b.charges];
          b.trialCharge = a.trialCharge;
          list.splice(i, 1);
          changed = true;
          break outer;
        }
      }
    }
    list = list.sort((x, y) => first(x).localeCompare(first(y)));
  }
  return list;
}

function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

export interface AnalyzeOptions {
  /** End of the statement period used to judge whether something is still active. Defaults to the latest transaction date. */
  asOf?: string;
  /** "Today" for upcoming-charge maths. Defaults to the real current date. */
  today?: string;
  overrides?: Record<string, Override>;
  merchantOverrides?: Record<string, MerchantOverride>;
  renewalWindowDays?: number;
}

const OVERLAP_LIMITS: Record<string, number> = {
  music: 2, 'cloud-storage': 2, ai: 2, vpn: 2, delivery: 2, dating: 2, fitness: 2, audiobooks: 2, video: 3, news: 3,
};

export function analyze(transactions: Transaction[], opts: AnalyzeOptions = {}): Report {
  const debits = transactions.filter((t) => t.amount > 0).sort((a, b) => a.date.localeCompare(b.date));
  const all = [...transactions].sort((a, b) => a.date.localeCompare(b.date));
  const asOf = opts.asOf ?? all[all.length - 1]?.date ?? toIso(Date.now());
  const today = opts.today ?? toIso(Date.now());
  const window = opts.renewalWindowDays ?? 45;
  const overrides = opts.overrides ?? {};
  const mOverrides = opts.merchantOverrides ?? {};

  const groups = new Map<string, { merchantKey: string; currency: string; name: string; serviceId?: string; charges: Charge[]; raw: string[] }>();
  for (const t of debits) {
    const m = identifyMerchant(t.description);
    const ov = mOverrides[m.key];
    const serviceId = ov?.serviceId ?? m.serviceId;
    const key = `${t.currency}|${m.key}`;
    let g = groups.get(key);
    if (!g) {
      g = { merchantKey: m.key, currency: t.currency, name: ov?.name ?? getService(serviceId)?.name ?? billLabel(t.description, m.name) ?? m.name, serviceId, charges: [], raw: [] };
      groups.set(key, g);
    }
    g.charges.push({ date: t.date, amount: t.amount, description: t.description });
    g.raw.push(t.description);
  }

  const subs: Subscription[] = [];
  const hidden: { id: string; name: string }[] = [];
  for (const g of groups.values()) {
    const service = getService(g.serviceId);
    const known = !!service;
    const isBill = !known && looksLikeBill(g.raw[0]);
    const series = mergeSeries(clusterByAmount(g.charges, isBill ? 0.6 : 0.12), known);
    let idx = 0;
    for (const s of series) {
      const dates = s.charges.map((c) => c.date);
      const regular = s.trialCharge ? s.charges.slice(1) : s.charges;
      let { cadence, regularity } = inferCadence(regular.map((c) => c.date));
      const amounts = regular.map((c) => c.amount);
      const spread = (Math.max(...amounts) - Math.min(...amounts)) / Math.max(...amounts);
      const noise = g.charges.length / s.charges.length; // many other charges at this merchant = probably not a subscription
      let confidence = 0;
      if (regular.length >= 3 && cadence !== 'unknown' && regularity >= 0.6) confidence = 0.55 + 0.1 * Math.min(regular.length - 3, 3) + 0.15 * regularity;
      else if (regular.length === 2 && cadence !== 'unknown' && (known || spread < 0.03)) confidence = 0.5;
      else if (known && regular.length === 1 && cadence === 'unknown' && series.length === 1) {
        // A single charge from a known subscription service. If months passed with no repeat, it's probably yearly.
        if (daysBetween(regular[0].date, asOf) > 60) cadence = 'yearly';
        confidence = 0.45;
      } else continue;
      if (known) confidence += 0.2;
      if (!known && !isBill && spread > 0.05) confidence -= 0.15;
      if (!known && !isBill && spread > 0.15) continue;
      if (!known && noise > 2) confidence -= 0.25;
      if (!known && noise > 1.5 && !(spread < 0.02 && regular.length >= 4)) continue;
      confidence = Math.max(0, Math.min(1, confidence));
      if (confidence < 0.4) continue;

      const latest = regular[regular.length - 1];
      const nominal = cadence === 'unknown' ? null : CADENCE_DAYS[cadence];
      const active = nominal ? daysBetween(latest.date, asOf) <= nominal * 1.5 + 7 : daysBetween(latest.date, asOf) <= 45;
      let nextCharge: string | undefined;
      if (nominal && active) {
        let t = toTime(latest.date);
        const step = cadence === 'monthly' ? 0 : nominal * DAY;
        let n = 0;
        do {
          n++;
          if (cadence === 'monthly') {
            const d = new Date(toTime(latest.date));
            d.setUTCMonth(d.getUTCMonth() + n);
            t = d.getTime();
          } else if (cadence === 'yearly') {
            const d = new Date(toTime(latest.date));
            d.setUTCFullYear(d.getUTCFullYear() + n);
            t = d.getTime();
          } else t += step;
        } while (toIso(t) < today && n < 1000);
        nextCharge = toIso(t);
      }
      const cycles = CYCLES_PER_YEAR[cadence];
      const amount = latest.amount;
      const yearly = amount * cycles;
      const descriptor = g.raw[0];
      const kind: Subscription['kind'] = isBill ? 'bill' : 'subscription';
      const id = hash(`${g.currency}|${g.merchantKey}|${idx++}`);
      const flags: Flag[] = [];
      const fmt = (n: number) => formatMoney(n, g.currency);

      if (s.trialCharge) {
        flags.push({
          type: 'trial-converted',
          title: 'Trial turned paid',
          detail: `Started at ${fmt(s.trialCharge.amount)} on ${s.trialCharge.date}, now ${fmt(amount)} per ${cadenceUnit(cadence)}.`,
        });
      }
      const firstFull = regular[0].amount;
      if (!isBill && amount > firstFull * 1.03 && amount - firstFull >= 0.5) {
        const firstHigher = regular.find((c) => c.amount > firstFull * 1.03)!;
        flags.push({
          type: 'price-increase',
          title: 'Price went up',
          detail: `${fmt(firstFull)} → ${fmt(amount)} (+${Math.round(((amount - firstFull) / firstFull) * 100)}%) since ${firstHigher.date}.`,
        });
      }
      if (!active) {
        flags.push({ type: 'stopped', title: 'Looks cancelled', detail: `No charge since ${latest.date}.` });
      } else {
        if (nextCharge && cadence === 'yearly' && daysBetween(today, nextCharge) <= window) {
          flags.push({
            type: 'renewal-soon',
            title: 'Annual renewal coming',
            detail: `${fmt(amount)} expected around ${nextCharge}. Decide before it renews.`,
          });
        }
      }
      if (!known && kind === 'subscription') {
        flags.push({ type: 'unknown-merchant', title: 'Who is this?', detail: `Recurring charge from "${descriptor}". Rename it or ask AI to identify it.` });
      }

      const ov = overrides[id] ?? {};
      if (ov.dismissed) {
        hidden.push({ id, name: g.name });
        continue;
      }
      subs.push({
        id,
        merchantKey: g.merchantKey,
        name: g.name,
        serviceId: g.serviceId,
        emoji: service?.emoji ?? (kind === 'bill' ? '🧾' : '🔁'),
        category: service?.category ?? (kind === 'bill' ? 'bill' : 'other'),
        kind,
        currency: g.currency,
        cadence,
        amount,
        monthly: yearly / 12,
        yearly,
        firstSeen: dates[0],
        lastSeen: latest.date,
        nextCharge,
        charges: s.charges,
        confidence: Math.round(confidence * 100) / 100,
        active,
        flags,
        decision: ov.decision ?? 'undecided',
        downgradeTo: ov.downgradeTo,
        done: ov.done,
        sampleDescriptor: descriptor,
      });
    }
  }

  // Same merchant billed by two live series at once = probably two accounts or a double charge.
  const byMerchant = new Map<string, Subscription[]>();
  for (const s of subs.filter((x) => x.active)) {
    const k = `${s.currency}|${s.merchantKey}`;
    byMerchant.set(k, [...(byMerchant.get(k) ?? []), s]);
  }
  for (const list of byMerchant.values()) {
    if (list.length < 2) continue;
    for (const s of list) {
      const others = list.filter((o) => o !== s);
      s.flags.unshift({
        type: 'billed-twice',
        title: 'Billed twice',
        detail: `${s.name} is also charging ${others.map((o) => formatMoney(o.amount, o.currency)).join(', ')} on a separate schedule. Two accounts, or a duplicate?`,
      });
    }
  }
  // Several services doing the same job.
  const byCategory = new Map<string, Subscription[]>();
  for (const s of subs.filter((x) => x.active && x.kind === 'subscription')) {
    const k = `${s.currency}|${s.category}`;
    byCategory.set(k, [...(byCategory.get(k) ?? []), s]);
  }
  for (const [key, list] of byCategory) {
    const cat = key.split('|')[1];
    const limit = OVERLAP_LIMITS[cat];
    const distinct = new Set(list.map((s) => s.merchantKey));
    if (!limit || distinct.size < limit) continue;
    const names = [...new Set(list.map((s) => s.name))];
    for (const s of list) {
      s.flags.push({
        type: 'overlap',
        title: `${distinct.size} ${categoryLabel(cat)} services`,
        detail: `You pay for ${names.join(', ')}. Do you need all of them?`,
      });
    }
  }

  // Quiet drips: long-running, never-changing, cheaper-than-typical charges with nothing else to say about them.
  const byCurrency = new Map<string, Subscription[]>();
  for (const s of subs.filter((x) => x.active && x.kind === 'subscription')) byCurrency.set(s.currency, [...(byCurrency.get(s.currency) ?? []), s]);
  for (const list of byCurrency.values()) {
    const med = median(list.map((s) => s.monthly));
    for (const s of list) {
      const amounts = s.charges.map((c) => c.amount);
      const months = daysBetween(s.firstSeen, s.lastSeen) / 30.44;
      if (s.flags.length || months < 5 || Math.max(...amounts) !== Math.min(...amounts) || s.monthly > med) continue;
      const paid = amounts.reduce((a, b) => a + b, 0);
      s.flags.push({
        type: 'quiet-drip',
        title: 'Quiet drip',
        detail: `Same small charge for ${Math.round(months) + 1} months. ${formatMoney(paid, s.currency)} paid so far. Still using it?`,
      });
    }
  }

  const sortFn = (a: Subscription, b: Subscription) => Number(b.active) - Number(a.active) || b.yearly - a.yearly;
  const subscriptions = subs.filter((s) => s.kind === 'subscription').sort(sortFn);
  const bills = subs.filter((s) => s.kind === 'bill').sort(sortFn);
  return {
    asOf,
    generatedAt: new Date().toISOString(),
    period: all.length ? { from: all[0].date, to: all[all.length - 1].date } : null,
    transactionCount: transactions.length,
    subscriptions,
    bills,
    totals: computeTotals([...subscriptions, ...bills]),
    hidden,
  };
}

const ACTIONABLE = new Set(['price-increase', 'trial-converted', 'billed-twice', 'overlap', 'quiet-drip', 'unknown-merchant', 'renewal-soon']);

/** Savings for one item given the user's decision, per year. */
export function yearlySavings(s: Subscription): number {
  if (!s.active) return 0;
  if (s.decision === 'cancel') return s.yearly;
  if (s.decision === 'downgrade' && s.downgradeTo !== undefined && s.downgradeTo < s.amount) {
    return (s.amount - Math.max(0, s.downgradeTo)) * CYCLES_PER_YEAR[s.cadence];
  }
  return 0;
}

export function computeTotals(items: Subscription[]): CurrencyTotals[] {
  const map = new Map<string, CurrencyTotals>();
  for (const s of items) {
    let t = map.get(s.currency);
    if (!t) {
      t = { currency: s.currency, activeCount: 0, monthly: 0, yearly: 0, savingsYearly: 0, potentialYearly: 0 };
      map.set(s.currency, t);
    }
    if (!s.active) continue;
    t.savingsYearly += yearlySavings(s);
    if (s.kind !== 'subscription') continue;
    t.activeCount++;
    t.monthly += s.monthly;
    t.yearly += s.yearly;
    if (s.flags.some((f) => ACTIONABLE.has(f.type))) t.potentialYearly += s.yearly;
  }
  return [...map.values()].sort((a, b) => b.yearly - a.yearly);
}

export function cadenceUnit(c: Cadence): string {
  return { weekly: 'week', monthly: 'month', quarterly: 'quarter', 'half-yearly': 'half-year', yearly: 'year', unknown: 'charge' }[c];
}

export function categoryLabel(c: string): string {
  return (
    {
      music: 'music', 'cloud-storage': 'cloud storage', ai: 'AI', vpn: 'VPN', delivery: 'delivery', dating: 'dating', fitness: 'fitness',
      audiobooks: 'reading', video: 'streaming', news: 'news',
    } as Record<string, string>
  )[c] ?? c;
}
