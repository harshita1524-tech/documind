import { Router } from 'express';
import Chat from '../models/Chat.js';
import { ownDoc } from '../middleware/ownDoc.js';

const router = Router();

// Load saved chat for a document
router.get('/:docId', ownDoc, async (req, res) => {
  try {
    const chat = await Chat.findOne({ userId: req.userId, docId: req.params.docId });
    res.json({ messages: chat?.messages || [] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to load chat' });
  }
});

// Clear the chat
router.delete('/:docId', ownDoc, async (req, res) => {
  try {
    await Chat.deleteOne({ userId: req.userId, docId: req.params.docId });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to clear chat' });
  }
});

export default router;