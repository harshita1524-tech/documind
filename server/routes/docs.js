import { Router } from 'express';
import multer from 'multer';
import mongoose from 'mongoose';
import { Readable } from 'stream';
import Document from '../models/Document.js';
import Chunk from '../models/Chunk.js';
import Flashcard from '../models/Flashcard.js';
import Chat from '../models/Chat.js';
import Quiz from '../models/Quiz.js';
import MindMap from '../models/MindMap.js';
import { extractPages } from '../services/pdfPages.js';
import { chunkPages } from '../services/chunk.js';
import { embed } from '../services/embed.js';
import { getSections } from '../services/mapReduce.js';
import { generateJSON } from '../services/gemini.js';
import { OVERVIEW_PROMPT } from '../services/prompts.js';
import { limit } from '../middleware/limit.js';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 }, // 20 MB
});

// PDFs are stored inside MongoDB (GridFS), so they survive server restarts
function bucket() {
  return new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'pdfs' });
}

function savePdf(id, buffer) {
  return new Promise((resolve, reject) => {
    Readable.from(buffer)
      .pipe(bucket().openUploadStreamWithId(id, `${id}.pdf`))
      .on('error', reject)
      .on('finish', resolve);
  });
}

router.post('/upload', limit('upload'), upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const pages = await extractPages(req.file.buffer);
    const pieces = chunkPages(pages);

    if (pieces.length === 0) {
      return res.status(400).json({ error: 'No readable text found. Is this a scanned PDF?' });
    }

    const doc = await Document.create({ name: req.file.originalname, userId: req.userId });

    const chunks = [];
    for (let i = 0; i < pieces.length; i++) {
      chunks.push({
        docId: doc._id,
        chunkIndex: i,
        page: pieces[i].page,
        text: pieces[i].text,
        embedding: await embed(pieces[i].text),
      });
    }
    await Chunk.insertMany(chunks);

    await savePdf(doc._id, req.file.buffer);

    res.json({ docId: doc._id, name: doc.name, chunks: chunks.length });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to process file' });
  }
});

// List only this user's documents
router.get('/', async (req, res) => {
  try {
    const docs = await Document.find({ userId: req.userId })
      .sort({ createdAt: -1 })
      .select('name createdAt');
    res.json(docs);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to load documents' });
  }
});

// Send the original PDF (only to its owner)
router.get('/:id/file', async (req, res) => {
  try {
    const doc = await Document.findOne({ _id: req.params.id, userId: req.userId });
    if (!doc) return res.status(404).json({ error: 'Document not found' });

    const files = await bucket().find({ _id: doc._id }).toArray();
    if (files.length === 0) {
      return res.status(404).json({ error: 'PDF file is not stored for this document' });
    }

    res.setHeader('Content-Type', 'application/pdf');
    bucket()
      .openDownloadStream(doc._id)
      .on('error', () => res.end())
      .pipe(res);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to load PDF' });
  }
});

// ---- summary + suggested questions ----
const inflight = new Map();

async function buildOverview(docId) {
  const sections = await getSections(docId, 10, 3);
  if (sections.length === 0) throw new Error('No content');

  const text = sections.map((s) => s.slice(0, 4000)).join('\n\n---\n\n');
  const data = await generateJSON(OVERVIEW_PROMPT, text);

  const summary = String(data.summary || '').trim();
  const questions = (Array.isArray(data.questions) ? data.questions : [])
    .map((q) => String(q).trim())
    .filter(Boolean)
    .slice(0, 5);

  if (!summary) throw new Error('Empty summary');

  await Document.findByIdAndUpdate(docId, { summary, suggestedQuestions: questions });
}

router.get('/:id/overview', async (req, res) => {
  try {
    const doc = await Document.findOne({ _id: req.params.id, userId: req.userId });
    if (!doc) return res.status(404).json({ error: 'Document not found' });

    const refresh = req.query.refresh === '1';

    if (!doc.summary || refresh) {
      const key = String(doc._id);
      if (!inflight.has(key)) {
        inflight.set(key, buildOverview(doc._id).finally(() => inflight.delete(key)));
      }
      await inflight.get(key);
    }

    const fresh = await Document.findById(doc._id).select('summary suggestedQuestions');
    res.json({ summary: fresh.summary, questions: fresh.suggestedQuestions || [] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to build summary' });
  }
});

// Delete a document and everything linked to it
router.delete('/:id', async (req, res) => {
  try {
    const doc = await Document.findOne({ _id: req.params.id, userId: req.userId });
    if (!doc) return res.status(404).json({ error: 'Document not found' });

    await Chunk.deleteMany({ docId: doc._id });
    await Flashcard.deleteMany({ docId: doc._id });
    await Chat.deleteMany({ docId: doc._id });
    await Quiz.deleteMany({ docId: doc._id });
    await MindMap.deleteMany({ docId: doc._id });

    // Key facts and notes exist only if you built those features, so we skip any that are missing
    for (const name of ['Insight', 'Note']) {
      if (mongoose.models[name]) {
        await mongoose.models[name].deleteMany({ docId: doc._id });
      }
    }

    await bucket().delete(doc._id).catch(() => {}); // ignore if no PDF is stored
    await doc.deleteOne();

    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete document' });
  }
});

export default router;