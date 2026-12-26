// Every claim is checked against each recorded round: real pushes, read back from GitHub's API.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deployOrder, fate } from '../src/fate.ts';
import { load } from '../src/report.ts';

const recordings = load();
const rounds = (name: string) => {
  const found = recordings.filter((r) => r.case === name);
  assert.ok(found.length > 0, `no recordings of ${name}`);
  return found;
};
const fates = (name: string) => rounds(name).map((r) => r.pushes.map(fate));
const shipped = (name: string) =>
  rounds(name).map((r) =>
    r.pushes
      .filter((p) => fate(p) === 'deployed')
      .flatMap((p) => p.run?.deployed.flatMap((d) => d.split(' ')) ?? []),
  );
const ALL = ['api', 'billing', 'emails', 'web', 'worker'];
const WAITING = 'cancelled while waiting';

for (const name of ['default', 'cancel-false', 'conditional-release']) {
  test(`${name}: five quick pushes, two deploys; the three in between never got a runner`, () => {
    for (const f of fates(name)) {
      assert.deepEqual(f, ['deployed', WAITING, WAITING, WAITING, 'deployed']);
    }
  });
}

for (const name of ['cancel-true', 'conditional-feature']) {
  test(`${name}: the running deploy is cut off and only the last push deploys`, () => {
    for (const f of fates(name)) {
      assert.equal(f[0], 'cancelled while running');
      assert.deepEqual(
        f.map((x) => x === 'deployed'),
        [false, false, false, false, true],
      );
    }
  });
}

test('queue-max: all five deploy, in push order', () => {
  for (const r of rounds('queue-max')) assert.deepEqual(deployOrder(r), [1, 2, 3, 4, 5]);
});

test('queue-max-cancel-true: GitHub refuses the workflow, so no push deploys', () => {
  for (const f of fates('queue-max-cancel-true')) {
    assert.deepEqual(new Set(f), new Set(['invalid workflow']));
  }
});

for (const name of ['job-level', 'job-level-queue-max']) {
  test(`${name}: the older commit with slow tests deploys after the newer one`, () => {
    for (const r of rounds(name)) assert.deepEqual(deployOrder(r), [1, 3, 2]);
  });
}

test('workflow-level-queue-max: the slow commit holds its place in line', () => {
  for (const r of rounds('workflow-level-queue-max')) assert.deepEqual(deployOrder(r), [1, 2, 3]);
});

test('changed: three services never deploy, though their commits are on the branch', () => {
  for (const s of shipped('changed')) assert.deepEqual(s, ['api', 'emails']);
});

test('changed-queue-max: every service deploys, one run each', () => {
  for (const s of shipped('changed-queue-max')) {
    assert.deepEqual(s, ['api', 'web', 'worker', 'billing', 'emails']);
  }
});

test('changed-since-success: two runs, and the second ships what the cancelled ones would have', () => {
  for (const s of shipped('changed-since-success')) {
    assert.deepEqual(s, ['api', 'billing', 'emails', 'web', 'worker']);
  }
});

for (const n of [1, 2, 3]) {
  test(`agent-plain-${n}: the last push deploys`, () => {
    for (const f of fates(`agent-plain-${n}`)) assert.equal(f.at(-1), 'deployed');
  });
  test(`agent-services-${n}: every changed service deploys despite cancelled runs`, () => {
    for (const f of fates(`agent-services-${n}`)) assert.ok(f.includes(WAITING));
    for (const s of shipped(`agent-services-${n}`)) {
      assert.deepEqual([...new Set(s)].sort(), ALL);
    }
  });
}
