import assert from 'node:assert/strict';
import test from 'node:test';
import { createDataAgent } from './client.js';

test('il client Node usa il worker Python, pulisce il CSV e restituisce il grafico', async (t) => {
  const { analyzeTickets, close } = createDataAgent();
  t.after(close);

  const [byArea, firstResponse] = await Promise.all([
    analyzeTickets({ metric: 'count', dimension: 'area' }),
    analyzeTickets({ metric: 'mean_first_response', dimension: 'month' }),
  ]);
  assert.equal(byArea.cleaning.righe_originali, 1620);
  assert.equal(byArea.cleaning.duplicati_eliminati, 20);
  assert.equal(byArea.cleaning.date_non_valide, 12);
  assert.equal(byArea.valid_rows, 1588);
  assert.equal(byArea.points.reduce((sum, point) => sum + point.value, 0), 1588);
  const png = Buffer.from(byArea.chart.split(',')[1], 'base64');
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(firstResponse.valid_rows, 1543);
  assert.equal(firstResponse.points.length, 9);
  assert.match(firstResponse.note, /sono esclusi i duplicati/);

  await assert.rejects(analyzeTickets({ metric: 'non_supportata', dimension: 'area' }), { code: 'DATA_INVALID' });
  assert.deepEqual(await analyzeTickets({ metric: 'count', dimension: 'area' }), byArea);
});
