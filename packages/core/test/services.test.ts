import { describe, expect, it } from 'vitest';
import { SERVICES, identifyMerchant } from '../src';

describe('services.json (community cancel database)', () => {
  it('has unique ids and complete entries', () => {
    const ids = new Set<string>();
    for (const s of SERVICES) {
      expect(s.id, 'id must be kebab-case').toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(ids.has(s.id), `duplicate id ${s.id}`).toBe(false);
      ids.add(s.id);
      expect(s.name.length, s.id).toBeGreaterThan(0);
      expect(s.aliases.length, `${s.id} needs at least one alias`).toBeGreaterThan(0);
      expect(s.cancelUrl, s.id).toMatch(/^https:\/\//);
      expect(s.steps.length, `${s.id} needs cancel steps`).toBeGreaterThan(0);
      expect(s.region.length, s.id).toBeGreaterThan(0);
    }
  });

  it('aliases are valid regexes that identify their own service', () => {
    for (const s of SERVICES) {
      for (const a of s.aliases) {
        expect(() => new RegExp(a, 'i'), `${s.id}: ${a}`).not.toThrow();
        // Plain-text aliases should resolve back to their service (first match wins, so order matters).
        if (/^[A-Z0-9 .]+$/.test(a)) expect(identifyMerchant(`POS ${a} 4412`).serviceId, `${s.id}: "${a}"`).toBe(s.id);
      }
    }
  });
});
