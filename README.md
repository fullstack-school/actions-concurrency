# actions-concurrency

[![ci](https://github.com/fullstack-school/actions-concurrency/actions/workflows/ci.yml/badge.svg)](https://github.com/fullstack-school/actions-concurrency/actions/workflows/ci.yml) [![Node 24.7+](https://img.shields.io/badge/node-24.7%2B-2f6f4f)](https://nodejs.org) [![Article](https://img.shields.io/badge/article-fullstack.school-2f6f4f)](https://fullstack.school/github-actions-concurrency/) [![Open in Codespaces](https://img.shields.io/badge/open_in-Codespaces-24292f?logo=github&logoColor=white)](https://codespaces.new/fullstack-school/actions-concurrency)

A deploy workflow per GitHub Actions `concurrency` setting, pushed to GitHub five times in 20 seconds, with what happened to each push read back from the API.

<!-- run compare -->
```console
$ node src/report.ts default cancel-true queue-max job-level
workflow     round push 1  push 2  push 3  push 4  push 5  order
default      1     ran     never   never   never   ran     1 5
default      2     ran     never   never   never   ran     1 5
default      3     ran     never   never   never   ran     1 5
cancel-true  1     cut off never   never   never   ran     5
cancel-true  2     cut off cut off cut off cut off ran     5
cancel-true  3     cut off never   never   cut off ran     5
queue-max    1     ran     ran     ran     ran     ran     1 2 3 4 5
queue-max    2     ran     ran     ran     ran     ran     1 2 3 4 5
queue-max    3     ran     ran     ran     ran     ran     1 2 3 4 5
job-level    1     ran     ran     ran                     1 3 2
job-level    2     ran     ran     ran                     1 3 2
job-level    3     ran     ran     ran                     1 3 2
```

## What it shows

- With the default group, or `cancel-in-progress: false`, 2 of 5 pushes deploy. The three in between are cancelled in line and never get a runner.
- With `queue: max` all 5 deploy, in push order, and the last one waits for the four before it.
- A deploy that ships only what its own push changed loses 3 of 5 services under the default. Diffing from the last successful run ships all five in two runs.

The article: [GitHub Actions concurrency cancels the deploy waiting in line](https://fullstack.school/github-actions-concurrency/).

## Run it

The recordings are in the repo, so the report and the tests need no token and no network:

```bash
git clone https://github.com/fullstack-school/actions-concurrency.git && cd actions-concurrency
npm install
npm test
```

To make the pushes yourself, create your own copy with "Use this template", clone it, and run one case. It needs push
access and a token that can read Actions:

```bash
GITHUB_TOKEN=$(gh auth token) npm run push -- default
```

## Use it in your project

If each run deploys only what its own push changed, let every run wait its turn:

<!-- include: .github/workflows/queue-max.yml#concurrency -->
```yaml
concurrency:
  group: deploy-${{ github.ref }}
  queue: max
```

Or keep the default and deploy everything since the last run that succeeded, so a cancelled run's changes go out with
the next one. It needs `actions: read` and `fetch-depth: 0`:

<!-- include: .github/workflows/changed-since-success.yml#changed -->
```yaml
- name: Deploy everything changed since the last successful deploy
  env:
    GH_TOKEN: ${{ github.token }}
    BEFORE: ${{ github.event.before }}
  run: |
    last=$(gh run list --workflow "$GITHUB_WORKFLOW" --branch "$GITHUB_REF_NAME" \
      --status success --limit 1 --json headSha --jq ".[].headSha")
    git diff --name-only "${last:-$BEFORE}" "$GITHUB_SHA" -- services/ |
      cut -d/ -f2 | sort -u | xargs -r scripts/deploy.sh
```

## How it works

| File | What it does |
|---|---|
| `.github/workflows/` | One workflow per case, each listening on its own `<case>/**` branches |
| `invalid/queue-max-cancel-true.yml` | The pair GitHub refuses, kept out of `.github/workflows` because an invalid file adds a failed run to every push |
| `agents/` | The prompts and the six workflows Claude Code wrote, unedited |
| `src/push.ts` | Makes a case's pushes 5 seconds apart, waits for the runs, records them |
| `src/fate.ts` | Decides from a run and its jobs whether the push deployed, never ran or was cut off |
| `src/report.ts` | The table above; with no arguments, every case |
| `recordings/` | Every run as the API returned it, with its link |

## What the tests prove

- `default`, `cancel-false` and `conditional` on a release branch: pushes 1 and 5 deploy, 2 to 4 never start.
- `cancel-true`: the deploy that was running is cut off, and only push 5 finishes.
- `queue-max`: five deploys in push order. With `cancel-in-progress: true` beside it, GitHub refuses the file.
- `job-level`: the older commit with slow tests deploys last. The same lines at the workflow level keep push order.
- `changed`: `web`, `worker` and `billing` never ship, and both fixes ship them.
- `agent-*`: the last push deploys, and the three changed-services workflows ship every service.

## Limits

- The deploy is a script that prints a line and sleeps 30 seconds. Nothing ships anywhere.
- Three rounds per setting, on one day, on GitHub-hosted `ubuntu-24.04` runners. GitHub's docs don't guarantee the order.
- The agent workflows ran one round each, with `main` and the group name swapped for a test branch's.

MIT licence. Questions and corrections: [open an issue](https://github.com/fullstack-school/actions-concurrency/issues).
