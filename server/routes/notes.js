import { Router } from 'express';
import Note from '../models/Note.js';
import { ownDoc } from '../middleware/ownDoc.js';

const router = Router();

const MAX_LENGTH = 5000;
const MAX_NOTES = 200;

const cleanText = (t) => String(t ?? '').trim().slice(0, MAX_LENGTH);
const cleanPage = (p) => {
  const n = Number(p);
  return Number.isInteger(n) && n > 0 ? n : undefined;
};

// All notes of one document (newest first)
router.get('/doc/:docId', ownDoc, async (req, res) => {
  try {
    const notes = await Note.find({ userId: req.userId, docId: req.params.docId }).sort({ createdAt: -1 });
    res.json({ notes });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to load notes' });
  }
});

// Create a note
router.post('/doc/:docId', ownDoc, async (req, res) => {
  try {
    const text = cleanText(req.body.text);
    if (!text) {
      return res.status(400).json({ error: 'A note cannot be empty' });
    }

    const count = await Note.countDocuments({ userId: req.userId, docId: req.params.docId });
    if (count >= MAX_NOTES) {
      return res.status(400).json({ error: `You can keep up to ${MAX_NOTES} notes per document` });
    }

    const note = await Note.create({
      userId: req.userId,
      docId: req.params.docId,
      text,
      page: cleanPage(req.body.page),
    });

    res.status(201).json({ note });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to save note' });
  }
});

// Edit a note
router.put('/:id', async (req, res) => {
  try {
    const text = cleanText(req.body.text);
    if (!text) {
      return res.status(400).json({ error: 'A note cannot be empty' });
    }

    const note = await Note.findOneAndUpdate(
      { _id: req.params.id, userId: req.userId },
      { text },
      { new: true }
    );
    if (!note) return res.status(404).json({ error: 'Note not found' });

    res.json({ note });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update note' });
  }
});

// Delete a note
router.delete('/:id', async (req, res) => {
  try {
    const note = await Note.findOneAndDelete({ _id: req.params.id, userId: req.userId });
    if (!note) return res.status(404).json({ error: 'Note not found' });

    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete note' });
  }
});

export default router;