import { useEffect, useState } from 'react';
import { getPdfUrl } from '../api';

// target = { page, id }. A new id makes the viewer jump to that page again.
export default function PdfViewer({ doc, target }) {
  const [url, setUrl] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let objectUrl = null;
    let cancelled = false;

    setUrl(null);
    setError(false);

    getPdfUrl(doc.docId)
      .then((u) => {
        if (cancelled) {
          URL.revokeObjectURL(u);
          return;
        }
        objectUrl = u;
        setUrl(u);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [doc.docId]);

  const page = target?.page || 1;

  return (
    <div className="pdf-pane">
      {error ? (
        <div className="pdf-msg">
          <div className="big">📄</div>
          <h3>PDF preview not available</h3>
          <p>This document was uploaded before PDF preview existed. Delete it and upload it again to see it here.</p>
        </div>
      ) : !url ? (
        <div className="pdf-msg"><div className="spinner" /></div>
      ) : (
        // The key makes the viewer reload, which is what makes it jump to the new page
        <iframe key={target?.id || 'first'} src={`${url}#page=${page}&view=FitH`} title={doc.name} />
      )}
    </div>
  );
}