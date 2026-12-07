import { useEffect, useMemo, useRef, useState } from 'react';
import { getMindMap, generateMindMap } from '../api';

const NODE_W = 190;
const GAP_X = 70;
const GAP_Y = 12;
const LINE_H = 16;
const PAD = 10;
const MAX_CHARS = 24;
const MAX_LINES = 3;

// ---------- layout helpers ----------

function wrap(text) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const next = (line + ' ' + w).trim();
    if (next.length <= MAX_CHARS) {
      line = next;
    } else {
      if (line) lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);

  let out = lines.map((l) => (l.length > MAX_CHARS + 2 ? l.slice(0, MAX_CHARS + 1) + '…' : l));
  if (out.length > MAX_LINES) {
    out = out.slice(0, MAX_LINES);
    out[MAX_LINES - 1] = out[MAX_LINES - 1].replace(/…?$/, '…');
  }
  return out;
}

// Pass 1: work out the height of every visible node and its subtree
function build(node, depth, id, collapsed, path) {
  const lines = wrap(node.title);
  const h = lines.length * LINE_H + PAD * 2;
  const kids = node.children || [];
  const isCollapsed = collapsed.has(id);
  const nextPath = [...path, node.title];

  const built = isCollapsed
    ? []
    : kids.map((k, i) => build(k, depth + 1, `${id}-${i}`, collapsed, nextPath));

  const kidsH = built.length
    ? built.reduce((sum, b) => sum + b.subH, 0) + GAP_Y * (built.length - 1)
    : 0;

  return {
    id, depth, lines, h, built, kidsH,
    title: node.title,
    path,
    subH: Math.max(h, kidsH),
    hasKids: kids.length > 0,
    isCollapsed,
  };
}

// Pass 2: give every node an x and y position
function place(b, x, top, out) {
  const cy = top + b.subH / 2;
  const me = {
    id: b.id, title: b.title, path: b.path, lines: b.lines, depth: b.depth,
    x, y: cy - b.h / 2, h: b.h, cy, hasKids: b.hasKids, isCollapsed: b.isCollapsed,
  };
  out.nodes.push(me);

  let childTop = top + (b.subH - b.kidsH) / 2;
  for (const c of b.built) {
    const child = place(c, x + NODE_W + GAP_X, childTop, out);
    out.links.push({
      id: c.id,
      x1: x + NODE_W, y1: cy,
      x2: x + NODE_W + GAP_X, y2: child.cy,
    });
    childTop += c.subH + GAP_Y;
  }
  return me;
}

function computeLayout(tree, collapsed) {
  const root = build(tree, 0, 'r', collapsed, []);
  const out = { nodes: [], links: [] };
  place(root, 0, 0, out);
  const width = Math.max(...out.nodes.map((n) => n.x + NODE_W)) + 14;
  return { ...out, width, height: root.subH };
}

// By default show the root, topics and subtopics; details start collapsed
function initialCollapsed(node, id = 'r', depth = 0, set = new Set()) {
  const kids = node.children || [];
  if (depth >= 2 && kids.length) set.add(id);
  kids.forEach((k, i) => initialCollapsed(k, `${id}-${i}`, depth + 1, set));
  return set;
}

function branchIds(node, id = 'r', set = new Set()) {
  const kids = node.children || [];
  if (kids.length) set.add(id);
  kids.forEach((k, i) => branchIds(k, `${id}-${i}`, set));
  return set;
}

// ---------- component ----------

