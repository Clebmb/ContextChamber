import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const run = promisify(execFile);

interface GitResult {
  ok: boolean;
  out: string;
}

/** Run git in the served folder, and never throw: the panel prints what it said. */
async function git(cwd: string, args: string[]): Promise<GitResult> {
  try {
    const { stdout, stderr } = await run('git', args, { cwd, timeout: 90_000, windowsHide: true });
    return { ok: true, out: `${stdout}${stderr}`.trim() };
  } catch (error) {
    const one = error as { stdout?: string; stderr?: string; message?: string };
    return { ok: false, out: `${one.stdout ?? ''}${one.stderr ?? ''}`.trim() || one.message || 'git failed' };
  }
}

const lines = (text: string): string[] =>
  text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .slice(-6);

/** Loopback only: this endpoint pulls a repository, so only this machine may ask. */
function isLoopback(host: string | undefined, origin: string | undefined): boolean {
  const loop = (value: string): boolean => /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(value);
  if (host && !loop(host)) return false;
  if (origin) {
    try {
      return loop(new URL(origin).host);
    } catch {
      return false;
    }
  }
  return true;
}

/**
 * The install half of the updater.
 *
 * A browser cannot rewrite the folder it was served from, so the app asks this
 * endpoint, and this endpoint does exactly one thing: a fast-forward pull in the
 * directory the dev server is already serving, and only when that directory is a
 * checkout of ContextChamber with no local changes. No server restarts, no
 * installs, nothing outside the project — the panel reports the rest.
 */
