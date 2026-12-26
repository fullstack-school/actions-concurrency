// npm run push -- <case|all> [round]: makes the case's pushes to your copy of this repo, waits for every run to
// finish, and writes recordings/<case>-<round>.json. Needs GITHUB_TOKEN and push access to origin.
import { execFile } from 'node:child_process';
import { appendFileSync, copyFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { CASES } from './cases.ts';
import { type ApiRun, describeRun } from './describe-run.ts';
import type { Push, Recording } from './fate.ts';
import { api, remote } from './github.ts';

const GAP = 5_000; // between pushes
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function record(name: string, round: number) {
  const spec = CASES[name];
  if (!spec) throw new Error(`no case "${name}": ${Object.keys(CASES).join(', ')}`);
  const workflow = `.github/workflows/${spec.workflow ?? name}.yml`;
  const branch = `${spec.branch ?? name}/${round}-${Date.now().toString(36)}`;
  const dir = mkdtempSync(join(tmpdir(), 'push-'));
  const git = async (...args: string[]) =>
    (await promisify(execFile)('git', args, { cwd: dir })).stdout;
  await git('clone', '--quiet', remote(), '.');
  await git('switch', '--quiet', '-c', branch);
  // An invalid workflow on main would add a failed run to every push of every branch, so it lives in invalid/.
  if (spec.invalid) {
    copyFileSync(
      join(dir, 'invalid', `${name}.yml`),
      join(dir, '.github/workflows', `${name}.yml`),
    );
    await git('add', '-A');
  }
  // Create the branch first, without a run, so github.event.before is a real commit on push 1.
  await git('commit', '--quiet', '--allow-empty', '-m', 'start [skip ci]');
  await git('push', '--quiet', 'origin', branch);

  const pushes: Push[] = [];
  const start = Date.now() + 1000;
  for (const [i, commit] of spec.commits.entries()) {
    await sleep(Math.max(0, start + i * GAP - Date.now()));
    if (commit.service)
      appendFileSync(join(dir, 'services', commit.service, 'version.txt'), `${i}\n`);
    await git('add', '-A');
    await git('commit', '--quiet', '--allow-empty', '-m', commit.message);
    await git('push', '--quiet', 'origin', branch);
    const sha = (await git('rev-parse', 'HEAD')).trim();
    pushes.push({
      n: i + 1,
      message: commit.message,
      sha,
      pushedAt: new Date().toISOString(),
      run: null,
    });
  }

  const deadline = Date.now() + 9 * 60_000;
  let runs: ApiRun[] = [];
  for (;;) {
    await sleep(8000);
    const page = await (
      await api(`actions/runs?branch=${encodeURIComponent(branch)}&per_page=50`)
    ).json();
    runs = page.workflow_runs.filter(
      (r: ApiRun) => r.path === workflow && pushes.some((p) => p.sha === r.head_sha),
    );
    if (runs.length >= pushes.length && runs.every((r) => r.status === 'completed')) break;
    if (Date.now() > deadline) throw new Error(`${name}: runs still going after 9 minutes`);
  }

  for (const p of pushes) {
    const run = runs.find((r) => r.head_sha === p.sha);
    if (!run) throw new Error(`${name}: no run for push ${p.n}`);
    p.run = await describeRun(run);
  }
  const rec: Recording = { case: name, round, branch, pushes };
  writeFileSync(`recordings/${name}-${round}.json`, `${JSON.stringify(rec, null, 2)}\n`);
  await git('push', '--quiet', 'origin', '--delete', branch);
  rmSync(dir, { recursive: true, force: true });
  console.log(`recordings/${name}-${round}.json`);
}

const [name = 'all', round = '1'] = process.argv.slice(2);
const names = name === 'all' ? Object.keys(CASES) : name.split(',');
const results = await Promise.allSettled(names.map((n) => record(n, Number(round))));
for (const r of results) if (r.status === 'rejected') console.error(String(r.reason));
process.exitCode = results.some((r) => r.status === 'rejected') ? 1 : 0;
