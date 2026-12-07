import { useEffect, useState } from 'react';
import { getInsights, generateInsights } from '../api';

const SEVERITY = {
  high: '🔴 High risk',
  medium: '🟠 Medium',
  low: '🟡 Low',
};

function Disclaimer() {
  return (
    <p className="ins-disclaimer">
      ⚠️ This only helps you understand the document. It is not legal advice, and AI can make
      mistakes. Always check the page it points to before you decide anything.
    </p>
  );
}

export default function InsightsView({ doc, onOpenPage, onAsk }) {
  const [mode, setMode] = useState('loading'); // loading | empty | generating | ready
  const [data, setData] = useState(null);
  const [lang, setLang] = useState('en');
  const [error, setError] = useState('');

  useEffect(() => {
    getInsights(doc.docId)
      .then((d) => {
        if (d.insight) {
          setData(d.insight);
          setLang(d.insight.lang || 'en');
          setMode('ready');
        } else {
          setMode('empty');
        }
      })
      .catch(() => setMode('empty'));
  }, [doc.docId]);

  async function generate() {
    setMode('generating');
    setError('');
    try {
      const d = await generateInsights(doc.docId, lang);
      setData(d.insight);
      setMode('ready');
    } catch (err) {
      setError(err.message);
      setMode(data ? 'ready' : 'empty');
    }
  }

  if (mode === 'loading') return null;

  if (mode === 'generating') {
    return (
      <div className="fc-box">
        <div className="spinner" />
        <p>Reading your whole document and finding the important points... this can take about a minute.</p>
      </div>
    );
  }

  if (mode === 'empty') {
    return (
      <div className="fc-box">
        <div className="big">🔍</div>
        <h3>Understand this document in one click</h3>
        <p>Get the key facts (money, dates, deadlines) and the clauses you should be careful about.</p>

        <div className="qz-setup">
          <label>Explain in</label>
          <div className="qz-choices">
            <button className={`tab ${lang === 'en' ? 'active' : ''}`} onClick={() => setLang('en')}>English</button>
            <button className={`tab ${lang === 'hinglish' ? 'active' : ''}`} onClick={() => setLang('hinglish')}>Hinglish</button>
          </div>
        </div>

        <button onClick={generate}>Analyse document</button>
        {error && <p className="error">{error}</p>}
        <Disclaimer />
      </div>
    );
  }

  return (
    <div className="ins-wrap">
      <div className="ins-top">
        <div>
          {data.docType && <span className="ins-type">📄 {data.docType}</span>}
        </div>
        <div className="ins-top-right">
          <div className="qz-choices">
            <button className={`tab ${lang === 'en' ? 'active' : ''}`} onClick={() => setLang('en')}>English</button>
            <button className={`tab ${lang === 'hinglish' ? 'active' : ''}`} onClick={() => setLang('hinglish')}>Hinglish</button>
          </div>
          <button className="ghost small" onClick={generate}>↻ Analyse again</button>
        </div>
      </div>

      {error && <p className="error">{error}</p>}

      {data.facts.length > 0 && (
        <>
          <span className="ov-label">🔑 KEY FACTS</span>
          <div className="ins-facts">
            {data.facts.map((f, i) => (
              <div key={i} className="ins-fact">
                <span className="ins-fact-label">{f.label}</span>
                <strong>{f.value}</strong>
                {f.page && (
                  <button className="page-btn" onClick={() => onOpenPage(f.page)}>📄 Page {f.page}</button>
                )}
              </div>
            ))}
          </div>
        </>
      )}

      {data.flags.length > 0 && (
        <>
          <span className="ov-label" style={{ marginTop: 22 }}>⚠️ WATCH OUT FOR</span>
          <div className="ins-flags">
            {data.flags.map((g, i) => (
              <div key={i} className={`ins-flag ${g.severity}`}>
                <div className="ins-flag-head">
                  <span className="ins-sev">{SEVERITY[g.severity]}</span>
                  <strong>{g.title}</strong>
                </div>
                <p>{g.detail}</p>
                <div className="ins-flag-actions">
                  {g.page && (
                    <button className="page-btn" onClick={() => onOpenPage(g.page)}>📄 Page {g.page}</button>
                  )}
                  <button
                    className="page-btn"
                    onClick={() => onAsk(`Explain this part of my document in simple words: "${g.title}"`)}
                  >
                    💬 Ask about this
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <Disclaimer />
    </div>
  );
}