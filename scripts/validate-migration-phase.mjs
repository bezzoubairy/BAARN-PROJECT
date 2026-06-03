#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const projectRoot = resolve(__dirname, '..');
const artifactsDir = join(projectRoot, 'migration-artifacts');

function parseArguments(argv) {
  const parsed = {
    smoke: false,
    port: 3200,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === '--smoke') {
      parsed.smoke = true;
      continue;
    }

    if (arg === '--port' && argv[index + 1]) {
      parsed.port = Number(argv[index + 1]);
      index += 1;
      continue;
    }

    if (arg.startsWith('--port=')) {
      parsed.port = Number(arg.split('=')[1]);
    }
  }

  if (!Number.isInteger(parsed.port) || parsed.port <= 0) {
    throw new Error('Invalid --port value. Use `--port 3200` or `--port=3200`.');
  }

  return parsed;
}

const options = parseArguments(process.argv.slice(2));
const baseUrl = process.env.MIGRATION_SMOKE_BASE_URL || `http://localhost:${options.port}`;

mkdirSync(artifactsDir, { recursive: true });

const startedAt = new Date();
const results = [];

function log(message = '') {
  process.stdout.write(`${message}\n`);
}

function runCommand(label, command, args, spawnOptions = {}) {
  return new Promise((resolveRun) => {
    const started = Date.now();
    log(`\n=== ${label} ===`);
    log(`$ ${[command, ...args].join(' ')}`);

    const child = spawn(command, args, {
      cwd: projectRoot,
      env: process.env,
      shell: process.platform === 'win32',
      stdio: ['ignore', 'pipe', 'pipe'],
      ...spawnOptions,
    });

    let output = '';

    child.stdout.on('data', (chunk) => {
      const text = chunk.toString();
      output += text;
      process.stdout.write(text);
    });

    child.stderr.on('data', (chunk) => {
      const text = chunk.toString();
      output += text;
      process.stderr.write(text);
    });

    child.on('error', (error) => {
      output += `${error.stack || error.message}\n`;
    });

    child.on('close', (code) => {
      const durationMs = Date.now() - started;
      const exitCode = code ?? 1;
      const result = {
        label,
        command: [command, ...args].join(' '),
        exitCode,
        durationMs,
        passed: exitCode === 0,
      };

      results.push(result);
      writeFileSync(
        join(artifactsDir, `${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.log`),
        output,
        'utf8',
      );

      log(`=== ${label} finished with exit code ${exitCode} in ${Math.round(durationMs / 1000)}s ===`);
      resolveRun(result);
    });
  });
}

async function isServerReachable(url) {
  try {
    const response = await fetch(url, { method: 'GET', signal: AbortSignal.timeout(5000) });
    return response.status < 500;
  } catch {
    return false;
  }
}

async function waitForServer(url, timeoutMs = 60_000) {
  const started = Date.now();
  let lastError = '';

  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(url, { method: 'GET', signal: AbortSignal.timeout(5000) });
      if (response.status < 500) {
        return;
      }
      lastError = `HTTP ${response.status}`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }

    await new Promise((resolveDelay) => setTimeout(resolveDelay, 1000));
  }

  throw new Error(`Server did not become ready at ${url}. Last error: ${lastError}`);
}

