import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const JOB_TIMEOUT_MS = 30000;

export const pythonCommand = () => process.env.NESSO_PYTHON || join(root, '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');

export class DataAgentError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'DataAgentError';
    this.code = code;
  }
}

const unavailable = () => new DataAgentError('DATA_UNAVAILABLE', 'Il modulo dati Python non è pronto. Verifica pandas, duckdb e matplotlib nell’ambiente .venv.');
const invalid = () => new DataAgentError('DATA_INVALID', 'Il modulo dati ha restituito una risposta non valida.');

function defaultWorkers() {
  const value = Number(process.env.NESSO_DATA_WORKERS);
  return Number.isInteger(value) && value >= 1 ? Math.min(value, 8) : 2;
}

/**
 * Pool di processi Python: ogni worker elabora una richiesta alla volta, ma più worker
 * lavorano davvero in parallelo (su core diversi, senza il GIL di Python).
 * Le richieste in eccesso aspettano in coda e partono appena un worker si libera.
 */
export function createDataAgent({ workers = defaultWorkers() } = {}) {
  const python = pythonCommand();
  const slots = Array.from({ length: workers }, () => ({ worker: undefined, job: undefined }));
  const queue = [];
  let nextId = 0;
  let started = 0;
  let closed = false;

  function startWorker(slot) {
    const worker = spawn(python, ['-X', 'utf8', '-m', 'data_agents.worker', '--serve'], {
      cwd: root, stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...process.env, MPLCONFIGDIR: join(root, '.matplotlib-cache') },
    });
    started += 1;
    slot.worker = worker;
    let stderr = '';
    worker.stderr.on('data', (chunk) => { stderr = (stderr + chunk).slice(-2000); });
    createInterface({ input: worker.stdout }).on('line', (line) => {
      try {
        const { id, result, error } = JSON.parse(line);
        const job = slot.job;
        if (!job || job.id !== id) return;
        finish(slot);
        if (error || typeof result?.chart !== 'string' || !result.chart.startsWith('data:image/png;base64,')) job.reject(invalid());
        else job.resolve(result);
        dispatch();
      } catch {
        worker.kill();
      }
    });
    worker.stdin.on('error', () => worker.kill());
    worker.on('error', () => worker.kill());
    worker.on('close', (code) => {
      if (stderr) console.error(`Nesso dati: Python ${code}: ${stderr.slice(-350)}`);
      if (slot.worker !== worker) return;
      slot.worker = undefined;
      const job = slot.job;
      if (job) {
        finish(slot);
        job.reject(unavailable());
      }
      // La richiesta interrotta fallisce; quelle in coda proseguono con un worker nuovo.
      dispatch();
    });
  }

  function finish(slot) {
    clearTimeout(slot.job.timer);
    slot.job = undefined;
  }

  function dispatch() {
    if (closed) return;
    for (const slot of slots) {
      if (!queue.length) return;
      if (slot.job) continue;
      if (!slot.worker) startWorker(slot);
      const job = queue.shift();
      slot.job = job;
      job.timer = setTimeout(() => slot.worker?.kill(), JOB_TIMEOUT_MS);
      slot.worker.stdin.write(`${JSON.stringify({ id: job.id, metric: job.metric, dimension: job.dimension })}\n`, (error) => {
        if (error) slot.worker?.kill();
      });
    }
  }

  function analyzeTickets({ metric, dimension }) {
    return new Promise((resolve, reject) => {
      if (closed) { reject(unavailable()); return; }
      queue.push({ id: ++nextId, metric, dimension, resolve, reject });
      dispatch();
    });
  }

  function stats() {
    return { workers, started, busy: slots.filter((slot) => slot.job).length, waiting: queue.length };
  }

  function workerPids() {
    return slots.map((slot) => slot.worker?.pid).filter(Boolean);
  }

  function close() {
    closed = true;
    for (const job of queue.splice(0)) job.reject(unavailable());
    for (const slot of slots) slot.worker?.stdin.end();
  }

  return { analyzeTickets, stats, workerPids, close };
}
