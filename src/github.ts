import { execFileSync } from 'node:child_process';

export type Json = Record<string, unknown>;

export const remote = () =>
  execFileSync('git', ['remote', 'get-url', 'origin'], { encoding: 'utf8' }).trim();

/** owner/name of the repo you cloned, from its origin. */
export const slug = () =>
  remote()
    .replace(/^.*github\.com[/:]/, '')
    .replace(/\.git$/, '');

/** One GitHub REST call. GITHUB_TOKEN needs read access to the repo's Actions. */
export async function api(path: string): Promise<Response> {
  const token = process.env.GITHUB_TOKEN;
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`https://api.github.com/repos/${slug()}/${path}`, {
      headers: {
        accept: 'application/vnd.github+json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
    });
    if (res.ok) return res;
    if (attempt === 4 || res.status < 500) throw new Error(`${path}: HTTP ${res.status}`);
    await new Promise((r) => setTimeout(r, 2000 * attempt));
  }
}
