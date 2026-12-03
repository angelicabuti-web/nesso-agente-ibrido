import test from 'node:test';
import assert from 'node:assert/strict';
import { readChatStream } from '../src/chatStream.js';
import { generateStream } from '../server/gemini.js';

test('ricompone eventi SSE spezzati tra più letture', async () => {
  const bytes = new TextEncoder();
  const parts = ['event: phase\ndata: {"text":"Cerco"}\n\nevent: del', 'ta\ndata: {"text":"Ciao "}\n\nevent: delta\ndata: {"text":"a te"}\n\nevent: done\ndata: {"reply":"Ciao a te"}\n\n'];
  const response = { ok: true, body: new ReadableStream({ start(controller) { for (const part of parts) controller.enqueue(bytes.encode(part)); controller.close(); } }) };
  let output = '';
  const result = await readChatStream(response, { onDelta: (text) => { output += text; }, onPhase: () => {} });
  assert.equal(output, 'Ciao a te');
  assert.equal(result.reply, output);
});

test('inoltra i frammenti di Gemini senza esporre i thought', async () => {
  const originalFetch = globalThis.fetch;
  const bytes = new TextEncoder();
  const parts = [
    'data: {"candidates":[{"content":{"parts":[{"text":"Ciao "},{"thought":true,"text":"non visibile"}]}}]}\n\n',
    'data: {"candidates":[{"content":{"parts":[{"text":"a te"}]}}]}\n\n',
  ];
  globalThis.fetch = async (url, options) => {
    assert.match(url, /streamGenerateContent\?alt=sse$/);
    assert.equal(JSON.parse(options.body).generationConfig.maxOutputTokens, 200);
    return { ok: true, body: new ReadableStream({ start(controller) { for (const part of parts) controller.enqueue(bytes.encode(part)); controller.close(); } }) };
  };
  let output = '';
  try {
    const reply = await generateStream({ generationConfig: { maxOutputTokens: 200 } }, (delta) => { output += delta; });
    assert.equal(reply, 'Ciao a te');
    assert.equal(output, reply);
  } finally { globalThis.fetch = originalFetch; }
});
