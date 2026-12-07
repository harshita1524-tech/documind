
import { Router } from 'express';
import Flashcard from '../models/Flashcard.js';
import { getSections } from '../services/mapReduce.js';
import { generateJSON } from '../services/gemini.js';
import { flashcardPrompt } from '../services/prompts.js';
import { ownDoc } from '../middleware/ownDoc.js';
import { limit } from '../middleware/limit.js';

const router = Router();

// Get saved flashcards
router.get('/:docId', ownDoc, async (req, res) => {
  try {
    const saved = await Flashcard.findOne({
      docId: req.params.docId
    });

    res.json(saved || { cards: [] });

  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: 'Failed to load flashcards'
    });
  }
});

// Generate flashcards
router.post('/:docId/generate', ownDoc, limit('generate'), async (req, res) => {
  try {
    const { docId } = req.params;

    const sections = await getSections(docId);

    if (!sections || sections.length === 0) {
      return res.status(404).json({
        error: 'Document not found or no sections available'
      });
    }

    const seen = new Set();
    const cards = [];

    for (const section of sections) {
      try {
        const data = await generateJSON(
          flashcardPrompt(5),
          section
        );

        for (const c of data.flashcards || []) {
          const question = c.question?.trim();
          const answer = c.answer?.trim();

          if (!question || !answer) continue;

          const key = question.toLowerCase();

          if (seen.has(key)) continue;

          seen.add(key);
          cards.push({ question, answer });
        }

      } catch (err) {
        console.error('Section failed:', err.message);
      }
    }

    if (cards.length === 0) {
      return res.status(500).json({
        error: 'Could not generate flashcards'
      });
    }

    const saved = await Flashcard.findOneAndUpdate(
      { docId },
      {
        $set: {
          docId,
          cards,
          createdAt: new Date()
        }
      },
      {
        upsert: true,
        new: true
      }
    );

    res.json(saved);

  } catch (err) {
    console.error('Flashcard generation error:', err);

    res.status(500).json({
      error: 'Failed to generate flashcards'
    });
  }
});

export default router;
