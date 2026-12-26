// npm run refetch: reads every recorded run from the API again and rewrites recordings/, without pushing anything.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { type ApiRun, describeRun } from './describe-run.ts';
import type { Recording } from './fate.ts';
import { api } from './github.ts';

await Promise.all(
  readdirSync('recordings').map(async (file) => {
    const rec: Recording = JSON.parse(readFileSync(`recordings/${file}`, 'utf8'));
    for (const p of rec.pushes) {
      if (!p.run) continue;
      const run: ApiRun = await (await api(`actions/runs/${p.run.id}`)).json();
      p.run = await describeRun(run);
    }
    writeFileSync(`recordings/${file}`, `${JSON.stringify(rec, null, 2)}\n`);
  }),
);
