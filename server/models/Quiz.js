import mongoose from 'mongoose';

const quizSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
  docId: { type: mongoose.Schema.Types.ObjectId, ref: 'Document', index: true },
  difficulty: String,
  questions: [
    {
      question: String,
      options: [String],
      answerIndex: Number,
      explanation: String,
    },
  ],
  attempts: [
    {
      score: Number,
      total: Number,
      createdAt: { type: Date, default: Date.now },
    },
  ],
  createdAt: { type: Date, default: Date.now },
});

export default mongoose.model('Quiz', quizSchema);