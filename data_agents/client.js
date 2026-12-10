import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));

export class DataAgentError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'DataAgentError';
    this.code = code;
  }
}

const unavailable = () => new DataAgentError('DATA_UNAVAILABLE', 'Il modulo dati Python non è pronto. Verifica pandas e matplotlib nell’ambiente .venv.');

export function createDataAgent() {
  const python = process.env.NESSO_PYTHON || join(root, '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
  let child;
  let nextId = 0;

  function startWorker() {
    if (child) return child;
    const worker = spawn(python, ['-X', 'utf8', '-m', 'data_agents.worker', '--serve'], {
      cwd: root, stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...process.env, MPLCONFIGDIR: join(root, '.matplotlib-cache') },
    });
    const pending = new Map();
    child = { worker, pending };
    let stderr = '';
    worker.stderr.on('data', (chunk) => { stderr = (stderr + chunk).slice(-2000); });
    createInterface({ input: worker.stdout }).on('line', (line) => {
      try {
        const { id, result, error } = JSON.parse(line);
        const job = pending.get(id);
        if (!job) return;
        pending.delete(id);
        clearTimeout(job.timer);
        if (error || typeof result?.chart !== 'string' || !result.chart.startsWith('data:image/png;base64,')) {
          job.reject(new DataAgentError('DATA_INVALID', 'Il modulo dati ha restituito una risposta non valida.'));
        } else {
          job.resolve(result);
        }
      } catch {
        worker.kill();
      }
    });
    worker.stdin.on('error', () => worker.kill());
    worker.on('error', () => worker.kill());
    worker.on('close', (code) => {
      if (stderr) console.error(`Nesso dati: Python ${code}: ${stderr.slice(-350)}`);
      if (child?.worker === worker) child = undefined;
      for (const job of pending.values()) {
        clearTimeout(job.timer);
        job.reject(unavailable());
      }
      pending.clear();
    });
    return child;
  }

  function analyzeTickets({ metric, dimension }) {
    return new Promise((resolve, reject) => {
      const { worker, pending } = startWorker();
      const id = ++nextId;
      const timer = setTimeout(() => worker.kill(), 30000);
      pending.set(id, { resolve, reject, timer });
      worker.stdin.write(`${JSON.stringify({ id, metric, dimension })}\n`, (error) => {
        if (error) worker.kill();
      });
    });
  }

  function close() {
    child?.worker.stdin.end();
  }

  return { analyzeTickets, close };
}
