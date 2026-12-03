import test from 'node:test';
import assert from 'node:assert/strict';
import { AppError, publicError } from '../server/errors.js';

test('gli errori pubblici si basano sul codice e non sul testo', () => {
  assert.deepEqual(publicError(new AppError('CHROMA_UNAVAILABLE', 'Manuale non pronto', 503)), { status: 503, message: 'Manuale non pronto' });
  assert.equal(publicError(new Error('GEMINI_API_KEY=segreto')).status, 502);
  assert.ok(!publicError(new Error('GEMINI_API_KEY=segreto')).message.includes('segreto'));
});
