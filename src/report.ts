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
  const only = process.argv.slice(2);
  const shown = load().filter((r) => !only.length || only.includes(r.case));
  const width = Math.max(...shown.map((r) => r.case.length)) + 2;
  const row = (name: string, round: string, cells: string[], order: string) =>
    console.log(
      name.padEnd(width) + round.padEnd(7) + cells.map((c) => c.padEnd(10)).join('') + order,
    );
  row('workflow', 'round', ['push 1', 'push 2', 'push 3', 'push 4', 'push 5'], 'order');
  for (const rec of shown) {
    const cells = [0, 1, 2, 3, 4].map((i) => (rec.pushes[i] ? MARK[fate(rec.pushes[i])] : ''));
    row(rec.case, String(rec.round), cells, deployOrder(rec).join(' ') || 'none');
  }
}
