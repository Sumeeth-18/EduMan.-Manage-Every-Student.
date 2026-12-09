import { existsSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import path from 'node:path';

const rawArgs = process.argv.slice(2);
let port = '3000';
let hostname = '';

for (let i = 0; i < rawArgs.length; i += 1) {
  const arg = rawArgs[i];
  if ((arg === '--port' || arg === '-p') && rawArgs[i + 1]) {
    port = rawArgs[i + 1];
    i += 1;
  } else if (arg.startsWith('--port=')) {
    port = arg.slice('--port='.length);
  } else if ((arg === '--host' || arg === '-H' || arg === '--hostname') && rawArgs[i + 1]) {
    hostname = rawArgs[i + 1];
    i += 1;
  } else if (arg.startsWith('--host=')) {
    hostname = arg.slice('--host='.length);
  } else if (arg.startsWith('--hostname=')) {
    hostname = arg.slice('--hostname='.length);
  }
}

const nextDir = path.join(process.cwd(), '.next');
if (existsSync(path.join(nextDir, 'BUILD_ID'))) {
  rmSync(nextDir, { recursive: true, force: true });
}

const require = createRequire(import.meta.url);
const nextBin = require.resolve('next/dist/bin/next');
const nextArgs = [nextBin, 'dev', '-p', port];
if (hostname) {
  nextArgs.push('-H', hostname);
}

const child = spawn(process.execPath, nextArgs, {
  stdio: 'inherit',
  env: {
    ...process.env,
    PORT: port,
  },
});

const forwardSignal = (signal) => {
  if (!child.killed) {
    child.kill(signal);
  }
};

process.on('SIGINT', () => forwardSignal('SIGINT'));
process.on('SIGTERM', () => forwardSignal('SIGTERM'));

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 0);
});