export default function MindMap({ doc, onAsk }) {
  const [mode, setMode] = useState('loading'); // loading | empty | generating | ready
  const [tree, setTree] = useState(null);
  const [collapsed, setCollapsed] = useState(new Set());
  const [selected, setSelected] = useState(null);
  const [view, setView] = useState({ x: 20, y: 20, k: 1 });
  const [error, setError] = useState('');

  const boxRef = useRef(null);
  const drag = useRef(null);

  const layout = useMemo(
    () => (tree ? computeLayout(tree, collapsed) : null),
    [tree, collapsed]
  );

  function show(t) {
    setTree(t);
    setCollapsed(initialCollapsed(t));
    setSelected(null);
    setMode('ready');
  }

  useEffect(() => {
    getMindMap(doc.docId)
      .then((d) => (d.tree ? show(d.tree) : setMode('empty')))
      .catch(() => setMode('empty'));
  }, [doc.docId]);

  async function generate() {
    setMode('generating');
    setError('');
    try {
      const d = await generateMindMap(doc.docId);
      show(d.tree);
    } catch (err) {
      setError(err.message);
      setMode(tree ? 'ready' : 'empty');
    }
  }

  // Zoom and move the map so the whole tree fits in the box
  function fit() {
    const el = boxRef.current;
    if (!el || !layout) return;
    const cw = el.clientWidth;
    const ch = el.clientHeight;
    const k = Math.min(1, (cw - 40) / layout.width, (ch - 40) / layout.height);
    setView({ k, x: 20, y: (ch - layout.height * k) / 2 });
  }

  // Fit once when a new tree appears
  useEffect(() => {
    if (mode === 'ready') requestAnimationFrame(fit);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, tree]);

  // Scroll to zoom (needs a non-passive listener so the page does not scroll too)
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;

    function onWheel(e) {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      setView((v) => {
        const k = Math.min(2.5, Math.max(0.2, v.k * (e.deltaY < 0 ? 1.1 : 0.9)));
        const r = k / v.k;
        return { k, x: mx - (mx - v.x) * r, y: my - (my - v.y) * r };
      });
    }

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [mode]);

  function zoomBy(f) {
    const el = boxRef.current;
    if (!el) return;
    const mx = el.clientWidth / 2;
    const my = el.clientHeight / 2;
    setView((v) => {
      const k = Math.min(2.5, Math.max(0.2, v.k * f));
      const r = k / v.k;
      return { k, x: mx - (mx - v.x) * r, y: my - (my - v.y) * r };
    });
  }

  function onPointerDown(e) {
    if (e.button !== undefined && e.button !== 0) return;
    drag.current = { sx: e.clientX, sy: e.clientY, ox: view.x, oy: view.y };
  }

  function onPointerMove(e) {
    const d = drag.current;
    if (!d) return;
    setView((v) => ({ ...v, x: d.ox + e.clientX - d.sx, y: d.oy + e.clientY - d.sy }));
  }

  function endDrag() {
    drag.current = null;
  }

  function toggle(id) {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function collapseAll() {
    const ids = branchIds(tree);
    ids.delete('r'); // keep the main topics visible
    setCollapsed(ids);
  }

  if (mode === 'loading') return null;

  if (mode === 'generating') {
    return (
      <div className="fc-box">
        <div className="spinner" />
        <p>Reading your whole document and drawing the mind map... this can take about a minute.</p>
      </div>
    );
  }

  if (mode === 'empty') {
    return (
      <div className="fc-box">
        <div className="big">🗺️</div>
        <h3>Make a mind map from this document</h3>
        <p>See the main topics and how they connect, built from the whole document.</p>
        <button onClick={generate}>Generate mind map</button>
        {error && <p className="error">{error}</p>}
      </div>
    );
  }

  const sel = layout.nodes.find((n) => n.id === selected);

  function askAbout() {
    const parent = sel.path[sel.path.length - 1];
    const question = parent
      ? `Explain "${sel.title}" (part of "${parent}") from my document in detail.`
      : `Give me an overview of "${sel.title}" from my document.`;
    onAsk(question);
  }

  return (
    <div className="mm-wrap">
      <div className="mm-toolbar">
        <button className="ghost small" onClick={() => setCollapsed(new Set())}>Expand all</button>
        <button className="ghost small" onClick={collapseAll}>Collapse all</button>
        <span className="spacer" />
        <button className="ghost small" onClick={() => zoomBy(1.2)}>＋</button>
        <button className="ghost small" onClick={() => zoomBy(1 / 1.2)}>－</button>
        <button className="ghost small" onClick={fit}>Fit</button>
        <button className="ghost small" onClick={generate}>↻ Regenerate</button>
      </div>

      <div
        className="mm-canvas"
        ref={boxRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerLeave={endDrag}
      >
        <svg width="100%" height="100%">
          <g transform={`translate(${view.x},${view.y}) scale(${view.k})`}>
            {layout.links.map((l) => (
              <path
                key={l.id}
                className="mm-link"
                d={`M ${l.x1} ${l.y1} C ${l.x1 + GAP_X / 2} ${l.y1}, ${l.x2 - GAP_X / 2} ${l.y2}, ${l.x2} ${l.y2}`}
              />
            ))}

            {layout.nodes.map((n) => (
              <g
                key={n.id}
                className={`mm-node d${Math.min(n.depth, 3)} ${selected === n.id ? 'sel' : ''}`}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => setSelected(n.id)}
              >
                <rect x={n.x} y={n.y} width={NODE_W} height={n.h} rx="10" />
                {n.lines.map((line, i) => (
                  <text key={i} x={n.x + PAD} y={n.y + PAD + 12 + i * LINE_H}>{line}</text>
                ))}

                {n.hasKids && (
                  <g
                    className="mm-toggle"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggle(n.id);
                    }}
                  >
                    <circle cx={n.x + NODE_W} cy={n.cy} r="10" />
                    <text x={n.x + NODE_W} y={n.cy}>{n.isCollapsed ? '+' : '−'}</text>
                  </g>
                )}
              </g>
            ))}
          </g>
        </svg>
      </div>

      {sel ? (
        <div className="mm-sel">
          <span className="mm-sel-title">{sel.title}</span>
          <button onClick={askAbout}>💬 Ask about this</button>
        </div>
      ) : (
        <p className="mm-hint">Click a topic to select it · drag to move · scroll to zoom · use +/− on a node to open or close it</p>
      )}
      {error && <p className="error" style={{ textAlign: 'center' }}>{error}</p>}
    </div>
  );
}