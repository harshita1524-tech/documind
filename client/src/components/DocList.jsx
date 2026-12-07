import { useEffect, useState } from 'react';
import { listDocs, deleteDoc } from '../api';

export default function DocList({ onSelect }) {
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    listDocs()
      .then(setDocs)
      .catch(() => setDocs([]))
      .finally(() => setLoading(false));
  }, []);

  async function remove(e, id) {
    e.stopPropagation();
    if (!window.confirm('Delete this document and all its data?')) return;
    await deleteDoc(id);
    setDocs((d) => d.filter((x) => x._id !== id));
  }

  if (loading) return null;
  if (docs.length === 0) return null;

  return (
    <div className="doc-list">
      <h3>Your documents</h3>
      {docs.map((d) => (
        <div
          key={d._id}
          className="doc-item"
          onClick={() => onSelect({ docId: d._id, name: d.name })}
        >
          <span className="doc-name">📄 {d.name}</span>
          <span className="doc-date">{new Date(d.createdAt).toLocaleDateString()}</span>
          <button className="ghost small" onClick={(e) => remove(e, d._id)}>Delete</button>
        </div>
      ))}
    </div>
  );
}