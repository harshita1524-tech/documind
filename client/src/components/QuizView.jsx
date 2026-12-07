import { useEffect, useState } from 'react';
import { getQuiz, generateQuiz, saveAttempt } from '../api';

export default function QuizView({ doc }) {
  const [mode, setMode] = useState('loading'); // loading | setup | intro | generating | play | result
  const [quiz, setQuiz] = useState(null);
  const [history, setHistory] = useState([]);
  const [count, setCount] = useState(5);
  const [difficulty, setDifficulty] = useState('medium');
  const [error, setError] = useState('');

  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState(null);
  const [score, setScore] = useState(0);

  function refresh() {
    return getQuiz(doc.docId).then((d) => {
      setQuiz(d.quiz);
      setHistory(d.history || []);
      return d;
    });
  }

  useEffect(() => {
    refresh()
      .then((d) => setMode(d.quiz ? 'intro' : 'setup'))
      .catch(() => setMode('setup'));
  }, [doc.docId]);

  async function make() {
    setMode('generating');
    setError('');
    try {
      const q = await generateQuiz(doc.docId, count, difficulty);
      setQuiz(q);
      start();
    } catch (err) {
      setError(err.message);
      setMode('setup');
    }
  }

  function start() {
    setIndex(0);
    setPicked(null);
    setScore(0);
    setMode('play');
  }

  function choose(i) {
    if (picked !== null) return;
    setPicked(i);
    if (i === quiz.questions[index].answerIndex) setScore((s) => s + 1);
  }

  async function next() {
    if (index + 1 < quiz.questions.length) {
      setIndex(index + 1);
      setPicked(null);
      return;
    }
    setMode('result');
    try {
      await saveAttempt(quiz._id, score, quiz.questions.length);
      await refresh();
    } catch {
      // saving the score is not critical
    }
  }

  function HistoryList() {
    if (history.length === 0) return null;
    return (
      <div className="qz-history">
        <h4>Your past scores</h4>
        {history.map((h, i) => (
          <div key={i} className="qz-hrow">
            <span>{new Date(h.createdAt).toLocaleDateString()} · {h.difficulty}</span>
            <strong>{h.score}/{h.total}</strong>
          </div>
        ))}
      </div>
    );
  }

  if (mode === 'loading') return null;

  if (mode === 'generating') {
    return (
      <div className="fc-box">
        <div className="spinner" />
        <p>Reading your whole document and writing questions... this can take about a minute.</p>
      </div>
    );
  }

  if (mode === 'setup') {
    return (
      <div className="fc-box">
        <div className="big">📝</div>
        <h3>Make a quiz from this document</h3>

        <div className="qz-setup">
          <label>Questions</label>
          <div className="qz-choices">
            {[5, 10, 15].map((n) => (
              <button key={n} className={`tab ${count === n ? 'active' : ''}`} onClick={() => setCount(n)}>{n}</button>
            ))}
          </div>

          <label>Difficulty</label>
          <div className="qz-choices">
            {['easy', 'medium', 'hard'].map((d) => (
              <button key={d} className={`tab ${difficulty === d ? 'active' : ''}`} onClick={() => setDifficulty(d)}>{d}</button>
            ))}
          </div>
        </div>

        <button onClick={make}>Generate quiz</button>
        {error && <p className="error">{error}</p>}
        {quiz && <button className="ghost" style={{ marginTop: 10 }} onClick={() => setMode('intro')}>Cancel</button>}
        <HistoryList />
      </div>
    );
  }

  if (mode === 'intro') {
    return (
      <div className="fc-box">
        <div className="big">📝</div>
        <h3>Your quiz is ready</h3>
        <p>{quiz.questions.length} questions · {quiz.difficulty}</p>
        <div className="fc-actions">
          <button onClick={start}>Start quiz</button>
          <button className="ghost" onClick={() => setMode('setup')}>Make a new quiz</button>
        </div>
        <HistoryList />
      </div>
    );
  }

  if (mode === 'result') {
    const total = quiz.questions.length;
    const pct = Math.round((score / total) * 100);
    return (
      <div className="fc-box">
        <div className="big">{pct >= 80 ? '🏆' : pct >= 50 ? '👍' : '📚'}</div>
        <h3>You scored {score} / {total} ({pct}%)</h3>
        <p>{pct >= 80 ? 'Excellent work!' : pct >= 50 ? 'Good job, a little more revision and you are there.' : 'Revise the document and try again.'}</p>
        <div className="fc-actions">
          <button onClick={start}>Retake quiz</button>
          <button className="ghost" onClick={() => setMode('setup')}>New quiz</button>
        </div>
        <HistoryList />
      </div>
    );
  }

  // mode === 'play'
  const q = quiz.questions[index];
  const total = quiz.questions.length;

  return (
    <div className="fc-wrap qz">
      <div className="fc-progress">
        <div className="fc-bar">
          <div className="fc-bar-fill" style={{ width: `${(index / total) * 100}%` }} />
        </div>
        <span>Question {index + 1} / {total}</span>
      </div>

      <h3 className="qz-question">{q.question}</h3>

      <div className="qz-options">
        {q.options.map((opt, i) => {
          let cls = 'qz-opt';
          if (picked !== null) {
            if (i === q.answerIndex) cls += ' correct';
            else if (i === picked) cls += ' wrong';
            else cls += ' dim';
          }
          return (
            <button key={i} className={cls} onClick={() => choose(i)} disabled={picked !== null}>
              <span className="qz-letter">{String.fromCharCode(65 + i)}</span>
              <span>{opt}</span>
            </button>
          );
        })}
      </div>

      {picked !== null && (
        <div className="qz-explain">
          <strong>{picked === q.answerIndex ? '✅ Correct!' : '❌ Not quite.'}</strong>
          {q.explanation && <p>{q.explanation}</p>}
          <button onClick={next}>{index + 1 < total ? 'Next question' : 'See result'}</button>
        </div>
      )}
    </div>
  );
}