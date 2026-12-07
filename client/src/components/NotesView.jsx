import { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { getNotes, createNote, updateNote, deleteNote } from '../api';

export default function NotesView({ doc, onOpenPage }) {
  const [notes, setNotes] = useState(null); // null = loading
  const [text, setText] = useState('');
  const [page, setPage] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [editingId, setEditingId] = useState(null);
  const [editText, setEditText] = useState('');

  useEffect(() => {
    getNotes(doc.docId)
      .then((d) => setNotes(d.notes))
      .catch((err) => {
        setNotes([]);
        setError(err.message);
      });
  }, [doc.docId]);

  async function add() {
    if (!text.trim() || saving) return;
    setSaving(true);
    setError('');
    try {
      const d = await createNote(doc.docId, text, page ? Number(page) : undefined);
      setNotes((n) => [d.note, ...n]);
      setText('');
      setPage('');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  function startEdit(note) {
    setEditingId(note._id);
    setEditText(note.text);
  }

  async function saveEdit(id) {
    if (!editText.trim()) return;
    setError('');
    try {
      const d = await updateNote(id, editText);
      setNotes((n) => n.map((x) => (x._id === id ? d.note : x)));
      setEditingId(null);
    } catch (err) {
      setError(err.message);
    }
  }

  async function remove(id) {
    if (!window.confirm('Delete this note?')) return;
    setError('');
    try {
      await deleteNote(id);
      setNotes((n) => n.filter((x) => x._id !== id));
    } catch (err) {
      setError(err.message);
    }
  }

  // Download all notes as a Markdown file (oldest first, so it reads in order)
  function download() {
    const body = [...notes]
      .reverse()
      .map((n) => `${n.page ? `*(Page ${n.page})*\n\n` : ''}${n.text}`)
      .join('\n\n---\n\n');

    const md = `# Notes: ${doc.name}\n\n${body}\n`;
    const url = URL.createObjectURL(new Blob([md], { type: 'text/markdown' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${doc.name.replace(/\.pdf$/i, '')}-notes.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (notes === null) return null;

  return (
    <div className="notes-wrap">
      <div className="note-new">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Write a note... (you can use **bold**, lists and more)"
          rows={4}
          maxLength={5000}
        />
        <div className="note-new-row">
          <input
            type="number"
            min="1"
            value={page}
            onChange={(e) => setPage(e.target.value)}
            placeholder="Page (optional)"
          />
          <button onClick={add} disabled={saving || !text.trim()}>
            {saving ? 'Saving...' : '💾 Save note'}
          </button>
        </div>
      </div>

      {error && <p className="error" style={{ textAlign: 'center' }}>{error}</p>}

      {notes.length > 0 && (
        <div className="notes-bar">
          <span>{notes.length} {notes.length === 1 ? 'note' : 'notes'}</span>
          <button className="ghost small" onClick={download}>⬇ Download (.md)</button>
        </div>
      )}

      {notes.length === 0 && (
        <div className="empty">
          <div className="big">📌</div>
          <h3>No notes yet</h3>
          <p>Write your own above, or press "Save to notes" under any answer in Chat.</p>
        </div>
      )}

      {notes.map((n) => (
        <div key={n._id} className="note">
          {editingId === n._id ? (
            <>
              <textarea
                value={editText}
                onChange={(e) => setEditText(e.target.value)}
                rows={5}
                maxLength={5000}
              />
              <div className="note-actions">
                <button className="small" onClick={() => saveEdit(n._id)} disabled={!editText.trim()}>Save</button>
                <button className="ghost small" onClick={() => setEditingId(null)}>Cancel</button>
              </div>
            </>
          ) : (
            <>
              <div className="md">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{n.text}</ReactMarkdown>
              </div>
              <div className="note-footer">
                <span className="note-date">{new Date(n.createdAt).toLocaleString()}</span>
                <div className="note-actions">
                  {n.page && (
                    <button className="page-btn" onClick={() => onOpenPage(n.page)}>📄 Page {n.page}</button>
                  )}
                  <button className="ghost small" onClick={() => startEdit(n)}>✏️ Edit</button>
                  <button className="ghost small" onClick={() => remove(n._id)}>🗑 Delete</button>
                </div>
              </div>
            </>
          )}
        </div>
      ))}
    </div>
  );
}