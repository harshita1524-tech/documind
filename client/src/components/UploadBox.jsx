import { useRef, useState } from 'react';
import { uploadDoc } from '../api';

export default function UploadBox({ onUploaded }) {
  const [loading, setLoading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef(null);

  async function handleFile(file) {
    if (!file) return;
    if (file.type !== 'application/pdf') {
      setError('Please choose a PDF file.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const doc = await uploadDoc(file);
      onUploaded(doc);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function onDrop(e) {
    e.preventDefault();
    setDragging(false);
    handleFile(e.dataTransfer.files[0]);
  }

  return (
    <div className="upload-box">
      <h2>Upload your document</h2>
      <p className="sub">Ask questions and get answers with sources, only from your file.</p>

      <div
        className={`dropzone ${dragging ? 'dragging' : ''} ${loading ? 'busy' : ''}`}
        onClick={() => inputRef.current.click()}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        {loading ? (
          <>
            <div className="spinner" />
            <p>Reading and indexing your document... this can take a minute.</p>
          </>
        ) : (
          <>
            <div className="icon">📄</div>
            <p><strong>Click to upload</strong> or drag and drop a PDF here</p>
            <p>Text-based PDFs only (not scans)</p>
          </>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="application/pdf"
        hidden
        onChange={(e) => handleFile(e.target.files[0])}
      />

      {error && <p className="error">{error}</p>}
    </div>
  );
}