function terminateProcessTree(child) {
  return new Promise((resolveStop) => {
    if (!child || child.exitCode !== null || child.signalCode !== null) {
      resolveStop();
      return;
    }

    let resolved = false;
    const resolveOnce = () => {
      if (!resolved) {
        resolved = true;
        resolveStop();
      }
    };

    const forceKillTimer = setTimeout(() => {
      if (process.platform === 'win32') {
        spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' }).once('close', resolveOnce);
        setTimeout(resolveOnce, 3000).unref?.();
      } else if (child.pid) {
        try {
          process.kill(-child.pid, 'SIGKILL');
        } catch {
          child.kill('SIGKILL');
        }
        resolveOnce();
      } else {
        child.kill('SIGKILL');
        resolveOnce();
      }
    }, 5000);

    child.once('exit', () => {
      clearTimeout(forceKillTimer);
      resolveOnce();
    });

    if (process.platform === 'win32') {
      spawn('taskkill', ['/pid', String(child.pid), '/T'], { stdio: 'ignore' }).once('close', () => {
        clearTimeout(forceKillTimer);
        resolveOnce();
      });
    } else if (child.pid) {
      try {
        process.kill(-child.pid, 'SIGTERM');
      } catch {
        child.kill('SIGTERM');
      }
    } else {
      child.kill('SIGTERM');
    }
  });
}

async function runSmokeCommand() {
  return runCommand('HTTP Smoke', process.execPath, ['scripts/migration-http-smoke.mjs'], {
    env: {
      ...process.env,
      MIGRATION_SMOKE_BASE_URL: baseUrl,
    },
  });
}

async function runSmokeWithTemporaryServer() {
  log(`\n=== HTTP smoke server ===`);

  if (await isServerReachable(`${baseUrl}/`)) {
    log(`Using already running server at ${baseUrl}`);
    return runSmokeCommand();
  }

  log(`Starting production server on ${baseUrl}`);

  const nextCli = join(projectRoot, 'node_modules', 'next', 'dist', 'bin', 'next');
  const server = spawn(process.execPath, [nextCli, 'start', '-p', String(options.port)], {
    cwd: projectRoot,
    env: process.env,
    detached: process.platform !== 'win32',
    shell: false,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let serverOutput = '';

  server.stdout.on('data', (chunk) => {
    const text = chunk.toString();
    serverOutput += text;
    process.stdout.write(text);
  });

  server.stderr.on('data', (chunk) => {
    const text = chunk.toString();
    serverOutput += text;
    process.stderr.write(text);
  });

  try {
    await waitForServer(`${baseUrl}/`);
    return await runSmokeCommand();
  } finally {
    await terminateProcessTree(server);
    writeFileSync(join(artifactsDir, 'http-smoke-server.log'), serverOutput, 'utf8');
  }
}

async function main() {
  log('Baarn2 migration validation gate');
  log(`Project root: ${projectRoot}`);
  log(`Started: ${startedAt.toISOString()}`);

  await runCommand('TypeScript', 'npx', ['tsc', '--noEmit']);
  await runCommand('ESLint', 'npm', ['run', 'lint']);
  await runCommand('Production Build', 'npm', ['run', 'build']);

  if (options.smoke) {
    await runSmokeWithTemporaryServer();
  } else {
    log('\nHTTP smoke checks were skipped. Run `npm run validate:migration -- --smoke` to include them.');
  }

  const failed = results.filter((result) => !result.passed);
  const finishedAt = new Date();
  const summary = {
    startedAt: startedAt.toISOString(),
    finishedAt: finishedAt.toISOString(),
    durationMs: finishedAt.getTime() - startedAt.getTime(),
    smokeIncluded: options.smoke,
    smokeBaseUrl: baseUrl,
    results,
    passed: failed.length === 0,
  };

  writeFileSync(join(artifactsDir, 'migration-validation-summary.json'), `${JSON.stringify(summary, null, 2)}\n`, 'utf8');

  log('\n=== Migration validation summary ===');
  for (const result of results) {
    log(`${result.passed ? 'PASS' : 'FAIL'} ${result.label} (${result.command})`);
  }

  if (failed.length > 0) {
    log('\nMigration validation failed. Do not continue to the next migration phase until these failures are fixed.');
    process.exit(1);
  }

  log('\nMigration validation passed. This phase is safe to review and commit.');
}

main().catch((error) => {
  log('\nUnexpected validation error:');
  log(error instanceof Error ? error.stack || error.message : String(error));
  process.exit(1);
});
