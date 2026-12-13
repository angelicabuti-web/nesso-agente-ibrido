import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { pythonCommand } from '../data_agents/client.js';

// Inoltra gli argomenti, per esempio: npm run benchmark -- --sizes 1620,162000
const root = fileURLToPath(new URL('../', import.meta.url));
const child = spawn(pythonCommand(), ['-X', 'utf8', '-m', 'data_agents.benchmark', ...process.argv.slice(2)], { cwd: root, stdio: 'inherit' });
child.on('exit', (code) => { process.exitCode = code ?? 1; });
