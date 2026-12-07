import { useEffect, useRef, useState } from 'react';
import { askQuestionStream, getChat, clearChat, getOverview, createNote } from '../api';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

// Turns [Source 2] into a link we can catch and turn into a button
function linkCitations(text) {
  return text.replace(/\[Source (\d+)\]/gi, '[Source $1](#source-$1)');
}

function Answer({ text, sources, onOpenPage }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        a({ href, children }) {
          const match = /^#source-(\d+)$/.exec(href || '');
          if (match) {
            const src = sources?.[Number(match[1]) - 1];
            const page = src?.page;
            return (
              <button
                className="cite"
                disabled={!page}
                title={page ? `Open page ${page} in the PDF` : 'Page not saved for this document'}
                onClick={() => page && onOpenPage?.(page)}
              >
                {children}
                {page ? ` · p.${page}` : ''}
              </button>
            );
          }
          return <a href={href} target="_blank" rel="noreferrer">{children}</a>;
        },
      }}
    >
      {linkCitations(text)}
    </ReactMarkdown>
  );
}

export default function ChatWindow({ doc, autoQuestion, onOpenPage }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [overview, setOverview] = useState(null); // null = loading, false = failed
  const [saved, setSaved] = useState({}); // message index -> true | 'error'
  const bottomRef = useRef(null);
  const handled = useRef(null);

  useEffect(() => {
    getChat(doc.docId)
      .then((d) => setMessages(d.messages || []))
      .catch(() => {})
      .finally(() => setLoadingHistory(false));
  }, [doc.docId]);

  useEffect(() => {
    setOverview(null);
    getOverview(doc.docId)
      .then(setOverview)
      .catch(() => setOverview(false));
  }, [doc.docId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: loading ? 'auto' : 'smooth' });
  }, [messages, loading, loadingHistory]);

  function updateLast(fn) {
    setMessages((m) => {
      const copy = [...m];
      copy[copy.length - 1] = fn(copy[copy.length - 1]);
      return copy;
    });
  }

  async function ask(question) {
    setMessages((m) => [
      ...m,
      { role: 'user', text: question },
      { role: 'ai', text: '', sources: [], streaming: true },
    ]);
    setLoading(true);

    try {
      await askQuestionStream(doc.docId, question, {
        onSources: (sources) => updateLast((msg) => ({ ...msg, sources })),
        onToken: (t) => updateLast((msg) => ({ ...msg, text: msg.text + t })),
      });
    } catch (err) {
      updateLast((msg) => ({
        ...msg,
        text: msg.text ? `${msg.text}\n\n_${err.message}_` : 'Error: ' + err.message,
      }));
    } finally {
      updateLast((msg) => ({ ...msg, streaming: false }));
      setLoading(false);
    }
  }

  function send() {
    const question = input.trim();
    if (!question || loading) return;
    setInput('');
    ask(question);
  }

  // A question sent from another tab (for example, Key Facts or the mind map)
  useEffect(() => {
    if (!autoQuestion || handled.current === autoQuestion.id) return;
    handled.current = autoQuestion.id;
    ask(autoQuestion.text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoQuestion]);

  async function handleClear() {
    if (!window.confirm('Clear this whole conversation?')) return;
    await clearChat(doc.docId);
    setMessages([]);
    setSaved({});
  }

  // Saves an answer (together with the question that led to it) as a note
  async function saveNote(i) {
    const answer = messages[i];
    const question = messages[i - 1]?.role === 'user' ? messages[i - 1].text : '';
    const text = question ? `**Q:** ${question}\n\n${answer.text}` : answer.text;

    try {
      await createNote(doc.docId, text);
      setSaved((s) => ({ ...s, [i]: true }));
    } catch {
      setSaved((s) => ({ ...s, [i]: 'error' }));
    }
  }

  const showEmpty = !loadingHistory && messages.length === 0;

  return (
    <div className="chat">
      {messages.length > 0 && (
        <div className="chat-top">
          <button className="ghost small" onClick={handleClear} disabled={loading}>🗑 Clear chat</button>
        </div>
      )}

      <div className="messages">
        {showEmpty && overview === null && (
          <div className="empty">
            <div className="spinner" />
            <p>Reading your document to prepare a summary...</p>
          </div>
        )}

        {showEmpty && overview === false && (
          <div className="empty">
            <div className="big">💬</div>
            <h3>Ask anything about your document</h3>
            <p>Your answers come only from {doc.name}</p>
          </div>
        )}

        {showEmpty && overview && (
          <div className="overview">
            <div className="ov-card">
              <span className="ov-label">📋 SUMMARY</span>
              <p>{overview.summary}</p>
            </div>

            {overview.questions.length > 0 && (
              <>
                <span className="ov-label">💡 TRY ASKING</span>
                <div className="ov-chips">
                  {overview.questions.map((q, i) => (
                    <button key={i} className="chip" onClick={() => ask(q)} disabled={loading}>
                      {q}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {messages.map((m, i) => (
          <div key={i} className={`row ${m.role}`}>
            <div className="avatar">{m.role === 'user' ? '🙂' : '🧠'}</div>
            <div className="bubble">
              {m.role === 'ai' ? (
                m.streaming && !m.text ? (
                  <div className="typing"><span /><span /><span /></div>
                ) : (
                  <div className="md">
                    <Answer text={m.text} sources={m.sources} onOpenPage={onOpenPage} />
                  </div>
                )
              ) : (
                <p>{m.text}</p>
              )}

              {!m.streaming && m.sources?.length > 0 && (
                <details>
                  <summary>Sources ({m.sources.length})</summary>
                  {m.sources.map((s, j) => (
                    <div key={j} className="source">
                      <span className="score">{Math.round(s.score * 100)}% match</span>
                      <strong>Source {j + 1}</strong>
                      {s.page && (
                        <button className="page-btn" onClick={() => onOpenPage?.(s.page)}>
                          📄 Page {s.page}
                        </button>
                      )}
                      <p>{s.text}</p>
                    </div>
                  ))}
                </details>
              )}

              {m.role === 'ai' && !m.streaming && m.text && !m.text.startsWith('Error:') && (
                <div className="save-row">
                  <button
                    className="save-note"
                    onClick={() => saveNote(i)}
                    disabled={saved[i] === true}
                  >
                    {saved[i] === true
                      ? '✓ Saved to notes'
                      : saved[i] === 'error'
                      ? '⚠ Could not save, try again'
                      : '📌 Save to notes'}
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}

        <div ref={bottomRef} />
      </div>

      <div className="input-row">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && send()}
          placeholder="Ask a question..."
        />
        <button onClick={send} disabled={loading || !input.trim()}>Send</button>
      </div>
    </div>
  );
}