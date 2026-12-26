export type Job = {
  name: string;
  conclusion: string | null;
  startedAt: string | null;
  completedAt: string | null;
};
export type Push = {
  n: number;
  message: string;
  sha: string;
  pushedAt: string;
  run: {
    id: number;
    url: string;
    conclusion: string | null;
    createdAt: string;
    updatedAt: string;
    jobs: Job[];
    deployStep: { conclusion: string | null; startedAt: string | null } | null;
    deployed: string[];
  } | null;
};
export type Recording = { case: string; round: number; branch: string; pushes: Push[] };

export type Fate =
  | 'deployed'
  | 'cancelled while waiting'
  | 'cancelled while running'
  | 'invalid workflow';

// #region fate
/** What happened to one push's deploy, from the run and its jobs as the API returns them. */
export function fate({ n, run }: Push): Fate {
  if (!run) throw new Error(`push ${n} has no run`);
  const deploy = run.jobs.find((j) => j.name === 'deploy');
  if (deploy?.conclusion === 'success') return 'deployed';
  // With the group on the workflow, a run cancelled in line has no jobs: no runner ever picked it up.
  if (run.conclusion === 'cancelled')
    return deploy?.startedAt ? 'cancelled while running' : 'cancelled while waiting';
  if (run.conclusion === 'failure' && run.jobs.length === 0) return 'invalid workflow';
  throw new Error(`push ${n}: ${run.conclusion}, not a case this repo knows`);
}
// #endregion

/** The commits that deployed, in the order their deploy jobs started. */
export function deployOrder(rec: Recording): number[] {
  return rec.pushes
    .filter((p) => fate(p) === 'deployed')
    .map((p) => ({ n: p.n, at: p.run?.jobs.find((j) => j.name === 'deploy')?.startedAt ?? '' }))
    .sort((a, b) => a.at.localeCompare(b.at))
    .map((p) => p.n);
}
