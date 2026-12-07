import mongoose from 'mongoose';

const documentSchema = new mongoose.Schema({
  name: String,
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
  summary: String,
  suggestedQuestions: [String],
  createdAt: { type: Date, default: Date.now },
});

// When a document is deleted, its key-facts analysis is deleted too
documentSchema.post('deleteOne', { document: true, query: false }, async function () {
  try {
    await mongoose.model('Insight').deleteMany({ docId: this._id });
  } catch {
    // nothing to clean up
  }
});

export default mongoose.model('Document', documentSchema);