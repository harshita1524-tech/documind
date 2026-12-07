import { Router } from 'express';
import Chat from '../models/Chat.js';
import { searchChunks } from '../services/search.js';
import { rewriteQuery, streamAnswer } from '../services/gemini.js';
import { ownDoc } from '../middleware/ownDoc.js';
import { limit } from '../middleware/limit.js';

const router = Router();
const HISTORY_LIMIT = 6;

router.post('/', ownDoc, limit('chat'), async (req, res) => {
  const { docId, question } = req.body;

  if (!question?.trim()) {
    return res.status(400).json({ error: 'question is required' });
  }

  const send = (obj) => res.write(`data: ${JSON.stringify(obj)}\n\n`);

  // Detect when the user closes the tab or presses stop
  let aborted = false;
  res.on('close', () => {
    if (!res.writableEnded) aborted = true;
  });

  try {
    const chat = await Chat.findOne({ userId: req.userId, docId });
    const history = (chat?.messages || []).slice(-HISTORY_LIMIT);

    const searchQuery = await rewriteQuery(question, history);
    const chunks = await searchChunks(searchQuery, docId, 8);

    // From here on we stream
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    send({ type: 'sources', sources: chunks });

    let full = '';
    for await (const piece of streamAnswer(question, chunks, history)) {
      if (aborted) break;
      full += piece;
      send({ type: 'token', text: piece });
    }

    // Save the conversation (even a partial answer if the user stopped early)
    if (full.trim()) {
      await Chat.findOneAndUpdate(
        { userId: req.userId, docId },
        {
          $push: {
            messages: {
              $each: [
                { role: 'user', text: question },
                { role: 'ai', text: full, sources: chunks },
              ],
            },
          },
        },
        { upsert: true }
      );
    }

    if (!aborted) {
      send({ type: 'done' });
      res.end();
    }
  } catch (err) {
    console.error(err);
    if (!res.headersSent) {
      return res.status(500).json({ error: 'Failed to answer question' });
    }
    send({ type: 'error', message: 'Something went wrong while answering. Please try again.' });
    res.end();
  }
});

export default router;