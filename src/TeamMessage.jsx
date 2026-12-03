import React from 'react';

function plainReply(value) {
  return value.replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/(^|\s)\*([^*\n]+)\*(?=\s|$)/gm, '$1$2')
    .replace(/^\s*\*\s+/gm, '• ');
}

export default function TeamMessage({ message }) {
  const sources = Array.isArray(message.sources) ? message.sources : [];
  const text = plainReply(message.content);
  const pieces = text.split(/(\[DOC-\d{2}\])/g);
  function showSource(event, id) {
    event.preventDefault();
    const target = document.getElementById(`source-${message.id}-${id}`);
    const details = target?.closest('details');
    if (details) details.open = true;
    target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    target?.focus({ preventScroll: true });
  }
  return <>
    <p>{pieces.map((piece, index) => {
      const id = piece.slice(1, -1);
      return /^\[DOC-\d{2}\]$/.test(piece) && sources.some((source) => source.id === id)
        ? <a key={index} href={`#source-${message.id}-${id}`} onClick={(event) => showSource(event, id)}>{piece}</a>
        : <React.Fragment key={index}>{piece}</React.Fragment>;
    })}</p>
    {message.charts?.map((chart, index) => (
      <figure className="team-chart" key={index}>
        <img src={chart.image} alt={`Grafico: ${chart.title}. ${chart.summary.points.map((point) => `${point.label}: ${point.value}`).join('; ')}`} />
        <figcaption>{chart.title} · {chart.summary.period.from}–{chart.summary.period.to} · {chart.summary.valid_rows} ticket validi · dati sintetici</figcaption>
        <details><summary>Come sono stati puliti i dati?</summary><p>{chart.summary.note} Duplicati eliminati: {chart.summary.cleaning.duplicati_eliminati}; date non valide: {chart.summary.cleaning.date_non_valide}; tempi di prima risposta mancanti o anomali: {chart.summary.cleaning.prima_risposta_mancante}.</p></details>
      </figure>
    ))}
    {sources.length > 0 && <details className="chat-sources">
      <summary>Sezioni consultate ({sources.length})</summary>
      <ul>{sources.map((source) => <li id={`source-${message.id}-${source.id}`} tabIndex="-1" key={source.id}>
        <strong>{source.id} · {source.title}</strong><p>{source.text}</p>
      </li>)}</ul>
    </details>}
  </>;
}
