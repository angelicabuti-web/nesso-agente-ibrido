import 'dotenv/config';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const chroma = join(root, '.venv', process.platform === 'win32' ? 'Scripts/chroma.exe' : 'bin/chroma');
if (!existsSync(chroma)) {
  console.error('Crea .venv e installa chromadb come indicato nel README prima di avviare la demo.');
  process.exit(1);
}
const chromaUrl = new URL(process.env.CHROMA_URL || 'http://localhost:8000');
if (chromaUrl.protocol !== 'http:') {
  console.error('dev:all avvia ChromaDB locale tramite HTTP; imposta CHROMA_URL=http://localhost:8000.');
  process.exit(1);
}
const processes = [];
let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of processes) child.kill();
  process.exitCode = code;
}
function run(name, command, args) {
  const child = spawn(command, args, { cwd: root, stdio: 'inherit', env: process.env, shell: process.platform === 'win32' && command.endsWith('.cmd') });
  processes.push(child);
  child.on('error', (error) => { console.error(`${name}: ${error.message}`); stop(1); });
  child.on('exit', (code) => { if (!stopping) { console.error(`${name} si è fermato (${code}).`); stop(code || 1); } });
}
process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());
run('ChromaDB', chroma, ['run', '--path', join(root, 'chroma_data'), '--host', chromaUrl.hostname, '--port', chromaUrl.port || '8000']);
run('API Node', process.execPath, ['server/index.js']);
run('Vite', process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'dev']);