function updater(): Plugin {
  let root = process.cwd();
  return {
    name: 'contextchamber-updater',
    apply: 'serve',
    configResolved(config) {
      root = config.root;
    },
    configureServer(server) {
      // The read half: how far this checkout is from the branch it tracks, in
      // commits. A repository moves without anyone cutting a release, and the
      // panel should be able to say so.
      server.middlewares.use('/__update/status', (req, res) => {
        const send = (status: number, body: unknown): void => {
          res.statusCode = status;
          res.setHeader('content-type', 'application/json');
          res.setHeader('cache-control', 'no-store');
          res.end(JSON.stringify(body));
        };

        if (req.method !== 'GET') return send(405, { kind: 'none' });
        if (req.headers['x-contextchamber'] !== 'update') return send(400, { kind: 'none' });
        if (!isLoopback(req.headers.host, req.headers.origin as string | undefined)) {
          return send(403, { kind: 'none' });
        }

        void (async () => {
          const inside = await git(root, ['rev-parse', '--is-inside-work-tree']);
          if (!inside.ok || inside.out.trim() !== 'true') return send(200, { kind: 'none' });

          const remotes = await git(root, ['remote', '-v']);
          if (!remotes.ok || !/contextchamber/i.test(remotes.out)) return send(200, { kind: 'none' });

          const branch = await git(root, ['rev-parse', '--abbrev-ref', 'HEAD']);
          const upstream = await git(root, ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}']);
          if (!upstream.ok) return send(200, { kind: 'none' });

          // Fetch first: "behind" means behind what exists now, not what was
          // true when this checkout was last touched.
          const fetched = await git(root, ['fetch', '--prune']);
          if (!fetched.ok) {
            return send(200, { kind: 'none', reason: 'FETCH FAILED', log: lines(fetched.out) });
          }

          const behind = await git(root, ['rev-list', '--count', 'HEAD..@{u}']);
          const ahead = await git(root, ['rev-list', '--count', '@{u}..HEAD']);
          const dirty = await git(root, ['status', '--porcelain']);
          return send(200, {
            kind: 'ok',
            branch: branch.out.trim() || 'main',
            upstream: upstream.out.trim(),
            behind: Number.parseInt(behind.out.trim(), 10) || 0,
            ahead: Number.parseInt(ahead.out.trim(), 10) || 0,
            dirty: dirty.ok ? dirty.out.length > 0 : true,
          });
        })().catch(() => send(200, { kind: 'none' }));
      });

      server.middlewares.use('/__update/apply', (req, res) => {
        const send = (status: number, body: unknown): void => {
          res.statusCode = status;
          res.setHeader('content-type', 'application/json');
          res.setHeader('cache-control', 'no-store');
          res.end(JSON.stringify(body));
        };

        if (req.method !== 'POST') return send(405, { kind: 'failed', message: 'POST ONLY', log: [] });
        if (req.headers['x-contextchamber'] !== 'update') {
          return send(400, { kind: 'failed', message: 'MISSING UPDATE HEADER', log: [] });
        }
        if (!isLoopback(req.headers.host, req.headers.origin as string | undefined)) {
          return send(403, { kind: 'blocked', message: 'LOOPBACK ONLY', log: [] });
        }


        void (async () => {
          const inside = await git(root, ['rev-parse', '--is-inside-work-tree']);
          if (!inside.ok || inside.out.trim() !== 'true') {
            return send(200, {
              kind: 'blocked',
              message: 'NOT A GIT CHECKOUT · UPDATE FROM THE REPOSITORY',
              log: lines(inside.out),
            });
          }

          const remotes = await git(root, ['remote', '-v']);
          if (!remotes.ok || !/contextchamber/i.test(remotes.out)) {
            return send(200, {
              kind: 'blocked',
              message: 'NO CONTEXTCHAMBER REMOTE IN THIS FOLDER',
              log: lines(remotes.out),
            });
          }

          const dirty = await git(root, ['status', '--porcelain']);
          if (!dirty.ok) return send(200, { kind: 'failed', message: 'GIT STATUS FAILED', log: lines(dirty.out) });
          if (dirty.out.length > 0) {
            return send(200, {
              kind: 'blocked',
              message: 'LOCAL CHANGES · COMMIT OR STASH FIRST',
              log: lines(dirty.out),
            });
          }

          const before = await git(root, ['rev-parse', 'HEAD']);
          const fetch = await git(root, ['fetch', '--all', '--prune']);
          if (!fetch.ok) {
            return send(200, { kind: 'failed', message: 'FETCH FAILED · CHECK THE NETWORK', log: lines(fetch.out) });
          }

          const pull = await git(root, ['pull', '--ff-only']);
          if (!pull.ok) {
            return send(200, {
              kind: 'failed',
              message: 'NOT A FAST-FORWARD · PULL IT YOURSELF',
              log: lines(pull.out),
            });
          }

          const after = await git(root, ['rev-parse', 'HEAD']);
          if (before.ok && after.ok && before.out.trim() === after.out.trim()) {
            return send(200, { kind: 'done', message: 'ALREADY UP TO DATE', log: lines(pull.out) });
          }

          const changed = await git(root, ['diff', '--name-only', `${before.out.trim()}..${after.out.trim()}`]);
          const names = changed.ok ? changed.out.split(/\r?\n/).filter((name) => name.length > 0) : [];
          // A lockfile is a dependency change. package.json is only one when a
          // dependency section itself moved: bumping the version string is not
          // a reason to tell somebody to install.
          const lock = names.some((name) => /(bun\.lockb?|package-lock\.json|yarn\.lock|pnpm-lock\.yaml)$/.test(name));
          let deps = lock;
          if (!deps && names.includes('package.json')) {
            const fields = await git(root, ['diff', `${before.out.trim()}..${after.out.trim()}`, '--', 'package.json']);
            deps = fields.ok && /^[-+]\s*"(?:dev|peer|optional)?[Dd]ependencies"/m.test(fields.out);
          }
          return send(200, {
            kind: 'done',
            message: deps
              ? 'UPDATED + DEPENDENCIES · INSTALL, THEN RESTART THE DEV SERVER'
              : 'UPDATED · RESTART THE DEV SERVER TO LOAD IT',
            log: lines(changed.out),
          });
        })().catch((error: unknown) => {
          send(500, {
            kind: 'failed',
            message: 'UPDATE FAILED',
            log: [error instanceof Error ? error.message : String(error)],
          });
        });
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), updater()],
  // The preview lives on this machine; never bind every interface.
  server: { host: '127.0.0.1' },
});
