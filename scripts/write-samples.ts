// Writes the fictional demo statements to disk so you can try the self-hosted import flow.
// Usage: npx tsx scripts/write-samples.ts [outDir]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { sampleStatementIndia, sampleStatementUS } from '../packages/core/src/index';

const out = process.argv[2] ?? 'samples';
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'sample-hdfc-india.csv'), sampleStatementIndia());
writeFileSync(join(out, 'sample-chase-us.csv'), sampleStatementUS());
console.log(`Wrote sample statements to ${out}/`);
