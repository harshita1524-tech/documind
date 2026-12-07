import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import authRoutes from './routes/auth.js';
import docRoutes from './routes/docs.js';
import askRoutes from './routes/ask.js';
import flashcardRoutes from './routes/flashcards.js';
import chatRoutes from './routes/chats.js';
import quizRoutes from './routes/quizzes.js';
import mindMapRoutes from './routes/mindmaps.js';
import insightRoutes from './routes/insights.js';
import noteRoutes from './routes/notes.js';
import { requireAuth } from './middleware/auth.js';

const app = express();

app.use(cors());
app.use(express.json());

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', app: 'DocuMind' });
});

// Public routes
app.use('/api/auth', authRoutes);

// Protected routes: you must be logged in
app.use('/api/docs', requireAuth, docRoutes);
app.use('/api/ask', requireAuth, askRoutes);
app.use('/api/flashcards', requireAuth, flashcardRoutes);
app.use('/api/chats', requireAuth, chatRoutes);
app.use('/api/quizzes', requireAuth, quizRoutes);
app.use('/api/mindmaps', requireAuth, mindMapRoutes);
app.use('/api/insights', requireAuth, insightRoutes);
app.use('/api/notes', requireAuth, noteRoutes);

// Catches errors like "file too large" and answers in JSON
app.use((err, req, res, next) => {
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ error: 'File is too large. The maximum size is 20 MB.' });
  }
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server' });
});

async function start() {
  try {
    if (!process.env.JWT_SECRET) {
      throw new Error('JWT_SECRET is missing in .env');
    }

    await mongoose.connect(process.env.MONGO_URI);
    console.log('MongoDB connected');

    const port = process.env.PORT || 5000;
    app.listen(port, () => console.log(`Server running on port ${port}`));
  } catch (err) {
    console.error('Failed to start:', err.message);
  }
}

start();