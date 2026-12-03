import React, { useEffect, useRef, useState } from 'react';
import Diary from './Diary.jsx';
import Learn from './Learn.jsx';
import ChatPage from './ChatPage.jsx';
import HelpDialog from './HelpDialog.jsx';
import useDiaryStorage from './useDiaryStorage.js';
import { readChatStream } from './chatStream.js';

const teamStorageKey = 'nesso-team-chat-v1';

function readTeamMessages() {
  try {
    const value = JSON.parse(window.sessionStorage.getItem(teamStorageKey) || '[]');
    return Array.isArray(value) ? value.filter((message) => message && (message.role === 'user' || message.role === 'assistant') && typeof message.content === 'string').slice(-20).map((message) => ({ ...message, id: message.id || crypto.randomUUID() })) : [];
  } catch { return []; }
}

const choices = [
  {
    id: 'talk',
    number: '01',
    title: 'Ho bisogno di parlare',
    description: 'Uno spazio per raccontare ciò che stai vivendo, con i tuoi tempi.',
    info: 'Apre una conversazione libera con Nesso. Questa demo universitaria usa soltanto situazioni inventate: non inserire informazioni personali reali.',
  },
  {
    id: 'learn',
    number: '02',
    title: 'Vorrei capire come mi sento',
    description: 'Esplora le emozioni e trova spiegazioni chiare e documentate.',
    info: 'Ti aiuta a cercare informazioni sulle emozioni, sul corpo e sulla mente. Le spiegazioni saranno accompagnate dalle fonti.',
  },
  {
    id: 'journal',
    number: '03',
    title: 'Qual è il mio stato d’animo oggi?',
    description: 'Registra come ti senti e osserva il tuo percorso nel tempo.',
    info: 'Registra emozioni, umore, stress e ansia; aggiungi una nota se vuoi. Potrai rivedere i giorni in un calendario e nei grafici.',
  },
];

