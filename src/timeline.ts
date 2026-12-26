// npm run timeline -- <case,case> [round]: the pushes as spans, in seconds after the first run was created.
import { readFileSync } from 'node:fs';
import { fate, type Recording } from './fate.ts';

const [cases = 'default,queue-max', round = '1'] = process.argv.slice(2);
const seconds = (iso: string, zero: string) => (Date.parse(iso) - Date.parse(zero)) / 1000;

const groups = cases.split(',').map((name) => {
  const rec: Recording = JSON.parse(readFileSync(`recordings/${name}-${round}.json`, 'utf8'));
  const zero = rec.pushes[0].run?.createdAt ?? '';
  return {
    label: name,
    rows: rec.pushes.map((p) => {
      if (!p.run) throw new Error(`push ${p.n} has no run`);
      const deploy = p.run.jobs.find((j) => j.name === 'deploy');
      const result = fate(p);
      const ran = result !== 'cancelled while waiting' && deploy?.startedAt;
      return {
        label: `push ${p.n}`,
        start: seconds(p.run.createdAt, zero),
        ...(ran ? { run: seconds(deploy.startedAt ?? '', zero) } : {}),
        end: seconds((ran && deploy.completedAt) || p.run.updatedAt, zero),
        ...(result === 'deployed' ? {} : { cancelled: true }),
      };
    }),
  };
});
console.log(JSON.stringify(groups, null, 2));
