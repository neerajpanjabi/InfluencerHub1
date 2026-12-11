#!/usr/bin/env node
/**
 * One command to run COLLABO locally:   pnpm start:local
 *
 * Checks the usual problems first and says how to fix each one in plain words:
 *   1. config files exist (otherwise: run pnpm setup:local once)
 *   2. Docker Desktop is running and the database/Redis containers are up (starts them)
 *   3. the database is reachable on the port in apps/api/.env
 *   4. ports 3000 and 4000 are free (an old window may still be running the app)
 * Then applies pending database updates, rebuilds the shared packages and starts the
 * API and website together in this window. Press Ctrl+C to stop both.
 * Cross-platform (Windows/macOS/Linux).
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createConnection } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const win = process.platform === 'win32';
const ok = (m) => console.log(`  ✔ ${m}`);
const step = (m) => console.log(`\n▶ ${m}`);
function fail(problem, fix) {
  console.error(`\n✖ ${problem}\n\n  How to fix: ${fix}\n`);
  process.exit(1);
}
const run = (cmd, args, opts = {}) => spawnSync(cmd, args, { cwd: root, stdio: opts.quiet ? 'pipe' : 'inherit', shell: win, encoding: 'utf8', ...opts });
const portOpen = (port, host = '127.0.0.1') =>
  new Promise((res) => {
    const s = createConnection({ port, host });
    s.setTimeout(1500);
    s.once('connect', () => (s.destroy(), res(true)));
    s.once('timeout', () => (s.destroy(), res(false)));
    s.once('error', () => res(false));
  });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

step('Checking configuration');
for (const f of ['apps/api/.env', 'packages/database/.env']) {
  if (!existsSync(join(root, f))) fail(`${f} is missing.`, 'run  pnpm setup:local  once (from this folder), then run  pnpm start:local  again.');
}
const apiEnv = readFileSync(join(root, 'apps/api/.env'), 'utf8');
const dbUrl = /^DATABASE_URL="?([^"\r\n]+)"?/m.exec(apiEnv)?.[1] ?? '';
const dbPort = Number(/@[^:/]+:(\d+)\//.exec(dbUrl)?.[1] ?? 5432);
const dbHost = /@([^:/]+)[:/]/.exec(dbUrl)?.[1] ?? 'localhost';
ok(`settings found (database on ${dbHost}:${dbPort})`);

step('Checking ports 3000 (website) and 4000 (API)');
for (const [port, what] of [[3000, 'website'], [4000, 'API']]) {
  if (await portOpen(port)) {
    fail(
      `Port ${port} is already in use, so the ${what} cannot start. Usually COLLABO is still running in another window.`,
      win
        ? `close the other PowerShell windows running pnpm dev:api / dev:web (or press Ctrl+C in them). If you can't find it, run  netstat -ano | findstr :${port}  and end that process number with  taskkill /PID <number> /F`
        : `stop the other process using port ${port} (lsof -i :${port}).`,
    );
  }
}
ok('ports are free');

step('Starting the database (Docker)');
const localHost = ['localhost', '127.0.0.1'].includes(dbHost);
if (localHost && !(await portOpen(dbPort))) {
  const info = run('docker', ['info'], { quiet: true });
  if (info.error || info.status !== 0) {
    fail(
      'Docker is not running (or not installed), so the database cannot start.',
      'open Docker Desktop from the Start menu, wait until it says "Engine running", then run  pnpm start:local  again.',
    );
  }
  const up = run('docker', ['compose', 'up', '-d', 'postgres', 'redis']);
  if (up.status !== 0) fail('Docker could not start the database containers (see the message above).', 'restart Docker Desktop and try again. If it mentions a port, another program is using it: paste the message to Claude.');
  process.stdout.write('  waiting for the database');
  for (let i = 0; i < 60 && !(await portOpen(dbPort)); i++) {
    process.stdout.write('.');
    await sleep(1000);
  }
  console.log('');
}
if (!(await portOpen(dbPort, localHost ? '127.0.0.1' : dbHost))) {
  fail(
    `The database is not answering on port ${dbPort}.`,
    `check docker-compose.yml publishes the same port as apps/api/.env (${dbPort}). In Docker Desktop, open Containers and check "postgres" is running; if it keeps stopping, paste its log to Claude.`,
  );
}
ok(`database is up on port ${dbPort}`);
if (localHost && !(await portOpen(6379))) console.log('  ! Redis is not running: the app still works, background jobs wait until it is.');

step('Applying database updates and building shared code');
for (const [args, what] of [
  [['db:generate'], 'preparing the database client'],
  [['db:migrate'], 'applying database updates'],
  [['--filter', '@influencehub/shared', 'build'], 'building shared code'],
  [['--filter', '@influencehub/database', 'build'], 'building database code'],
]) {
  const r = run('pnpm', args, { quiet: true });
  if (r.status !== 0) {
    console.error((r.stdout ?? '') + (r.stderr ?? ''));
    fail(`Something went wrong while ${what} (details above).`, 'copy everything above this line and paste it to Claude.');
  }
  ok(what);
}

step('Starting COLLABO (API on :4000, website on :3000). Press Ctrl+C to stop.');
const children = [
  ['api', ['dev:api'], '\x1b[36m'],
  ['web', ['dev:web'], '\x1b[35m'],
].map(([name, args, color]) => {
  const c = spawn('pnpm', args, { cwd: root, shell: win, env: { ...process.env, FORCE_COLOR: '1' } });
  const pipe = (stream, out) =>
    stream.on('data', (d) =>
      String(d)
        .split(/\r?\n/)
        .filter(Boolean)
        .forEach((l) => out.write(`${color}[${name}]\x1b[0m ${l}\n`)),
    );
  pipe(c.stdout, process.stdout);
  pipe(c.stderr, process.stderr);
  c.on('exit', (code) => {
    if (code && !stopping) console.error(`\n✖ The ${name} stopped unexpectedly (exit ${code}). Copy the [${name}] lines above and paste them to Claude.`);
  });
  return c;
});
let stopping = false;
const stop = () => {
  stopping = true;
  for (const c of children) {
    if (win) spawnSync('taskkill', ['/pid', String(c.pid), '/T', '/F'], { stdio: 'ignore' });
    else c.kill('SIGINT');
  }
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);

for (let i = 0; i < 180; i++) {
  await sleep(2000);
  if ((await portOpen(4000)) && (await portOpen(3000))) {
    console.log('\n✔ COLLABO is running.');
    console.log('    Website:  http://localhost:3000');
    console.log('    Admin:    http://localhost:3000/en/admin/login');
    console.log('    Press Ctrl+C in this window to stop.\n');
    break;
  }
}
