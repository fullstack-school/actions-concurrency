// npm run report [-- <case> …]: the recorded rounds as a table. Reads recordings/, touches no network.
import { readdirSync, readFileSync } from 'node:fs';
import { CASES } from './cases.ts';
import { deployOrder, type Fate, fate, type Recording } from './fate.ts';

export const load = (): Recording[] =>
  readdirSync('recordings')
    .map((f): Recording => JSON.parse(readFileSync(`recordings/${f}`, 'utf8')))
    .sort(
      (a, b) =>
        Object.keys(CASES).indexOf(a.case) - Object.keys(CASES).indexOf(b.case) ||
        a.round - b.round,
    );

const MARK: Record<Fate, string> = {
  deployed: 'deployed',
  'cancelled while waiting': 'never ran',
  'cancelled while running': 'cut off',
  'invalid workflow': 'invalid',
};

if (import.meta.main) {
  console.log(
    `${'workflow'.padEnd(26)}round  ${[1, 2, 3, 4, 5].map((n) => `push ${n}`.padEnd(10)).join('')}deploy order`,
  );
  const only = process.argv.slice(2);
  for (const rec of load().filter((r) => !only.length || only.includes(r.case))) {
    const cells = [0, 1, 2, 3, 4].map((i) =>
      (rec.pushes[i] ? MARK[fate(rec.pushes[i])] : '').padEnd(10),
    );
    console.log(
      `${rec.case.padEnd(26)}${String(rec.round).padEnd(7)}${cells.join('')}${deployOrder(rec).join(' ') || '-'}`,
    );
  }
}
