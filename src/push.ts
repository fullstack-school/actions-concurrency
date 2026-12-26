// npm run push -- <case|all> [round]: makes the case's pushes to your copy of this repo, waits for every run to
// finish, and writes recordings/<case>-<round>.json. Needs GITHUB_TOKEN and push access to origin.
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CASES } from './cases.ts';
import type { Job, Push, Recording } from './fate.ts';
import { api, remote } from './github.ts';

const GAP = 5_000; // between pushes
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type ApiRun = {
  id: number;
  html_url: string;
  head_sha: string;
  status: string;
  conclusion: string | null;
  created_at: string;
  updated_at: string;
};
type ApiJob = {
  id: number;
  name: string;
  conclusion: string | null;
  started_at: string | null;
  completed_at: string | null;
};

async function record(name: string, round: number) {
  const spec = CASES[name];
  if (!spec) throw new Error(`no case "${name}": ${Object.keys(CASES).join(', ')}`);
  const branch = `${spec.branch ?? name}/${round}-${Date.now().toString(36)}`;
  const dir = mkdtempSync(join(tmpdir(), 'push-'));
  const git = (...args: string[]) =>
    execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  git('clone', '--quiet', remote(), '.');
  git('switch', '--quiet', '-c', branch);
  // Create the branch first, without a run, so github.event.before is a real commit on push 1.
  git('commit', '--quiet', '--allow-empty', '-m', 'start [skip ci]');
  git('push', '--quiet', 'origin', branch);

  const pushes: Push[] = [];
  const start = Date.now() + 1000;
  for (const [i, commit] of spec.commits.entries()) {
    await sleep(Math.max(0, start + i * GAP - Date.now()));
    if (commit.service)
      appendFileSync(join(dir, 'services', commit.service, 'version.txt'), `${i}\n`);
    git('add', '-A');
    git('commit', '--quiet', '--allow-empty', '-m', commit.message);
    git('push', '--quiet', 'origin', branch);
    const sha = git('rev-parse', 'HEAD').trim();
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
    runs = page.workflow_runs.filter((r: ApiRun) => pushes.some((p) => p.sha === r.head_sha));
    if (runs.length >= pushes.length && runs.every((r) => r.status === 'completed')) break;
    if (Date.now() > deadline) throw new Error(`${name}: runs still going after 9 minutes`);
  }

  for (const p of pushes) {
    const run = runs.find((r) => r.head_sha === p.sha);
    if (!run) throw new Error(`${name}: no run for push ${p.n}`);
    const { jobs } = await (await api(`actions/runs/${run.id}/jobs`)).json();
    const deploy = jobs.find((j: ApiJob) => j.name === 'deploy');
    const log = deploy?.started_at
      ? await api(`actions/jobs/${deploy.id}/logs`).then(
          (r) => r.text(),
          () => '',
        )
      : '';
    p.run = {
      id: run.id,
      url: run.html_url,
      conclusion: run.conclusion,
      createdAt: run.created_at,
      updatedAt: run.updated_at,
      jobs: jobs.map(
        (j: ApiJob): Job => ({
          name: j.name,
          conclusion: j.conclusion,
          startedAt: j.started_at,
          completedAt: j.completed_at,
        }),
      ),
      deployed: /Z deployed (.+) at [0-9a-f]{7}\s*$/m.exec(log)?.[1] ?? null,
    };
  }
  const rec: Recording = { case: name, round, branch, pushes };
  writeFileSync(`recordings/${name}-${round}.json`, `${JSON.stringify(rec, null, 2)}\n`);
  git('push', '--quiet', 'origin', '--delete', branch);
  rmSync(dir, { recursive: true, force: true });
  console.log(`recordings/${name}-${round}.json`);
}

const [name = 'all', round = '1'] = process.argv.slice(2);
const names = name === 'all' ? Object.keys(CASES) : name.split(',');
const results = await Promise.allSettled(names.map((n) => record(n, Number(round))));
for (const r of results) if (r.status === 'rejected') console.error(String(r.reason));
process.exitCode = results.some((r) => r.status === 'rejected') ? 1 : 0;
