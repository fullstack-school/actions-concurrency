import type { Job, Push } from './fate.ts';
import { api } from './github.ts';

export type ApiRun = {
  id: number;
  html_url: string;
  head_sha: string;
  path: string;
  status: string;
  conclusion: string | null;
  created_at: string;
  updated_at: string;
};
type ApiStep = { name: string; conclusion: string | null; started_at: string | null };
type ApiJob = ApiStep & { id: number; completed_at: string | null; steps?: ApiStep[] };

/** One run with its jobs, how far its deploy step got, and the line the deploy script printed. */
export async function describeRun(run: ApiRun): Promise<NonNullable<Push['run']>> {
  const { jobs }: { jobs: ApiJob[] } = await (await api(`actions/runs/${run.id}/jobs`)).json();
  const deploy = jobs.find((j) => j.name === 'deploy');
  const step = deploy?.steps?.find((s) => /deploy/i.test(s.name));
  const log = step
    ? await api(`actions/jobs/${deploy?.id}/logs`).then(
        (r) => r.text(),
        () => '',
      )
    : '';
  return {
    id: run.id,
    url: run.html_url,
    conclusion: run.conclusion,
    createdAt: run.created_at,
    updatedAt: run.updated_at,
    jobs: jobs.map(
      (j): Job => ({
        name: j.name,
        conclusion: j.conclusion,
        startedAt: j.started_at,
        completedAt: j.completed_at,
      }),
    ),
    deployStep: step ? { conclusion: step.conclusion, startedAt: step.started_at } : null,
    deployed: [...log.matchAll(/Z deploy(?:ed|ing) (.+) at [0-9a-f]{7}\s*$/gm)].map((m) => m[1]),
  };
}
