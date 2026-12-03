import { AppError } from './errors.js';

const apiKey = process.env.GEMINI_API_KEY;
const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

export function visibleText(candidate) {
  return candidate?.content?.parts?.filter((part) => !part.thought)
    .map((part) => part.text || '').join('').trim();
}

function requestBody(body) {
  return JSON.stringify({
    ...body,
    generationConfig: {
      ...body.generationConfig,
      ...(model.startsWith('gemini-3') ? { thinkingConfig: { thinkingLevel: 'low' } } : {}),
    },
  });
}

async function request(endpoint, body, signal) {
  let response;
  try {
    response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      signal: signal || AbortSignal.timeout(45000),
      body: requestBody(body),
    });
  } catch {
    throw new AppError('MODEL_UNAVAILABLE', 'Il servizio IA non è disponibile al momento. Riprova tra poco.');
  }
  if (response.status === 429) throw new AppError('RATE_LIMIT', 'È stato raggiunto il limite gratuito della demo. Riprova più tardi.', 429);
  if (!response.ok) {
    console.error(`Nesso: Gemini HTTP ${response.status}`);
    throw new AppError('MODEL_UNAVAILABLE', 'Il servizio IA non è disponibile al momento. Riprova tra poco.');
  }
  return response;
}

export async function generate(body) {
  return (await request('generateContent', body)).json();
}

export async function generateStream(body, onDelta, signal) {
  const response = await request('streamGenerateContent?alt=sse', body, signal);
  let buffer = '';
  let output = '';
  const decoder = new TextDecoder();
  function parseEvent(event) {
    const data = event.split(/\r?\n/).filter((line) => line.startsWith('data:')).map((line) => line.slice(5).trimStart()).join('\n');
    if (!data) return;
    const chunk = JSON.parse(data);
    const delta = chunk.candidates?.[0]?.content?.parts?.filter((part) => !part.thought)
      .map((part) => part.text || '').join('') || '';
    if (delta) { output += delta; onDelta(delta); }
  }
  for await (const chunk of response.body) {
    buffer += decoder.decode(chunk, { stream: true });
    const events = buffer.split(/\r?\n\r?\n/);
    buffer = events.pop();
    for (const event of events) parseEvent(event);
  }
  buffer += decoder.decode();
  if (buffer.trim()) parseEvent(buffer);
  if (!output.trim()) throw new AppError('EMPTY_REPLY', 'La risposta si è interrotta. Premi Riprova.');
  return output.trim();
}
