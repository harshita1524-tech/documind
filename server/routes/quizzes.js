import { Router } from 'express';
import Quiz from '../models/Quiz.js';
import { getSections } from '../services/mapReduce.js';
import { generateJSON } from '../services/gemini.js';
import { quizPrompt } from '../services/prompts.js';
import { ownDoc } from '../middleware/ownDoc.js';
import { limit } from '../middleware/limit.js';

const router = Router();

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Latest quiz + score history for a document
router.get('/:docId', ownDoc, async (req, res) => {
  try {
    const quizzes = await Quiz.find({ userId: req.userId, docId: req.params.docId }).sort({ createdAt: -1 });

    const history = quizzes
      .flatMap((q) =>
        q.attempts.map((a) => ({
          score: a.score,
          total: a.total,
          createdAt: a.createdAt,
          difficulty: q.difficulty,
        }))
      )
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 8);

    res.json({ quiz: quizzes[0] || null, history });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to load quiz' });
  }
});

// Generate a new quiz
router.post('/:docId/generate', ownDoc, limit('generate'), async (req, res) => {
  try {
    const count = [5, 10, 15].includes(Number(req.body.count)) ? Number(req.body.count) : 5;
    const difficulty = ['easy', 'medium', 'hard'].includes(req.body.difficulty) ? req.body.difficulty : 'medium';

    const sections = await getSections(req.params.docId);
    if (sections.length === 0) {
      return res.status(404).json({ error: 'Document not found' });
    }

    // Ask for a few extra questions per section, because duplicates get removed
    const perSection = Math.max(2, Math.ceil((count * 1.3) / sections.length));
    const seen = new Set();
    const pool = [];

    for (const section of sections) {
      try {
        const data = await generateJSON(quizPrompt(perSection, difficulty), section);
        for (const q of data.questions || []) {
          const question = q.question?.trim();
          const valid =
            question &&
            Array.isArray(q.options) &&
            q.options.length === 4 &&
            Number.isInteger(q.answerIndex) &&
            q.answerIndex >= 0 &&
            q.answerIndex <= 3;
          if (!valid) continue;

          const key = question.toLowerCase();
          if (seen.has(key)) continue;
          seen.add(key);

          // Shuffle the options so the right answer isn't always in the same place
          const opts = shuffle(q.options.map((text, i) => ({ text, correct: i === q.answerIndex })));
          pool.push({
            question,
            options: opts.map((o) => o.text),
            answerIndex: opts.findIndex((o) => o.correct),
            explanation: q.explanation?.trim() || '',
          });
        }
      } catch (err) {
        console.error('Section failed, skipping:', err.message);
      }
    }

    if (pool.length === 0) {
      return res.status(500).json({ error: 'Could not generate a quiz. Try again in a minute.' });
    }

    const questions = shuffle(pool).slice(0, count);
    const quiz = await Quiz.create({
      userId: req.userId,
      docId: req.params.docId,
      difficulty,
      questions,
    });

    res.json(quiz);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to generate quiz' });
  }
});

// Save a finished attempt
router.post('/:quizId/attempt', async (req, res) => {
  try {
    const quiz = await Quiz.findOne({ _id: req.params.quizId, userId: req.userId });
    if (!quiz) return res.status(404).json({ error: 'Quiz not found' });

    const score = Number(req.body.score);
    const total = Number(req.body.total);
    if (!Number.isInteger(score) || !Number.isInteger(total) || score < 0 || score > total) {
      return res.status(400).json({ error: 'Invalid score' });
    }

    quiz.attempts.push({ score, total });
    await quiz.save();
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to save attempt' });
  }
});

export default router;