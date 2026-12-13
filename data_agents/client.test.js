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

test('due worker elaborano due richieste insieme, un worker le mette in coda', async (t) => {
  const parallel = createDataAgent({ workers: 2 });
  const single = createDataAgent({ workers: 1 });
  t.after(() => { parallel.close(); single.close(); });
  const requests = [
    { metric: 'count', dimension: 'campus' },
    { metric: 'mean_satisfaction', dimension: 'channel' },
    { metric: 'mean_resolution', dimension: 'area' },
  ];

  const pending = requests.map((request) => parallel.analyzeTickets(request));
  assert.deepEqual(parallel.stats(), { workers: 2, started: 2, busy: 2, waiting: 1 });
  const results = await Promise.all(pending);
  assert.equal(parallel.stats().busy, 0);
  assert.equal(parallel.stats().started, 2);

  const queued = requests.map((request) => single.analyzeTickets(request));
  assert.deepEqual(single.stats(), { workers: 1, started: 1, busy: 1, waiting: 2 });
  const sequential = await Promise.all(queued);
  assert.deepEqual(sequential.map((result) => result.points), results.map((result) => result.points));
  assert.equal(results[1].metric, 'mean_satisfaction');
});

test('se un worker muore, la richiesta in corso fallisce e le successive ripartono', async (t) => {
  const agent = createDataAgent({ workers: 1 });
  t.after(agent.close);
  const interrupted = agent.analyzeTickets({ metric: 'count', dimension: 'area' });
  const [pid] = agent.workerPids();
  process.kill(pid);
  await assert.rejects(interrupted, { code: 'DATA_UNAVAILABLE' });
  const retry = await agent.analyzeTickets({ metric: 'count', dimension: 'area' });
  assert.equal(retry.valid_rows, 1588);
  assert.notEqual(agent.workerPids()[0], pid);
});

test('dopo close() le nuove richieste vengono rifiutate', async () => {
  const agent = createDataAgent({ workers: 1 });
  agent.close();
  await assert.rejects(agent.analyzeTickets({ metric: 'count', dimension: 'area' }), { code: 'DATA_UNAVAILABLE' });
});
