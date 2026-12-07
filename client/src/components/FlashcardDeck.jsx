import { useEffect, useState } from 'react';
import { getFlashcards, generateFlashcards } from '../api';

export default function FlashcardDeck({ doc }) {
  const [cards, setCards] = useState([]);
  const [queue, setQueue] = useState([]);
  const [done, setDone] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');

  function startStudy(list) {
    setCards(list);
    setQueue(list);
    setDone(0);
    setFlipped(false);
  }

  useEffect(() => {
    getFlashcards(doc.docId)
      .then((d) => startStudy(d.cards || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [doc.docId]);

  async function generate() {
    setGenerating(true);
    setError('');
    try {
      const d = await generateFlashcards(doc.docId);
      startStudy(d.cards || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setGenerating(false);
    }
  }

  // "I knew it" removes the card, "Review again" sends it to the back
  function mark(knew) {
    setFlipped(false);
    setQueue((q) => {
      const [first, ...rest] = q;
      return knew ? rest : [...rest, first];
    });
    if (knew) setDone((d) => d + 1);
  }

  if (loading) return null;

  if (generating) {
    return (
      <div className="fc-box">
        <div className="spinner" />
        <p>Reading your whole document and writing flashcards... this can take about a minute.</p>
      </div>
    );
  }

  if (cards.length === 0) {
    return (
      <div className="fc-box">
        <div className="big">🃏</div>
        <h3>Make flashcards from this document</h3>
        <p>Cards are created from the whole document, not just one part.</p>
        <button onClick={generate}>Generate flashcards</button>
        {error && <p className="error">{error}</p>}
      </div>
    );
  }

  if (queue.length === 0) {
    return (
      <div className="fc-box">
        <div className="big">🎉</div>
        <h3>Deck complete!</h3>
        <p>You went through all {cards.length} cards.</p>
        <div className="fc-actions">
          <button onClick={() => startStudy(cards)}>Study again</button>
          <button className="ghost" onClick={generate}>Make new cards</button>
        </div>
        {error && <p className="error">{error}</p>}
      </div>
    );
  }

  const card = queue[0];

  return (
    <div className="fc-wrap">
      <div className="fc-progress">
        <div className="fc-bar">
          <div className="fc-bar-fill" style={{ width: `${(done / cards.length) * 100}%` }} />
        </div>
        <span>{done} / {cards.length} learned</span>
      </div>

      <div className={`fc-card ${flipped ? 'back' : ''}`} onClick={() => setFlipped(!flipped)}>
        <span className="fc-label">{flipped ? 'ANSWER' : 'QUESTION'}</span>
        <p>{flipped ? card.answer : card.question}</p>
        <span className="fc-tap">Tap to {flipped ? 'see question' : 'flip'}</span>
      </div>

      {flipped ? (
        <div className="fc-actions">
          <button className="ghost" onClick={() => mark(false)}>🔁 Review again</button>
          <button onClick={() => mark(true)}>✅ I knew it</button>
        </div>
      ) : (
        <p className="fc-hint">Think of the answer first, then flip the card.</p>
      )}
    </div>
  );
}