import { useState } from 'react';
import Login from './pages/Login';
import UploadBox from './components/UploadBox';
import DocList from './components/DocList';
import ChatWindow from './components/ChatWindow';
import InsightsView from './components/InsightsView';
import NotesView from './components/NotesView';
import FlashcardDeck from './components/FlashcardDeck';
import QuizView from './components/QuizView';
import MindMap from './components/MindMap';
import PdfViewer from './components/PdfViewer';
import { getUser, clearSession } from './api';
import './App.css';

export default function App() {
  const [user, setUser] = useState(getUser());
  const [doc, setDoc] = useState(null);
  const [tab, setTab] = useState('chat');
  const [showPdf, setShowPdf] = useState(true);
  const [pending, setPending] = useState(null);
  const [pdfTarget, setPdfTarget] = useState(null); // { page, id }

  function openDoc(d) {
    setDoc(d);
    setTab('chat');
    setPending(null);
    setPdfTarget(null);
  }

  function logout() {
    clearSession();
    setUser(null);
    setDoc(null);
  }

  // Jump to chat and ask a question (used by the mind map and key facts)
  function askInChat(text) {
    setPending({ id: Date.now(), text });
    setTab('chat');
  }

  // Show the PDF and jump to a page (used by citations and notes)
  function openPage(page) {
    setShowPdf(true);
    setPdfTarget({ page, id: Date.now() });
  }

  if (!user) return <Login onAuth={setUser} />;

  const split = showPdf && tab !== 'mindmap';

  return (
    <div className={`app ${doc && split ? 'wide' : ''}`}>
      <header>
        <div className="brand">
          <div className="logo">🧠</div>
          <div>
            <h1>DocuMind</h1>
            <span>Hi, {user.name}</span>
          </div>
        </div>

        <div className="header-right">
          {doc && (
            <>
              <div className="doc-chip" title={doc.name}>📄 {doc.name}</div>
              <button className="ghost" onClick={() => setDoc(null)}>Back</button>
            </>
          )}
          <button className="ghost" onClick={logout}>Logout</button>
        </div>
      </header>

      {doc ? (
        <>
          <div className="tabs">
            <button className={`tab ${tab === 'chat' ? 'active' : ''}`} onClick={() => setTab('chat')}>💬 Chat</button>
            <button className={`tab ${tab === 'notes' ? 'active' : ''}`} onClick={() => setTab('notes')}>📌 Notes</button>
            <button className={`tab ${tab === 'insights' ? 'active' : ''}`} onClick={() => setTab('insights')}>🔍 Key Facts</button>
            <button className={`tab ${tab === 'flashcards' ? 'active' : ''}`} onClick={() => setTab('flashcards')}>🃏 Flashcards</button>
            <button className={`tab ${tab === 'quiz' ? 'active' : ''}`} onClick={() => setTab('quiz')}>📝 Quiz</button>
            <button className={`tab ${tab === 'mindmap' ? 'active' : ''}`} onClick={() => setTab('mindmap')}>🗺️ Mind map</button>

            {tab !== 'mindmap' && (
              <button
                className="ghost small"
                style={{ marginLeft: 'auto' }}
                onClick={() => setShowPdf(!showPdf)}
              >
                {showPdf ? 'Hide PDF' : '📄 Show PDF'}
              </button>
            )}
          </div>

          <div className={`workspace ${split ? 'split' : ''}`}>
            {split && <PdfViewer key={doc.docId} doc={doc} target={pdfTarget} />}

            <div className="panel">
              <div style={{ display: tab === 'chat' ? 'block' : 'none' }}>
                <ChatWindow
                  key={doc.docId}
                  doc={doc}
                  autoQuestion={pending}
                  onOpenPage={openPage}
                />
              </div>
              {tab === 'notes' && <NotesView key={doc.docId} doc={doc} onOpenPage={openPage} />}
              {tab === 'insights' && (
                <InsightsView key={doc.docId} doc={doc} onOpenPage={openPage} onAsk={askInChat} />
              )}
              {tab === 'flashcards' && <FlashcardDeck key={doc.docId} doc={doc} />}
              {tab === 'quiz' && <QuizView key={doc.docId} doc={doc} />}
              {tab === 'mindmap' && <MindMap key={doc.docId} doc={doc} onAsk={askInChat} />}
            </div>
          </div>
        </>
      ) : (
        <>
          <UploadBox onUploaded={openDoc} />
          <DocList onSelect={openDoc} />
        </>
      )}
    </div>
  );
}