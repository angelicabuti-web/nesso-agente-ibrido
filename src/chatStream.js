export async function readChatStream(response, { onDelta, onPhase }) {
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || 'Risposta non disponibile. Controlla che il server della chat sia avviato.');
  }
  if (!response.body) throw new Error('Il browser non supporta la risposta progressiva.');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let result;
  function parseEvent(event) {
    const type = event.match(/^event:\s*(\w+)/m)?.[1];
    const data = event.split(/\r?\n/).filter((line) => line.startsWith('data:')).map((line) => line.slice(5).trimStart()).join('\n');
    if (!data) return;
    const body = JSON.parse(data);
    if (type === 'delta') onDelta(body.text);
    if (type === 'phase') onPhase(body.text);
    if (type === 'done') result = body;
    if (type === 'error') throw new Error(body.error || 'La risposta si è interrotta.');
  }
  while (true) {
    const { done, value } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    const events = buffer.split(/\r?\n\r?\n/);
    buffer = events.pop();
    for (const event of events) parseEvent(event);
    if (done) break;
  }
  if (buffer.trim()) parseEvent(buffer);
  if (!result || typeof result.reply !== 'string') throw new Error('La risposta si è interrotta. Premi Riprova.');
  return result;
}
