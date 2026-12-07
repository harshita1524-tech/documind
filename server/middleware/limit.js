import Usage from '../models/Usage.js';

export const LIMITS = { chat: 40, generate: 10, upload: 10 };

const LABELS = {
  chat: 'questions',
  generate: 'study-tool generations (flashcards, quiz, mind map)',
  upload: 'uploads',
};

// Usage: router.post('/', limit('chat'), handler)
export function limit(type) {
  return async (req, res, next) => {
    try {
      const day = new Date().toISOString().slice(0, 10); // resets at midnight UTC

      const usage = await Usage.findOneAndUpdate(
        { userId: req.userId, day },
        { $inc: { [type]: 1 } },
        { upsert: true, new: true }
      );

      if (usage[type] > LIMITS[type]) {
        // Give the count back, because this request will not run
        await Usage.updateOne({ userId: req.userId, day }, { $inc: { [type]: -1 } });
        return res.status(429).json({
          error: `Daily limit reached (${LIMITS[type]} ${LABELS[type]} per day). Please try again tomorrow.`,
        });
      }

      next();
    } catch (err) {
      // If tracking itself breaks, don't block the user
      console.error('Usage tracking failed:', err.message);
      next();
    }
  };
}