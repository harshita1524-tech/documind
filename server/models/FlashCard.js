import mongoose from 'mongoose';

const flashcardSchema = new mongoose.Schema({
  docId: { type: mongoose.Schema.Types.ObjectId, ref: 'Document', unique: true, index: true },
  cards: [{ question: String, answer: String }],
  createdAt: { type: Date, default: Date.now },
});

export default mongoose.model('Flashcard', flashcardSchema);