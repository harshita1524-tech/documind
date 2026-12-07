import mongoose from 'mongoose';

const chatSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
  docId: { type: mongoose.Schema.Types.ObjectId, ref: 'Document', index: true },
  messages: [
    {
      role: String, // 'user' or 'ai'
      text: String,
      sources: [{ text: String, chunkIndex: Number, page: Number, score: Number }],
      createdAt: { type: Date, default: Date.now },
    },
  ],
});

export default mongoose.model('Chat', chatSchema);