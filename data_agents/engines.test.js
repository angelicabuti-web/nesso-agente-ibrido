import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import test from 'node:test';
import { pythonCommand } from './client.js';

test('pandas e DuckDB danno gli stessi risultati e la cache DuckDB funziona', async () => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const { stderr } = await promisify(execFile)(pythonCommand(), ['-X', 'utf8', '-m', 'unittest', 'data_agents.test_engines', 'data_agents.test_cache'], { cwd: root });
  assert.match(stderr, /OK/);
});
