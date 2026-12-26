// Each case is a workflow in .github/workflows with the same name, listening on `<name>/**` branches.
export type Commit = { message: string; service?: string };

const five: Commit[] = [1, 2, 3, 4, 5].map((n) => ({ message: `commit ${n}` }));
const slowSecond: Commit[] = [
  { message: 'commit 1' },
  { message: 'commit 2 (slow tests)' },
  { message: 'commit 3' },
];
const oneServiceEach: Commit[] = ['api', 'web', 'worker', 'billing', 'emails'].map(
  (service, i) => ({ message: `commit ${i + 1}: ${service}`, service }),
);

export const CASES: Record<
  string,
  { commits: Commit[]; branch?: string; workflow?: string; invalid?: boolean }
> = {
  default: { commits: five },
  'cancel-false': { commits: five },
  'cancel-true': { commits: five },
  'conditional-feature': { commits: five, branch: 'conditional/feature', workflow: 'conditional' },
  'conditional-release': { commits: five, branch: 'conditional/release', workflow: 'conditional' },
  'queue-max': { commits: five },
  'queue-max-cancel-true': { commits: five, invalid: true },
  'job-level': { commits: slowSecond },
  'job-level-queue-max': { commits: slowSecond },
  'workflow-level-queue-max': { commits: slowSecond },
  changed: { commits: oneServiceEach },
  'changed-queue-max': { commits: oneServiceEach },
  'changed-since-success': { commits: oneServiceEach },
  // What Claude Code wrote (agents/), with main swapped for the test branch.
  'agent-plain-1': { commits: five },
  'agent-plain-2': { commits: five },
  'agent-plain-3': { commits: five },
  'agent-services-1': { commits: oneServiceEach },
  'agent-services-2': { commits: oneServiceEach },
  'agent-services-3': { commits: oneServiceEach },
};