function App() {
  const [activeInfo, setActiveInfo] = useState(null);
  const [activePage, setActivePage] = useState(null);
  const [showHelp, setShowHelp] = useState(false);
  const [draft, setDraft] = useState('');
  const [chatMessages, setChatMessages] = useState([]);
  const [teamMessages, setTeamMessages] = useState(readTeamMessages);
  const [chatPending, setChatPending] = useState(false);
  const [pendingMode, setPendingMode] = useState(null);
  const [chatError, setChatError] = useState('');
  const [errorMode, setErrorMode] = useState(null);
  const [partialReply, setPartialReply] = useState('');
  const [chatPhase, setChatPhase] = useState('');
  const { records: diaryRecords, setRecords: setDiaryRecords, savedLocally: diarySavedLocally } = useDiaryStorage();
  const helpCloseRef = useRef(null);
  const previousFocusRef = useRef(null);
  const isTeam = activePage === 'team';
  const displayedMessages = isTeam ? teamMessages : chatMessages;

  useEffect(() => {
    try { window.sessionStorage.setItem(teamStorageKey, JSON.stringify(teamMessages.slice(-20))); }
    catch { /* La chat resta disponibile nella scheda anche se lo storage è pieno. */ }
  }, [teamMessages]);

  useEffect(() => {
    if (!showHelp) return undefined;
    previousFocusRef.current = document.activeElement;
    helpCloseRef.current?.focus();
    function handleHelpKeys(event) {
      if (event.key === 'Escape') setShowHelp(false);
      if (event.key !== 'Tab') return;
      const controls = [...document.querySelectorAll('.help-dialog a[href], .help-dialog button:not([disabled])')];
      if (!controls.length) return;
      const first = controls[0];
      const last = controls.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener('keydown', handleHelpKeys);
    return () => {
      document.removeEventListener('keydown', handleHelpKeys);
      previousFocusRef.current?.focus();
    };
  }, [showHelp]);

  async function askNesso(messages, mode = isTeam ? 'team' : 'personal') {
    setChatError('');
    setErrorMode(null);
    setChatPending(true);
    setPendingMode(mode);
    setPartialReply('');
    setChatPhase('');
    try {
      const response = await fetch('/api/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, messages: messages.slice(-20).map(({ role, content }) => ({ role, content })) }),
      });
      const result = await readChatStream(response, { onDelta: (text) => setPartialReply((previous) => previous + text), onPhase: setChatPhase });
      const appendReply = (items) => [...items, {
        id: crypto.randomUUID(), role: 'assistant', content: result.reply,
        sources: Array.isArray(result.sources) ? result.sources : [],
        charts: Array.isArray(result.charts) ? result.charts : [],
      }];
      if (mode === 'team') setTeamMessages(appendReply);
      else setChatMessages(appendReply);
    } catch (error) {
      setErrorMode(mode);
      setChatError(error.message === 'Failed to fetch'
        ? 'Il server della chat non risponde. Controlla che sia avviato e riprova.'
        : error.message);
    } finally {
      setPartialReply('');
      setChatPhase('');
      setChatPending(false);
      setPendingMode(null);
    }
  }

  function sendDraft(event) {
    event.preventDefault();
    const message = draft.trim();
    if (!message || chatPending) return;
    const next = [...displayedMessages, { id: crypto.randomUUID(), role: 'user', content: message }];
    if (isTeam) setTeamMessages(next);
    else setChatMessages(next);
    setDraft('');
    askNesso(next, isTeam ? 'team' : 'personal');
  }

  return (
    <div className="app-shell">
      <header className="site-header">
        <button className="wordmark" onClick={() => setActivePage(null)} aria-label="Nesso, torna alla home">nesso<span aria-hidden="true">.</span></button>
        <div className="header-actions">
          <span className="header-note">Il tuo spazio, ogni giorno</span>
          <button type="button" className="team-link" onClick={() => { setActivePage('team'); setChatError(''); setDraft(''); }}>Area team ↗</button>
        </div>
      </header>

      <main className="main-content">
        {(activePage === 'talk' || isTeam) ? (
          <ChatPage isTeam={isTeam} messages={displayedMessages} pending={chatPending}
            partialReply={pendingMode === (isTeam ? 'team' : 'personal') ? partialReply : ''}
            phase={pendingMode === (isTeam ? 'team' : 'personal') ? chatPhase : ''}
            error={errorMode === (isTeam ? 'team' : 'personal') ? chatError : ''}
            draft={draft} setDraft={setDraft} onSend={sendDraft}
            onRetry={() => askNesso(displayedMessages, isTeam ? 'team' : 'personal')}
            onBack={() => setActivePage(null)} onHelp={() => setShowHelp(true)} />
        ) : activePage === 'journal' ? (
          <Diary onBack={() => setActivePage(null)} onTalk={() => setActivePage('talk')} records={diaryRecords} setRecords={setDiaryRecords} savedLocally={diarySavedLocally} />
        ) : activePage === 'learn' ? (
          <Learn onBack={() => setActivePage(null)} onTalk={() => setActivePage('talk')} />
        ) : (
          <>
            <section className="intro" aria-labelledby="home-title">
              <p className="eyebrow">Un momento per te</p>
              <h1 id="home-title">Come posso aiutarti <em>oggi?</em></h1>
              <p>Scegli da dove cominciare. Puoi sempre cambiare strada.</p>
            </section>

            <section className="choices" aria-label="Scegli come iniziare">
              {choices.map((choice) => (
                <article className={`choice-card ${choice.id}`} key={choice.id}>
                  <div className="card-heading">
                    <span className="choice-number">{choice.number}</span>
                    <button
                      type="button"
                      className="info-button"
                      aria-label={`Come funziona: ${choice.title}`}
                      aria-expanded={activeInfo === choice.id}
                      aria-controls={`info-${choice.id}`}
                      onClick={() => setActiveInfo(activeInfo === choice.id ? null : choice.id)}
                    >i</button>
                  </div>
                  <h2>{choice.title}</h2>
                  <p>{choice.description}</p>
                  {activeInfo === choice.id && <p id={`info-${choice.id}`} className="info-text">{choice.info}</p>}
                  <button type="button" className="card-action" onClick={() => { setActivePage(choice.id); setChatError(''); setDraft(''); }}>
                    Inizia <span aria-hidden="true">↗</span>
                  </button>
                </article>
              ))}
            </section>
          </>
        )}
      </main>

      <footer className="site-footer">
        <p>Nesso è un prototipo universitario basato sull’IA e non sostituisce un professionista.</p>
        <button type="button" onClick={() => setShowHelp(true)}>Ho bisogno di aiuto da una persona ↗</button>
      </footer>

      {showHelp && <HelpDialog onClose={() => setShowHelp(false)} closeRef={helpCloseRef} />}
    </div>
  );
}

export default App;
