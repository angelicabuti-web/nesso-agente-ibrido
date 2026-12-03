import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { join } from 'node:path';
import { root, python } from './config.js';
import { AppError } from './errors.js';

const script = join(root, 'scripts', 'analizza_ticket.py');
const unavailable = () => new AppError('DATA_UNAVAILABLE', 'Il modulo dati Python non è pronto. Verifica pandas e matplotlib nell’ambiente .venv.', 503);
const pending = new Map();
let child;
let nextId = 0;

function startWorker() {
  if (child) return child;
  const worker = spawn(python, [script, '--serve'], {
    cwd: root, stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...process.env, MPLCONFIGDIR: join(root, '.matplotlib-cache') },
  });
  child = worker;
  let stderr = '';
  worker.stderr.on('data', (chunk) => { stderr = (stderr + chunk).slice(-2000); });
  createInterface({ input: worker.stdout }).on('line', (line) => {
    try {
      const { id, result, error } = JSON.parse(line);
      const job = pending.get(id);
      if (!job) return;
      pending.delete(id);
      clearTimeout(job.timer);
      if (error || !result?.chart?.startsWith('data:image/png;base64,')) job.reject(new AppError('DATA_INVALID', 'Il modulo dati ha restituito una risposta non valida.', 503));
      else job.resolve(result);
    } catch { worker.kill(); }
  });
  worker.on('error', () => worker.kill());
  worker.on('close', (code) => {
    if (stderr) console.error(`Nesso dati: Python ${code}: ${stderr.slice(-350)}`);
    if (child === worker) child = undefined;
    for (const [id, job] of pending) {
      clearTimeout(job.timer);
      job.reject(unavailable());
      pending.delete(id);
    }
  });
  return worker;
}

export function analyzeTickets({ metric, dimension }) {
  return new Promise((resolve, reject) => {
    const worker = startWorker();
    const id = ++nextId;
    const timer = setTimeout(() => worker.kill(), 30000);
    pending.set(id, { resolve, reject, timer });
    worker.stdin.write(`${JSON.stringify({ id, metric, dimension })}\n`, (error) => {
      if (error) worker.kill();
    });
  });
}
