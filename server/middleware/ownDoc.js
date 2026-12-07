import Document from '../models/Document.js';

export async function ownDoc(req, res, next) {
  const id = req.params.docId || req.body.docId;

  try {
    const doc = await Document.findOne({ _id: id, userId: req.userId });
    if (!doc) return res.status(404).json({ error: 'Document not found' });
    next();
  } catch {
    res.status(400).json({ error: 'Invalid document id' });
  }
}