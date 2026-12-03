import React from 'react';
import TeamMessage from './TeamMessage.jsx';

export default function ChatPage({ isTeam, messages, pending, partialReply, phase, error, draft, setDraft, onSend, onRetry, onBack, onHelp }) {
  return <section className={`chat-page ${isTeam ? 'team-page' : ''}`} aria-labelledby="chat-title">
    <button className="back-button" onClick={onBack}>← Torna alla home</button>
    {isTeam && <p className="eyebrow team-eyebrow">Area team · demo aziendale</p>}
    <h1 id="chat-title">{isTeam ? 'Chiedi a Nesso.' : 'Raccontami che succede.'}</h1>
    {isTeam && <div className="team-intro">
      <p>Consulta le procedure e analizza i ticket sintetici del prototipo. Nesso sceglie il manuale o i dati e mostra le fonti e i grafici usati per rispondere.</p>
      <button type="button" onClick={() => setDraft('Quali dati del diario restano nel browser?')}>Prova: privacy del diario ↗</button>
      <button type="button" onClick={() => setDraft('Quali aree del prodotto generano più ticket?')}>Prova: ticket per area ↗</button>
    </div>}
    {(messages.length > 0 || pending) && <div className="chat-messages" aria-live="polite">
      {messages.map((message) => <div className={`chat-bubble ${message.role === 'user' ? 'my-message' : 'assistant-message'}`} key={message.id}>
        <span className="chat-speaker">{message.role === 'user' ? 'Tu' : 'Nesso · IA'}</span>
        {isTeam && message.role === 'assistant' ? <TeamMessage message={message} /> : <p>{message.content}</p>}
      </div>)}
      {pending && (partialReply
        ? <div className="chat-bubble assistant-message"><span className="chat-speaker">Nesso · IA</span><p>{partialReply}</p></div>
        : <p className="chat-typing" role="status">{phase || 'Nesso sta scrivendo…'}</p>)}
    </div>}
    <form className="chat-composer" onSubmit={onSend}>
      <label className="sr-only" htmlFor="chat-input">Scrivi il tuo messaggio</label>
      <textarea id="chat-input" value={draft} onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); event.currentTarget.form.requestSubmit(); }
        }} placeholder={isTeam ? 'Chiedi del manuale o dei ticket...' : 'Scrivi qui...'} rows="1" maxLength="4000" />
      <button type="submit" disabled={!draft.trim() || pending} aria-label="Invia messaggio">↑</button>
    </form>
    {error && <div className="chat-error" role="alert">
      <span>{error}</span><button type="button" disabled={pending} onClick={onRetry}>Riprova</button>
    </div>}
    <button type="button" className="chat-human-link" onClick={onHelp}>Ho bisogno di aiuto da una persona ↗</button>
    <p className="chat-notice"><strong>Demo universitaria · usa solo esempi inventati.</strong> Il testo viene inviato a Google Gemini; nel piano gratuito può essere usato per migliorare i suoi prodotti. {isTeam ? 'La chat del team resta in questa scheda finché è aperta.' : 'La cronologia visibile si azzera ricaricando la pagina.'} Nesso è un’IA e non offre terapia né assistenza di emergenza.</p>
  </section>;
}
